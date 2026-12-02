import asyncio
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
import json
from pathlib import Path
import time
import traceback
import uuid

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
import numpy as np
from pydantic import BaseModel

from app.audio_utils import (
    SimpleSpeakerTracker,
    analyze_prosody,
    compute_rms_db,
    is_speech_frame,
    pcm16_bytes_to_float32,
)
from app.config import settings
from app.debouncer import SoundEventDebouncer
from app.demo_generator import ensure_demo_audio
from app.pipeline import ContextCaptionPipeline
from app.schemas import (
    CaptionEvent,
    ServerStatusEvent,
    SoundUpdateEvent,
    TelemetryEvent,
)
from app.taxonomy import map_audioset_label

DEMO_DIR = Path(__file__).resolve().parent.parent / "demo_audio"
pipeline = ContextCaptionPipeline(settings)
inference_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="caption-ml")
demo_scenes: list[dict] = []


async def _warmup_models() -> None:
    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(inference_executor, pipeline.load_models)
    except Exception as exc:
        pipeline.error = str(exc)
        pipeline.ready = False


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global demo_scenes
    demo_scenes = ensure_demo_audio(DEMO_DIR, sr=settings.sample_rate)
    warmup_task = asyncio.create_task(_warmup_models())
    try:
        yield
    finally:
        if not warmup_task.done():
            warmup_task.cancel()
        inference_executor.shutdown(wait=False)


app = FastAPI(
    title="ContextCaptions API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict:
    state = "error" if pipeline.error else ("ready" if pipeline.ready else "loading")
    return {
        "status": state,
        "device": pipeline.device,
        "models": pipeline.model_summary(),
        "lora_active": pipeline.sed_lora_loaded,
        "mock_models": settings.mock_models,
        "warnings": pipeline.warnings,
        "error": pipeline.error,
    }


@app.get("/api/demo-scenes")
async def list_demo_scenes() -> dict:
    return {"scenes": demo_scenes}


@app.get("/api/demo-scenes/{filename}")
async def get_demo_scene(filename: str):
    if "/" in filename or "\\" in filename or not filename.endswith(".wav"):
        raise HTTPException(status_code=400, detail="Invalid demo filename")
    target = (DEMO_DIR / filename).resolve()
    if not target.exists() or target.parent != DEMO_DIR.resolve():
        raise HTTPException(status_code=404, detail="Demo scene not found")
    return FileResponse(path=str(target), media_type="audio/wav", filename=filename)


class TestCueRequest(BaseModel):
    cue: str


TEST_CUE_MAP: dict[str, tuple[str, float]] = {
    "fire_alarm": ("Fire alarm", 0.93),
    "siren": ("Siren", 0.89),
    "doorbell": ("Doorbell", 0.86),
    "door_knock": ("Knock", 0.84),
    "laughter": ("Laughter", 0.85),
    "music": ("Music", 0.82),
    "overlap": ("Hubbub, speech noise, speech babble", 0.81),
}


@app.post("/api/trigger-test-cue")
async def trigger_test_cue(body: TestCueRequest) -> dict:
    if body.cue not in TEST_CUE_MAP:
        raise HTTPException(status_code=400, detail=f"Unknown cue: {body.cue}")
    raw_label, conf = TEST_CUE_MAP[body.cue]
    mapping = map_audioset_label(raw_label)
    if mapping is None:
        raise HTTPException(status_code=500, detail="Mapping unavailable")
    return {
        "cue": body.cue,
        "label": raw_label,
        "display_name": mapping.display_name,
        "tier": mapping.tier,
        "confidence": conf,
    }


@app.websocket("/ws/stream")
async def websocket_stream(ws: WebSocket) -> None:
    await ws.accept()
    loop = asyncio.get_running_loop()

    debouncer = SoundEventDebouncer()
    speaker_tracker = SimpleSpeakerTracker()
    calm_mode = False

    sr = settings.sample_rate
    sed_ring = np.zeros(0, dtype=np.float32)
    sed_max_samples = int(3.0 * sr)
    sed_step_samples = int(0.8 * sr)
    samples_since_sed = 0

    speech_buffer = np.zeros(0, dtype=np.float32)
    speech_active = False
    silence_samples = 0
    speech_max_samples = int(4.5 * sr)
    speech_partial_interval = int(1.0 * sr)
    samples_since_partial = 0
    silence_finalize_samples = int(0.7 * sr)
    current_caption_id = str(uuid.uuid4())

    queue_dropped = 0
    inference_busy = False

    async def send_status() -> None:
        state = "error" if pipeline.error else ("ready" if pipeline.ready else "loading")
        ev = ServerStatusEvent(
            state=state,
            models=pipeline.model_summary(),
            device=pipeline.device,
            message=pipeline.error or ("; ".join(pipeline.warnings) if pipeline.warnings else None),
        )
        await ws.send_text(ev.model_dump_json())

    await send_status()

    try:
        while True:
            msg = await ws.receive()
            if msg["type"] == "websocket.disconnect":
                break

            now_ms = int(time.time() * 1000)

            if "text" in msg and msg["text"] is not None:
                try:
                    payload = json.loads(msg["text"])
                except json.JSONDecodeError:
                    continue

                msg_type = payload.get("type")
                if msg_type == "reset":
                    debouncer.reset()
                    speaker_tracker.reset()
                    sed_ring = np.zeros(0, dtype=np.float32)
                    speech_buffer = np.zeros(0, dtype=np.float32)
                    speech_active = False
                    silence_samples = 0
                    samples_since_sed = 0
                    samples_since_partial = 0
                    current_caption_id = str(uuid.uuid4())
                    await ws.send_text(
                        SoundUpdateEvent(
                            hazards=[],
                            attentions=[],
                            ambients=[],
                            audio_level_db=-80.0,
                        ).model_dump_json()
                    )
                elif msg_type == "config":
                    calm_mode = bool(payload.get("calm_mode", calm_mode))
                elif msg_type == "test_cue":
                    cue_key = str(payload.get("cue", ""))
                    if cue_key in TEST_CUE_MAP:
                        raw_label, conf = TEST_CUE_MAP[cue_key]
                        mapping = map_audioset_label(raw_label)
                        if mapping is not None:
                            grouped = debouncer.update([(raw_label, mapping, conf)], now_ms)
                            await ws.send_text(
                                SoundUpdateEvent(
                                    hazards=grouped["hazard"],
                                    attentions=grouped["attention"],
                                    ambients=[] if calm_mode else grouped["ambient"],
                                    audio_level_db=-18.0,
                                ).model_dump_json()
                            )
                elif msg_type == "ping":
                    await send_status()
                continue

            raw_bytes = msg.get("bytes")
            if not raw_bytes:
                continue

            chunk = pcm16_bytes_to_float32(raw_bytes)
            if chunk.size == 0:
                continue

            if not pipeline.ready:
                # Notify client gently while models warm up
                await send_status()
                continue

            # Update rolling 3.0s ring buffer for SED
            sed_ring = np.concatenate((sed_ring, chunk))
            if sed_ring.size > sed_max_samples:
                sed_ring = sed_ring[-sed_max_samples:]
            samples_since_sed += chunk.size

            # Speech VAD & utterance accumulation
            frame_has_speech = is_speech_frame(chunk, sr=sr)
            if frame_has_speech:
                speech_buffer = np.concatenate((speech_buffer, chunk))
                speech_active = True
                silence_samples = 0
                samples_since_partial += chunk.size
            elif speech_active:
                speech_buffer = np.concatenate((speech_buffer, chunk))
                silence_samples += chunk.size
                samples_since_partial += chunk.size

            should_finalize_speech = speech_active and (
                silence_samples >= silence_finalize_samples
                or speech_buffer.size >= speech_max_samples
            )
            should_partial_speech = (
                speech_active
                and not should_finalize_speech
                and samples_since_partial >= speech_partial_interval
                and speech_buffer.size >= int(0.6 * sr)
            )
            should_run_sed = (
                samples_since_sed >= sed_step_samples
                and sed_ring.size >= int(0.8 * sr)
            )

            if not (should_finalize_speech or should_partial_speech or should_run_sed):
                # Emit lightweight audio level tick so meter stays responsive
                continue

            if inference_busy:
                queue_dropped += 1
                continue

            # Snapshot buffers before offloading to single-worker executor
            sed_snapshot = sed_ring.copy() if should_run_sed else np.zeros(0, dtype=np.float32)
            speech_snapshot = (
                speech_buffer.copy()
                if (should_finalize_speech or should_partial_speech)
                else None
            )
            run_asr_flag = should_finalize_speech or should_partial_speech
            is_final_flag = should_finalize_speech
            caption_id_for_run = current_caption_id

            if should_run_sed:
                samples_since_sed = 0
            if should_partial_speech:
                samples_since_partial = 0
            if should_finalize_speech:
                speech_buffer = np.zeros(0, dtype=np.float32)
                speech_active = False
                silence_samples = 0
                samples_since_partial = 0
                current_caption_id = str(uuid.uuid4())

            inference_busy = True
            try:
                result = await loop.run_in_executor(
                    inference_executor,
                    pipeline.process_window,
                    sed_snapshot,
                    speech_snapshot,
                    run_asr_flag,
                    should_run_sed,
                )
            except Exception:
                traceback.print_exc()
                continue
            finally:
                inference_busy = False

            # Update debouncer whenever SED ran (or to expire stale events cleanly)
            if should_run_sed:
                grouped = debouncer.update(result.sound_detections, now_ms)
                await ws.send_text(
                    SoundUpdateEvent(
                        hazards=grouped["hazard"],
                        attentions=grouped["attention"],
                        ambients=[] if calm_mode else grouped["ambient"],
                        audio_level_db=result.loudness_db,
                    ).model_dump_json()
                )
            else:
                # Still expire stale events silently if needed
                debouncer.update([], now_ms)

            if run_asr_flag and result.text:
                prosody = analyze_prosody(speech_snapshot, sr=sr) if speech_snapshot is not None else None
                if prosody is not None:
                    spk_id, spk_label = speaker_tracker.assign_speaker(prosody, now_ms)
                else:
                    spk_id, spk_label = "spk_1", "Speaker 1"

                cap_ev = CaptionEvent(
                    id=caption_id_for_run,
                    text=result.text,
                    is_final=is_final_flag,
                    timestamp_ms=now_ms,
                    speaker_id=spk_id,
                    speaker_label=spk_label,
                    emotion=result.emotion,
                    emotion_confidence=result.emotion_confidence,
                    overlap_detected=result.overlap_detected,
                    loudness_db=round(compute_rms_db(speech_snapshot), 1)
                    if speech_snapshot is not None
                    else result.loudness_db,
                )
                await ws.send_text(cap_ev.model_dump_json())

            telem = TelemetryEvent(
                asr_ms=result.asr_ms,
                sed_ms=result.sed_ms,
                ser_ms=result.ser_ms,
                total_ms=result.total_ms,
                rtf=result.rtf,
                audio_duration_s=round(
                    (
                        speech_snapshot.size
                        if (run_asr_flag and speech_snapshot is not None)
                        else sed_snapshot.size
                    )
                    / float(sr),
                    2,
                ),
                queue_dropped=queue_dropped,
            )
            await ws.send_text(telem.model_dump_json())

    except WebSocketDisconnect:
        return


FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")

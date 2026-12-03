import asyncio
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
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
from app.taxonomy import SoundMapping, map_audioset_label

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


@dataclass
class _StreamState:
    sed_ring: np.ndarray = field(default_factory=lambda: np.zeros(0, dtype=np.float32))
    pre_roll: np.ndarray = field(default_factory=lambda: np.zeros(0, dtype=np.float32))
    speech_buffer: np.ndarray = field(default_factory=lambda: np.zeros(0, dtype=np.float32))
    speech_active: bool = False
    silence_samples: int = 0
    samples_since_sed: int = 0
    last_partial_samples: int = 0
    last_partial_mono: float = 0.0
    last_audio_mono: float = 0.0
    manual_cue_until_mono: float = 0.0
    current_caption_id: str = field(default_factory=lambda: str(uuid.uuid4()))
    pending_finals: deque[tuple[str, np.ndarray, int]] = field(
        default_factory=lambda: deque(maxlen=2)
    )
    latest_sed_detections: list[tuple[str, SoundMapping, float]] = field(default_factory=list)
    latest_rms_db: float = -80.0
    calm_mode: bool = False
    queue_dropped: int = 0
    last_sound_sig: str = ""
    last_sed_ms: float = 0.0
    last_asr_ms: float = 0.0
    last_ser_ms: float = 0.0
    last_status_mono: float = 0.0


def _sound_signature(grouped: dict[str, list], calm_mode: bool) -> str:
    parts: list[str] = []
    for tier in ("hazard", "attention", "ambient"):
        if tier == "ambient" and calm_mode:
            continue
        for ev in grouped[tier]:
            parts.append(f"{tier}:{ev.id}:{ev.duration_s:.1f}")
    return "|".join(parts)


@app.websocket("/ws/stream")
async def websocket_stream(ws: WebSocket) -> None:
    await ws.accept()
    loop = asyncio.get_running_loop()

    debouncer = SoundEventDebouncer()
    speaker_tracker = SimpleSpeakerTracker()
    state = _StreamState()
    send_lock = asyncio.Lock()
    sed_event = asyncio.Event()
    asr_event = asyncio.Event()
    stop_event = asyncio.Event()

    sr = settings.sample_rate
    sed_max_samples = int(1.5 * sr)
    sed_step_samples = int(0.35 * sr)
    pre_roll_max_samples = int(0.45 * sr)
    silence_finalize_samples = int(0.65 * sr)
    speech_max_samples = int(7.0 * sr)
    speech_overlap_samples = int(0.35 * sr)
    partial_min_samples = int(0.45 * sr)
    partial_step_samples = int(0.45 * sr)

    async def safe_send(text: str) -> None:
        if stop_event.is_set():
            return
        async with send_lock:
            try:
                await ws.send_text(text)
            except Exception:
                stop_event.set()

    async def send_status() -> None:
        state_str = "error" if pipeline.error else ("ready" if pipeline.ready else "loading")
        ev = ServerStatusEvent(
            state=state_str,
            models=pipeline.model_summary(),
            device=pipeline.device,
            message=pipeline.error or ("; ".join(pipeline.warnings) if pipeline.warnings else None),
        )
        await safe_send(ev.model_dump_json())

    async def emit_sound_events(grouped: dict[str, list], rms_db: float, force: bool = False) -> bool:
        sig = _sound_signature(grouped, state.calm_mode)
        if not force and not sig and not state.last_sound_sig:
            return False
        state.last_sound_sig = sig
        await safe_send(
            SoundUpdateEvent(
                hazards=grouped["hazard"],
                attentions=grouped["attention"],
                ambients=[] if state.calm_mode else grouped["ambient"],
                audio_level_db=round(rms_db, 1),
            ).model_dump_json()
        )
        return True

    def enqueue_final_speech(utterance: np.ndarray, cid: str, ts_ms: int) -> None:
        if len(state.pending_finals) == state.pending_finals.maxlen:
            state.queue_dropped += 1
        state.pending_finals.append((cid, utterance, ts_ms))

    async def sed_loop() -> None:
        while not stop_event.is_set():
            try:
                await asyncio.wait_for(sed_event.wait(), timeout=0.35)
            except asyncio.TimeoutError:
                pass
            sed_event.clear()
            if stop_event.is_set() or not pipeline.ready:
                continue

            now_mono = time.monotonic()
            now_ms = int(time.time() * 1000)

            # Respect recent manual cue briefly when no audio is streaming
            if now_mono < state.manual_cue_until_mono and (now_mono - state.last_audio_mono) > 0.6:
                continue

            audio_recent = (now_mono - state.last_audio_mono) <= 0.75
            if audio_recent and state.sed_ring.size >= int(0.45 * sr):
                ring = state.sed_ring.copy()
                state.samples_since_sed = 0
                rms_db = compute_rms_db(ring)
                if rms_db < -50.0:
                    detections: list[tuple[str, SoundMapping, float]] = []
                    sed_ms = 0.0
                else:
                    try:
                        detections, sed_ms = await loop.run_in_executor(
                            inference_executor, pipeline.run_sed, ring
                        )
                    except Exception:
                        traceback.print_exc()
                        continue

                state.latest_sed_detections = detections
                state.last_sed_ms = round(sed_ms, 1)
                grouped = debouncer.update(detections, now_ms)
                emitted = await emit_sound_events(grouped, rms_db, force=bool(detections))
                if sed_ms > 0 and (emitted or detections):
                    await safe_send(
                        TelemetryEvent(
                            asr_ms=state.last_asr_ms,
                            sed_ms=state.last_sed_ms,
                            ser_ms=state.last_ser_ms,
                            total_ms=round(state.last_sed_ms + state.last_asr_ms + state.last_ser_ms, 1),
                            rtf=round((sed_ms / 1000.0) / max(0.25, ring.size / float(sr)), 3),
                            audio_duration_s=round(ring.size / float(sr), 2),
                            queue_dropped=state.queue_dropped,
                        ).model_dump_json()
                    )
            elif debouncer.has_active():
                # Immediately flush expired alerts when stream stops or goes quiet
                state.latest_sed_detections = []
                grouped = debouncer.update([], now_ms)
                await emit_sound_events(grouped, -80.0, force=True)

    async def asr_loop() -> None:
        while not stop_event.is_set():
            try:
                await asyncio.wait_for(asr_event.wait(), timeout=0.25)
            except asyncio.TimeoutError:
                pass
            asr_event.clear()
            if stop_event.is_set() or not pipeline.ready:
                continue

            now_mono = time.monotonic()
            # Finalize dangling utterance if client paused audio without explicit reset
            if (
                state.speech_active
                and (now_mono - state.last_audio_mono) > 0.7
                and state.speech_buffer.size >= int(0.35 * sr)
            ):
                enqueue_final_speech(
                    state.speech_buffer.copy(),
                    state.current_caption_id,
                    int(time.time() * 1000),
                )
                state.speech_buffer = np.zeros(0, dtype=np.float32)
                state.speech_active = False
                state.silence_samples = 0
                state.last_partial_samples = 0
                state.current_caption_id = str(uuid.uuid4())

            # Priority 1: finalized utterances
            while state.pending_finals and not stop_event.is_set():
                cid, audio_seg, ts_ms = state.pending_finals.popleft()
                try:
                    text, asr_ms = await loop.run_in_executor(
                        inference_executor, pipeline.run_asr, audio_seg
                    )
                except Exception:
                    traceback.print_exc()
                    continue

                state.last_asr_ms = round(asr_ms, 1)
                if not text:
                    continue

                try:
                    emotion, emo_conf, ser_ms = await loop.run_in_executor(
                        inference_executor,
                        pipeline.run_ser,
                        audio_seg,
                        state.latest_sed_detections,
                    )
                except Exception:
                    emotion, emo_conf, ser_ms = "neutral", 0.0, 0.0

                state.last_ser_ms = round(ser_ms, 1)
                prosody = analyze_prosody(audio_seg, sr=sr)
                spk_id, spk_label = speaker_tracker.assign_speaker(prosody, ts_ms)
                overlap = any(m.is_overlap_cue for _, m, _ in state.latest_sed_detections)

                cap_ev = CaptionEvent(
                    id=cid,
                    text=text,
                    is_final=True,
                    timestamp_ms=ts_ms,
                    speaker_id=spk_id,
                    speaker_label=spk_label,
                    emotion=emotion,
                    emotion_confidence=emo_conf,
                    overlap_detected=overlap,
                    loudness_db=round(compute_rms_db(audio_seg), 1),
                )
                await safe_send(cap_ev.model_dump_json())

                total_ms = round(asr_ms + ser_ms, 1)
                dur_s = max(0.25, audio_seg.size / float(sr))
                await safe_send(
                    TelemetryEvent(
                        asr_ms=state.last_asr_ms,
                        sed_ms=state.last_sed_ms,
                        ser_ms=state.last_ser_ms,
                        total_ms=total_ms,
                        rtf=round((total_ms / 1000.0) / dur_s, 3),
                        audio_duration_s=round(dur_s, 2),
                        queue_dropped=state.queue_dropped,
                    ).model_dump_json()
                )

            # Priority 2: live partial update for current active utterance (skip SER for speed)
            now_mono = time.monotonic()
            if (
                not stop_event.is_set()
                and state.speech_active
                and state.speech_buffer.size >= partial_min_samples
                and (now_mono - state.last_partial_mono) >= 0.45
                and (state.speech_buffer.size - state.last_partial_samples) >= int(0.35 * sr)
            ):
                audio_seg = state.speech_buffer.copy()
                cid = state.current_caption_id
                state.last_partial_mono = now_mono
                state.last_partial_samples = audio_seg.size
                ts_ms = int(time.time() * 1000)
                try:
                    text, asr_ms = await loop.run_in_executor(
                        inference_executor, pipeline.run_asr, audio_seg
                    )
                except Exception:
                    continue

                state.last_asr_ms = round(asr_ms, 1)
                if not text or not state.speech_active or state.current_caption_id != cid:
                    continue

                spk_num = getattr(speaker_tracker, "_current_idx", 0) + 1
                spk_id = f"spk_{spk_num}"
                spk_label = f"Speaker {spk_num}"
                overlap = any(m.is_overlap_cue for _, m, _ in state.latest_sed_detections)

                cap_ev = CaptionEvent(
                    id=cid,
                    text=text,
                    is_final=False,
                    timestamp_ms=ts_ms,
                    speaker_id=spk_id,
                    speaker_label=spk_label,
                    emotion="neutral",
                    emotion_confidence=0.0,
                    overlap_detected=overlap,
                    loudness_db=round(compute_rms_db(audio_seg), 1),
                )
                await safe_send(cap_ev.model_dump_json())

                dur_s = max(0.25, audio_seg.size / float(sr))
                await safe_send(
                    TelemetryEvent(
                        asr_ms=state.last_asr_ms,
                        sed_ms=state.last_sed_ms,
                        ser_ms=state.last_ser_ms,
                        total_ms=state.last_asr_ms,
                        rtf=round((asr_ms / 1000.0) / dur_s, 3),
                        audio_duration_s=round(dur_s, 2),
                        queue_dropped=state.queue_dropped,
                    ).model_dump_json()
                )

    await send_status()
    sed_task = asyncio.create_task(sed_loop())
    asr_task = asyncio.create_task(asr_loop())

    try:
        while not stop_event.is_set():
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
                    state.sed_ring = np.zeros(0, dtype=np.float32)
                    state.pre_roll = np.zeros(0, dtype=np.float32)
                    state.speech_buffer = np.zeros(0, dtype=np.float32)
                    state.speech_active = False
                    state.silence_samples = 0
                    state.samples_since_sed = 0
                    state.last_partial_samples = 0
                    state.manual_cue_until_mono = 0.0
                    state.pending_finals.clear()
                    state.latest_sed_detections = []
                    state.last_sound_sig = ""
                    state.current_caption_id = str(uuid.uuid4())
                    await safe_send(
                        SoundUpdateEvent(
                            hazards=[],
                            attentions=[],
                            ambients=[],
                            audio_level_db=-80.0,
                        ).model_dump_json()
                    )
                elif msg_type == "config":
                    state.calm_mode = bool(payload.get("calm_mode", state.calm_mode))
                elif msg_type == "test_cue":
                    cue_key = str(payload.get("cue", ""))
                    if cue_key in TEST_CUE_MAP:
                        raw_label, conf = TEST_CUE_MAP[cue_key]
                        mapping = map_audioset_label(raw_label)
                        if mapping is not None:
                            state.manual_cue_until_mono = time.monotonic() + 2.5
                            grouped = debouncer.update([(raw_label, mapping, conf)], now_ms)
                            await emit_sound_events(grouped, -18.0, force=True)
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
                now_mono = time.monotonic()
                if (now_mono - state.last_status_mono) > 1.0:
                    state.last_status_mono = now_mono
                    await send_status()
                continue

            state.last_audio_mono = time.monotonic()
            state.latest_rms_db = compute_rms_db(chunk)

            # Update compact rolling 1.5s ring buffer for fast SED onset & rapid clear
            state.sed_ring = np.concatenate((state.sed_ring, chunk))
            if state.sed_ring.size > sed_max_samples:
                state.sed_ring = state.sed_ring[-sed_max_samples:]
            state.samples_since_sed += chunk.size
            if state.samples_since_sed >= sed_step_samples:
                sed_event.set()

            # Speech VAD with pre-roll so sentence openings are never clipped
            if is_speech_frame(chunk, sr=sr):
                if not state.speech_active:
                    if state.pre_roll.size > 0:
                        state.speech_buffer = np.concatenate((state.pre_roll, chunk))
                    else:
                        state.speech_buffer = chunk.copy()
                    state.speech_active = True
                    state.last_partial_samples = 0
                else:
                    state.speech_buffer = np.concatenate((state.speech_buffer, chunk))
                state.silence_samples = 0
            elif state.speech_active:
                state.speech_buffer = np.concatenate((state.speech_buffer, chunk))
                state.silence_samples += chunk.size
            else:
                state.pre_roll = np.concatenate((state.pre_roll, chunk))
                if state.pre_roll.size > pre_roll_max_samples:
                    state.pre_roll = state.pre_roll[-pre_roll_max_samples:]

            if state.speech_active:
                hit_max_len = state.speech_buffer.size >= speech_max_samples
                hit_silence = state.silence_samples >= silence_finalize_samples
                if hit_silence or hit_max_len:
                    utterance = state.speech_buffer.copy()
                    cid = state.current_caption_id
                    enqueue_final_speech(utterance, cid, now_ms)
                    state.current_caption_id = str(uuid.uuid4())
                    state.last_partial_samples = 0

                    if hit_max_len and not hit_silence:
                        # Carry small acoustic overlap into the next turn so words aren't cut in half
                        state.speech_buffer = utterance[-speech_overlap_samples:].copy()
                        state.speech_active = True
                        state.silence_samples = 0
                    else:
                        state.speech_buffer = np.zeros(0, dtype=np.float32)
                        state.pre_roll = np.zeros(0, dtype=np.float32)
                        state.speech_active = False
                        state.silence_samples = 0
                    asr_event.set()
                elif (
                    state.speech_buffer.size >= partial_min_samples
                    and (state.speech_buffer.size - state.last_partial_samples) >= partial_step_samples
                ):
                    asr_event.set()

    except WebSocketDisconnect:
        pass
    finally:
        stop_event.set()
        sed_event.set()
        asr_event.set()
        sed_task.cancel()
        asr_task.cancel()
        await asyncio.gather(sed_task, asr_task, return_exceptions=True)


FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")

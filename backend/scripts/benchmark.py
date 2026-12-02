import argparse
from pathlib import Path
import statistics
import time
import wave
import numpy as np

from app.config import settings
from app.demo_generator import ensure_demo_audio
from app.pipeline import ContextCaptionPipeline


def _load_wav_float32(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as wf:
        frames = wf.readframes(wf.getnframes())
        samples = np.frombuffer(frames, dtype="<i2").astype(np.float32) / 32768.0
    return samples


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark ContextCaptions ML pipeline on local hardware.")
    parser.add_argument("--runs", type=int, default=3, help="Number of benchmark iterations per clip")
    parser.add_argument("--audio", type=str, default=None, help="Optional path to a 16kHz mono WAV file")
    args = parser.parse_args()

    demo_dir = Path(__file__).resolve().parent.parent / "demo_audio"
    ensure_demo_audio(demo_dir, sr=settings.sample_rate)

    if args.audio:
        clips = [(Path(args.audio).name, _load_wav_float32(Path(args.audio)))]
    else:
        clips = [
            (p.name, _load_wav_float32(p))
            for p in sorted(demo_dir.glob("*.wav"))
        ]

    print(f"Loading pipeline (device={settings.device}, mock={settings.mock_models})...")
    t_load0 = time.perf_counter()
    pipeline = ContextCaptionPipeline(settings)
    pipeline.load_models()
    load_s = time.perf_counter() - t_load0
    print(f"Models loaded in {load_s:.2f}s on device={pipeline.device}")
    print(f"Models: {pipeline.model_summary()}\n")

    asr_lat, sed_lat, ser_lat, total_lat, rtf_vals = [], [], [], [], []
    rows = []

    for name, audio in clips:
        window = audio[: min(audio.size, 5 * settings.sample_rate)]
        last_res = None
        for _ in range(args.runs):
            res = pipeline.process_window(
                sed_audio_16k=window,
                speech_audio_16k=window,
                run_asr=True,
                run_sed=True,
            )
            last_res = res
            asr_lat.append(res.asr_ms)
            sed_lat.append(res.sed_ms)
            ser_lat.append(res.ser_ms)
            total_lat.append(res.total_ms)
            rtf_vals.append(res.rtf)

        detected = ", ".join(
            f"{m.display_name} ({m.tier}, {conf:.2f})"
            for _, m, conf in (last_res.sound_detections if last_res else [])[:4]
        ) or "none"
        rows.append((name, last_res.total_ms if last_res else 0.0, last_res.rtf if last_res else 0.0, detected))

    def _p95(vals: list[float]) -> float:
        if len(vals) < 2:
            return vals[0] if vals else 0.0
        ordered = sorted(vals)
        idx = min(len(ordered) - 1, int(0.95 * (len(ordered) - 1)))
        return ordered[idx]

    print("| Clip | Last Total (ms) | RTF | Top Detected Sound Events |")
    print("|---|---:|---:|---|")
    for name, tot, rtf, det in rows:
        print(f"| `{name}` | {tot:.1f} | {rtf:.3f} | {det} |")

    print("\n### Aggregate Latency Summary")
    print(f"- **ASR Median / P95:** {statistics.median(asr_lat):.1f} ms / {_p95(asr_lat):.1f} ms")
    print(f"- **SED Median / P95:** {statistics.median(sed_lat):.1f} ms / {_p95(sed_lat):.1f} ms")
    print(f"- **SER Median / P95:** {statistics.median(ser_lat):.1f} ms / {_p95(ser_lat):.1f} ms")
    print(f"- **Total Median / P95:** {statistics.median(total_lat):.1f} ms / {_p95(total_lat):.1f} ms")
    print(f"- **Mean RTF (<1.0 = real-time):** {statistics.mean(rtf_vals):.3f}")


if __name__ == "__main__":
    main()

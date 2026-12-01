from pathlib import Path
import wave
import numpy as np


DEMO_SCENES_META = [
    {
        "filename": "emergency_alarm_demo.wav",
        "title": "Fire Alarm & Siren Alert",
        "description": "Tests Tier-1 Safety Hazard Radar with 3.1 kHz smoke alarm pulses & siren sweep.",
        "expected_tier": "hazard",
    },
    {
        "filename": "door_knock_chime_demo.wav",
        "title": "Door Knock & Doorbell Chime",
        "description": "Tests Tier-1.5 Attention cues with percussive knocks and a two-tone doorbell.",
        "expected_tier": "attention",
    },
    {
        "filename": "ambient_melody_demo.wav",
        "title": "Ambient Music & Applause",
        "description": "Tests Tier-3 Ambient debouncing and Calm Mode filtering.",
        "expected_tier": "ambient",
    },
]


def _write_wav_pcm16(path: Path, samples: np.ndarray, sr: int = 16000) -> None:
    clipped = np.clip(samples, -1.0, 1.0)
    pcm16 = (clipped * 32767.0).astype("<i2")
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm16.tobytes())


def ensure_demo_audio(demo_dir: Path, sr: int = 16000) -> list[dict]:
    """Generate self-contained 16 kHz mono WAV demo scenes if missing."""
    demo_dir.mkdir(parents=True, exist_ok=True)

    # 1. Fire alarm / smoke detector (T3 temporal-3 3.1 kHz pulse) + siren sweep
    alarm_path = demo_dir / "emergency_alarm_demo.wav"
    if not alarm_path.exists():
        dur = 7.0
        t = np.linspace(0, dur, int(sr * dur), endpoint=False, dtype=np.float32)
        sig = np.zeros_like(t)
        # First 3.5s: Smoke detector 3.1 kHz + 2.8 kHz pulse pattern (0.4s on, 0.25s off)
        for start in [0.2, 0.85, 1.5, 2.35, 3.0]:
            mask = (t >= start) & (t < start + 0.40)
            sig[mask] += 0.45 * np.sin(2 * np.pi * 3100.0 * t[mask])
            sig[mask] += 0.20 * np.sin(2 * np.pi * 2850.0 * t[mask])
        # Next 3.5s: Alternating two-tone / swept emergency siren (700 Hz <-> 1400 Hz)
        siren_mask = t >= 3.8
        ts = t[siren_mask] - 3.8
        freq = 950.0 + 420.0 * np.sin(2 * np.pi * 1.4 * ts)
        phase = 2 * np.pi * np.cumsum(freq) / sr
        sig[siren_mask] += 0.45 * np.sin(phase) + 0.15 * np.sin(2 * phase)
        _write_wav_pcm16(alarm_path, sig, sr)

    # 2. Door knock + two-tone doorbell chime (E5 -> C5)
    door_path = demo_dir / "door_knock_chime_demo.wav"
    if not door_path.exists():
        dur = 6.5
        t = np.linspace(0, dur, int(sr * dur), endpoint=False, dtype=np.float32)
        rng = np.random.default_rng(42)
        sig = np.zeros_like(t)
        # Three crisp wooden knocks at 0.4s, 0.72s, 1.04s and again at 4.6s, 4.9s
        for k_time in [0.4, 0.72, 1.04, 4.6, 4.92]:
            mask = (t >= k_time) & (t < k_time + 0.12)
            tk = t[mask] - k_time
            env = np.exp(-tk * 38.0)
            knock_wave = (
                0.55 * np.sin(2 * np.pi * 165.0 * tk)
                + 0.35 * np.sin(2 * np.pi * 340.0 * tk)
                + 0.25 * rng.normal(0.0, 0.35, size=tk.shape)
            )
            sig[mask] += (env * knock_wave).astype(np.float32)

        # Two-tone doorbell chime at 2.0s (E5=659.25Hz) and 2.55s (C5=523.25Hz)
        for c_time, f0 in [(2.0, 659.25), (2.55, 523.25)]:
            mask = (t >= c_time) & (t < c_time + 1.4)
            tc = t[mask] - c_time
            env = np.exp(-tc * 2.8)
            chime = (
                0.48 * np.sin(2 * np.pi * f0 * tc)
                + 0.20 * np.sin(2 * np.pi * (f0 * 2.0) * tc)
                + 0.08 * np.sin(2 * np.pi * (f0 * 3.0) * tc)
            )
            sig[mask] += (env * chime).astype(np.float32)
        _write_wav_pcm16(door_path, sig, sr)

    # 3. Ambient music chord progression + applause-like bursts
    ambient_path = demo_dir / "ambient_melody_demo.wav"
    if not ambient_path.exists():
        dur = 7.0
        t = np.linspace(0, dur, int(sr * dur), endpoint=False, dtype=np.float32)
        sig = np.zeros_like(t)
        chords = [
            (0.0, 2.0, [261.63, 329.63, 392.00]),  # C major
            (2.0, 4.0, [220.00, 261.63, 329.63]),  # A minor
            (4.0, 6.8, [174.61, 220.00, 261.63, 349.23]),  # F major
        ]
        for s_t, e_t, freqs in chords:
            mask = (t >= s_t) & (t < e_t)
            tc = t[mask] - s_t
            fade = np.minimum(1.0, tc / 0.15) * np.minimum(1.0, (e_t - t[mask]) / 0.15)
            chord_wave = sum(np.sin(2 * np.pi * f * tc) + 0.3 * np.sin(4 * np.pi * f * tc) for f in freqs)
            sig[mask] += (0.14 * fade * chord_wave).astype(np.float32)
        _write_wav_pcm16(ambient_path, sig, sr)

    return [
        {
            **meta,
            "url": f"/api/demo-scenes/{meta['filename']}",
        }
        for meta in DEMO_SCENES_META
    ]

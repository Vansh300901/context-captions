from dataclasses import dataclass
import numpy as np


def pcm16_bytes_to_float32(data: bytes) -> np.ndarray:
    """Convert little-endian signed 16-bit PCM bytes to float32 in [-1.0, 1.0]."""
    if not data:
        return np.zeros(0, dtype=np.float32)
    usable = len(data) - (len(data) % 2)
    if usable <= 0:
        return np.zeros(0, dtype=np.float32)
    samples = np.frombuffer(data[:usable], dtype="<i2").astype(np.float32)
    return samples / 32768.0


def float32_bytes_to_array(data: bytes) -> np.ndarray:
    """Convert little-endian float32 PCM bytes to clipped float32 ndarray."""
    if not data:
        return np.zeros(0, dtype=np.float32)
    usable = len(data) - (len(data) % 4)
    if usable <= 0:
        return np.zeros(0, dtype=np.float32)
    samples = np.frombuffer(data[:usable], dtype="<f4").astype(np.float32)
    return np.clip(samples, -1.0, 1.0)


def compute_rms_db(audio: np.ndarray) -> float:
    """Compute RMS level in dBFS (floored at -80.0 dB)."""
    if audio.size == 0:
        return -80.0
    rms = float(np.sqrt(np.mean(np.square(audio), dtype=np.float64)))
    if rms <= 1e-6:
        return -80.0
    return max(-80.0, float(20.0 * np.log10(rms)))


def _spectral_flatness(audio: np.ndarray) -> float:
    if audio.size < 64:
        return 1.0
    windowed = audio * np.hanning(audio.size).astype(np.float32)
    spectrum = np.abs(np.fft.rfft(windowed)) + 1e-9
    geo_mean = float(np.exp(np.mean(np.log(spectrum))))
    arith_mean = float(np.mean(spectrum))
    if arith_mean <= 1e-9:
        return 1.0
    return geo_mean / arith_mean


def is_speech_frame(audio: np.ndarray, sr: int = 16000, energy_db_thresh: float = -52.0) -> bool:
    """Lightweight energy + speech-band ratio + spectral flatness VAD."""
    if audio.size < 320:
        return False
    db = compute_rms_db(audio)
    if db < energy_db_thresh:
        return False

    # Check proportion of energy in human speech fundamental/formant range (85 Hz - 3800 Hz)
    fft = np.abs(np.fft.rfft(audio * np.hanning(audio.size).astype(np.float32))) ** 2
    freqs = np.fft.rfftfreq(audio.size, d=1.0 / sr)
    total_energy = float(np.sum(fft)) + 1e-12
    speech_mask = (freqs >= 85.0) & (freqs <= 3800.0)
    speech_ratio = float(np.sum(fft[speech_mask]) / total_energy)

    # Pure high-frequency alarms (>3kHz narrowband) shouldn't falsely trigger speech alone
    flatness = _spectral_flatness(audio)
    return speech_ratio >= 0.22 and flatness < 0.92


@dataclass
class ProsodyMetrics:
    rms_db: float
    is_whisper: bool
    is_loud_urgent: bool
    estimated_pitch_hz: float
    spectral_centroid_hz: float


def estimate_pitch_hz(audio: np.ndarray, sr: int = 16000) -> float:
    """Estimate dominant voiced pitch via autocorrelation in 75-380 Hz."""
    if audio.size < int(0.05 * sr):
        return 0.0
    frame = audio[: min(audio.size, sr)]
    frame = frame - np.mean(frame)
    if float(np.max(np.abs(frame))) < 1e-3:
        return 0.0
    corr = np.correlate(frame, frame, mode="full")
    corr = corr[len(corr) // 2 :]
    min_lag = max(1, int(sr / 380))
    max_lag = min(len(corr) - 1, int(sr / 75))
    if max_lag <= min_lag:
        return 0.0
    segment = corr[min_lag:max_lag]
    peak_idx = int(np.argmax(segment)) + min_lag
    if corr[0] <= 1e-9 or corr[peak_idx] / corr[0] < 0.22:
        return 0.0
    return float(sr / peak_idx)


def analyze_prosody(audio: np.ndarray, sr: int = 16000) -> ProsodyMetrics:
    """Extract loudness, whisper/urgency flags, pitch, and spectral centroid."""
    rms_db = compute_rms_db(audio)
    pitch = estimate_pitch_hz(audio, sr)

    if audio.size >= 64:
        mag = np.abs(np.fft.rfft(audio * np.hanning(audio.size).astype(np.float32)))
        freqs = np.fft.rfftfreq(audio.size, d=1.0 / sr)
        mag_sum = float(np.sum(mag)) + 1e-9
        centroid = float(np.sum(freqs * mag) / mag_sum)
    else:
        centroid = 0.0

    # Whispered speech has low RMS (-42 to -28 dB) and weak voiced periodicity (pitch == 0)
    is_whisper = (-45.0 <= rms_db <= -27.5) and (pitch == 0.0) and (centroid > 900.0)
    # Loud / urgent speech is significantly elevated in RMS
    is_loud_urgent = rms_db > -13.5

    return ProsodyMetrics(
        rms_db=rms_db,
        is_whisper=is_whisper,
        is_loud_urgent=is_loud_urgent,
        estimated_pitch_hz=pitch,
        spectral_centroid_hz=centroid,
    )


class SimpleSpeakerTracker:
    """Lightweight acoustic turn-change speaker tracker based on pause + pitch/centroid profile."""

    def __init__(self, pause_threshold_ms: int = 1400, max_speakers: int = 4) -> None:
        self.pause_threshold_ms = pause_threshold_ms
        self.max_speakers = max_speakers
        self._profiles: list[tuple[float, float]] = []  # (pitch_hz, centroid_hz)
        self._current_idx: int = 0
        self._last_speech_ms: int | None = None

    def reset(self) -> None:
        self._profiles.clear()
        self._current_idx = 0
        self._last_speech_ms = None

    def assign_speaker(self, prosody: ProsodyMetrics, timestamp_ms: int) -> tuple[str, str]:
        if not self._profiles:
            pitch = prosody.estimated_pitch_hz or 150.0
            centroid = prosody.spectral_centroid_hz or 1200.0
            self._profiles.append((pitch, centroid))
            self._current_idx = 0
            self._last_speech_ms = timestamp_ms
            return "spk_1", "Speaker 1"

        gap_ms = 0 if self._last_speech_ms is None else (timestamp_ms - self._last_speech_ms)
        self._last_speech_ms = timestamp_ms

        pitch = prosody.estimated_pitch_hz
        centroid = prosody.spectral_centroid_hz

        if gap_ms >= self.pause_threshold_ms and (pitch > 0 or centroid > 0):
            # Compare against existing speaker profiles
            best_idx = self._current_idx
            best_dist = float("inf")
            for idx, (p_ref, c_ref) in enumerate(self._profiles):
                p_diff = abs((pitch or p_ref) - p_ref) / max(p_ref, 80.0)
                c_diff = abs((centroid or c_ref) - c_ref) / max(c_ref, 300.0)
                dist = 0.65 * p_diff + 0.35 * c_diff
                if dist < best_dist:
                    best_dist = dist
                    best_idx = idx

            if best_dist > 0.34 and pitch > 0 and len(self._profiles) < self.max_speakers:
                self._profiles.append((pitch or 150.0, centroid or 1200.0))
                self._current_idx = len(self._profiles) - 1
            else:
                self._current_idx = best_idx
                # Smooth EMA update
                p_old, c_old = self._profiles[self._current_idx]
                p_new = (0.8 * p_old + 0.2 * pitch) if pitch > 0 else p_old
                c_new = (0.8 * c_old + 0.2 * centroid) if centroid > 0 else c_old
                self._profiles[self._current_idx] = (p_new, c_new)

        spk_num = self._current_idx + 1
        return f"spk_{spk_num}", f"Speaker {spk_num}"

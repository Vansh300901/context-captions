from dataclasses import dataclass, field
from pathlib import Path
import re
import time
import numpy as np
import torch

from app.audio_utils import analyze_prosody, compute_rms_db, is_speech_frame
from app.config import Settings
from app.schemas import EmotionLabel
from app.taxonomy import SoundMapping, map_audioset_label


WHISPER_HF_MAP: dict[str, str] = {
    "tiny.en": "openai/whisper-tiny.en",
    "base.en": "openai/whisper-base.en",
    "small.en": "openai/whisper-small.en",
    "medium.en": "openai/whisper-medium.en",
    "tiny": "openai/whisper-tiny",
    "base": "openai/whisper-base",
    "small": "openai/whisper-small",
    "medium": "openai/whisper-medium",
}

_SILENCE_HALLUCINATIONS = {
    "thank you",
    "thanks for watching",
    "thank you for watching",
    "you",
    "bye",
    "subscribe",
    "mbc",
}

_BRACKET_ONLY_RE = re.compile(r"^(?:\[[^\]]*\]|\([^)]*\)|[\s.,!?;:\-])*$")


def _clean_asr_text(text: str, rms_db: float) -> str:
    """Trim whitespace, suppress silence hallucinations, and drop empty bracketed artifacts."""
    cleaned = " ".join(text.strip().split())
    if not cleaned:
        return ""
    if _BRACKET_ONLY_RE.match(cleaned):
        return ""
    stripped = re.sub(r"[^a-zA-Z0-9\s']", "", cleaned).strip().lower()
    if not stripped:
        return ""
    if rms_db < -42.0 and stripped in _SILENCE_HALLUCINATIONS:
        return ""
    return cleaned


SER_LABEL_MAP: dict[str, EmotionLabel] = {
    "neu": "neutral",
    "neutral": "neutral",
    "hap": "happy",
    "happy": "happy",
    "ang": "angry",
    "angry": "angry",
    "sad": "sad",
}


@dataclass
class PipelineResult:
    text: str = ""
    emotion: EmotionLabel = "neutral"
    emotion_confidence: float = 0.0
    loudness_db: float = -80.0
    overlap_detected: bool = False
    sound_detections: list[tuple[str, SoundMapping, float]] = field(default_factory=list)
    asr_ms: float = 0.0
    sed_ms: float = 0.0
    ser_ms: float = 0.0
    total_ms: float = 0.0
    rtf: float = 0.0


class ContextCaptionPipeline:
    """Unified low-latency pipeline: Faster-Whisper ASR + AST SED (optional LoRA) + Wav2Vec2 SER."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.device = self._resolve_device(settings.device)
        self.ready = False
        self.error: str | None = None
        self.warnings: list[str] = []

        self._whisper = None
        self._hf_whisper_processor = None
        self._hf_whisper_model = None
        self._hf_whisper_id: str = ""
        self._sed_extractor = None
        self._sed_model = None
        self._sed_id2label: dict[int, str] = {}
        self._ser_extractor = None
        self._ser_model = None
        self._ser_id2label: dict[int, str] = {}
        self.sed_lora_loaded = False
        self.asr_device = "cpu"
        self.asr_compute_type = "int8"

    @staticmethod
    def _resolve_device(requested: str) -> str:
        if requested == "cpu":
            return "cpu"
        if requested == "cuda":
            return "cuda" if torch.cuda.is_available() else "cpu"
        if requested == "mps":
            return "mps" if torch.backends.mps.is_available() else "cpu"
        # "auto"
        if torch.cuda.is_available():
            return "cuda"
        if torch.backends.mps.is_available():
            return "mps"
        return "cpu"

    def load_models(self) -> None:
        """Load ASR, SED (with optional LoRA merge), and SER models."""
        if self.settings.mock_models:
            self.device = "cpu"
            self.ready = True
            return

        from transformers import (
            AutoFeatureExtractor,
            AutoModelForAudioClassification,
            WhisperForConditionalGeneration,
            WhisperProcessor,
        )

        # 1. ASR: PyTorch CUDA FP16 Whisper on GPU (avoids CUDA 13/12 ctranslate2 mismatch),
        # or faster-whisper int8 on CPU / Apple Silicon.
        if self.device == "cuda":
            hf_id = (
                self.settings.whisper_model
                if "/" in self.settings.whisper_model
                else WHISPER_HF_MAP.get(self.settings.whisper_model, "openai/whisper-small.en")
            )
            try:
                self._hf_whisper_processor = WhisperProcessor.from_pretrained(hf_id)
                hf_model = WhisperForConditionalGeneration.from_pretrained(hf_id)
                hf_model.eval()
                hf_model.to("cuda", dtype=torch.float16)
                self._hf_whisper_model = hf_model
                self._hf_whisper_id = hf_id
                self.asr_device = "cuda"
                self.asr_compute_type = "float16 (torch)"
            except Exception as exc:
                self._hf_whisper_model = None
                self._hf_whisper_processor = None
                self.warnings.append(
                    f"PyTorch Whisper CUDA fallback to CPU int8 ({str(exc)[:100]})."
                )
                from faster_whisper import WhisperModel

                self._whisper = WhisperModel(
                    self.settings.whisper_model,
                    device="cpu",
                    compute_type="int8",
                    cpu_threads=self.settings.cpu_threads,
                )
                self.asr_device = "cpu"
                self.asr_compute_type = "int8"
        else:
            from faster_whisper import WhisperModel

            self._whisper = WhisperModel(
                self.settings.whisper_model,
                device="cpu",
                compute_type="int8",
                cpu_threads=self.settings.cpu_threads,
            )
            self.asr_device = "cpu"
            self.asr_compute_type = "int8"

        # 2. SED: Audio Spectrogram Transformer (AudioSet 527 multi-label, FP16 on CUDA)
        if self.settings.enable_sed:
            try:
                self._sed_extractor = AutoFeatureExtractor.from_pretrained(self.settings.sed_model_id)
                sed_model = AutoModelForAudioClassification.from_pretrained(self.settings.sed_model_id)

                if self.settings.sed_lora_path and Path(self.settings.sed_lora_path).exists():
                    from peft import PeftModel

                    sed_model = PeftModel.from_pretrained(sed_model, self.settings.sed_lora_path)
                    sed_model = sed_model.merge_and_unload()
                    self.sed_lora_loaded = True

                sed_model.eval()
                try:
                    if self.device == "cuda":
                        sed_model.to("cuda", dtype=torch.float16)
                    else:
                        sed_model.to(self.device)
                except Exception:
                    self.device = "cpu"
                    sed_model.to("cpu", dtype=torch.float32)

                self._sed_model = sed_model
                self._sed_id2label = {int(k): v for k, v in sed_model.config.id2label.items()}
            except Exception as exc:
                self._sed_model = None
                hint = "low disk space" if "No space left" in str(exc) else str(exc)[:120]
                self.warnings.append(f"SED neural model unavailable ({hint}); using spectral fallback.")
        else:
            self.warnings.append("SED neural model disabled (ENABLE_SED=0); using spectral fallback.")

        # 3. SER: Speech Emotion Recognition (Wav2Vec2 SUPERB ER, FP16 on CUDA)
        if self.settings.enable_ser:
            try:
                self._ser_extractor = AutoFeatureExtractor.from_pretrained(self.settings.ser_model_id)
                ser_model = AutoModelForAudioClassification.from_pretrained(self.settings.ser_model_id)
                ser_model.eval()
                try:
                    if self.device == "cuda":
                        ser_model.to("cuda", dtype=torch.float16)
                    else:
                        ser_model.to(self.device)
                except Exception:
                    ser_model.to("cpu", dtype=torch.float32)

                self._ser_model = ser_model
                self._ser_id2label = {int(k): v for k, v in ser_model.config.id2label.items()}
            except Exception as exc:
                self._ser_model = None
                hint = "low disk space" if "No space left" in str(exc) else str(exc)[:120]
                self.warnings.append(f"SER neural model unavailable ({hint}); using acoustic prosody fallback.")
        else:
            self.warnings.append("SER neural model disabled (ENABLE_SER=0); using acoustic prosody fallback.")

        self.ready = True

    def model_summary(self) -> dict[str, str]:
        if self.settings.mock_models:
            return {
                "asr": "mock-whisper",
                "sed": "mock-ast-audioset",
                "ser": "mock-wav2vec2-ser",
            }
        sed_desc = (
            self.settings.sed_model_id + (" +LoRA" if self.sed_lora_loaded else "")
            if self._sed_model is not None
            else "fallback-spectral"
        )
        ser_desc = self.settings.ser_model_id if self._ser_model is not None else "fallback-prosody"
        asr_desc = (
            f"{self._hf_whisper_id} ({self.asr_device} {self.asr_compute_type})"
            if self._hf_whisper_model is not None
            else f"faster-whisper/{self.settings.whisper_model} ({self.asr_device} {self.asr_compute_type})"
        )
        return {
            "asr": asr_desc,
            "sed": sed_desc,
            "ser": ser_desc,
        }

    def run_sed(self, audio_16k: np.ndarray) -> tuple[list[tuple[str, SoundMapping, float]], float]:
        """Run multi-label AudioSet sound event detection on a 16 kHz mono buffer."""
        t0 = time.perf_counter()
        if audio_16k.size < int(0.4 * self.settings.sample_rate):
            return [], 0.0

        if self.settings.mock_models or self._sed_model is None:
            return self._mock_sed(audio_16k), (time.perf_counter() - t0) * 1000.0

        assert self._sed_extractor is not None and self._sed_model is not None

        inputs = self._sed_extractor(
            audio_16k,
            sampling_rate=self.settings.sample_rate,
            return_tensors="pt",
        )
        first_param = next(self._sed_model.parameters())
        model_device = first_param.device
        model_dtype = first_param.dtype

        try:
            with torch.inference_mode():
                moved = {
                    k: v.to(model_device, dtype=model_dtype)
                    if v.is_floating_point()
                    else v.to(model_device)
                    for k, v in inputs.items()
                }
                logits = self._sed_model(**moved).logits[0]
        except Exception:
            try:
                # Graceful GPU -> CPU FP32 fallback
                self._sed_model.to("cpu", dtype=torch.float32)
                self.device = "cpu"
                with torch.inference_mode():
                    moved = {k: v.to("cpu") for k, v in inputs.items()}
                    logits = self._sed_model(**moved).logits[0]
            except Exception as exc:
                self.warnings.append(f"SED inference error ({str(exc)[:100]}); using spectral fallback.")
                return self._mock_sed(audio_16k), (time.perf_counter() - t0) * 1000.0

        probs = torch.sigmoid(logits.float()).detach().cpu().numpy()

        # Take top-25 candidates and apply tier-specific thresholds
        top_indices = np.argsort(probs)[::-1][:25]
        detections: list[tuple[str, SoundMapping, float]] = []
        thresholds = {
            "hazard": self.settings.hazard_threshold,
            "attention": self.settings.attention_threshold,
            "ambient": self.settings.ambient_threshold,
        }

        for idx in top_indices:
            raw_label = self._sed_id2label.get(int(idx), "")
            mapping = map_audioset_label(raw_label)
            if mapping is None:
                continue
            conf = float(probs[idx])
            if conf >= thresholds[mapping.tier]:
                detections.append((raw_label, mapping, conf))

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return detections, elapsed_ms

    def run_asr(self, audio_16k: np.ndarray) -> tuple[str, float]:
        """Transcribe speech segment with PyTorch CUDA FP16 Whisper or faster-whisper."""
        t0 = time.perf_counter()
        if audio_16k.size < int(0.35 * self.settings.sample_rate):
            return "", 0.0

        rms_db = compute_rms_db(audio_16k)
        if rms_db < -54.0:
            return "", 0.0

        if self.settings.mock_models:
            text = "Testing context aware closed captions." if is_speech_frame(audio_16k) else ""
            return text, (time.perf_counter() - t0) * 1000.0

        raw_text = ""
        if self._hf_whisper_model is not None and self._hf_whisper_processor is not None:
            try:
                model_param = next(self._hf_whisper_model.parameters())
                feats = self._hf_whisper_processor(
                    audio_16k,
                    sampling_rate=self.settings.sample_rate,
                    return_tensors="pt",
                ).input_features.to(model_param.device, dtype=model_param.dtype)

                gen_kwargs: dict[str, object] = {
                    "max_new_tokens": 96,
                    "num_beams": 1,
                    "do_sample": False,
                    "no_repeat_ngram_size": 3,
                }
                if not self._hf_whisper_id.endswith(".en"):
                    gen_kwargs["language"] = "en"
                    gen_kwargs["task"] = "transcribe"

                with torch.inference_mode():
                    predicted_ids = self._hf_whisper_model.generate(feats, **gen_kwargs)
                raw_text = self._hf_whisper_processor.batch_decode(
                    predicted_ids,
                    skip_special_tokens=True,
                )[0]
            except Exception as exc:
                self.warnings.append(f"Whisper CUDA generate fallback ({str(exc)[:100]}).")
                raw_text = ""
        elif self._whisper is not None:
            try:
                segments, _ = self._whisper.transcribe(
                    audio_16k,
                    beam_size=1,
                    best_of=1,
                    language="en",
                    vad_filter=False,
                    condition_on_previous_text=False,
                )
                raw_text = " ".join(seg.text.strip() for seg in segments if seg.text.strip())
            except Exception as exc:
                self.warnings.append(f"Whisper error ({str(exc)[:100]}).")
                raw_text = ""

        cleaned = _clean_asr_text(raw_text, rms_db)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return cleaned, elapsed_ms

    def run_ser(
        self,
        audio_16k: np.ndarray,
        sound_detections: list[tuple[str, SoundMapping, float]],
    ) -> tuple[EmotionLabel, float, float]:
        """Run Wav2Vec2 SER fused with acoustic prosody & SED whispering cues."""
        t0 = time.perf_counter()
        if audio_16k.size < int(0.4 * self.settings.sample_rate):
            return "neutral", 0.0, 0.0

        prosody = analyze_prosody(audio_16k, self.settings.sample_rate)
        whisper_from_sed = any(m.canonical_key == "whisper" for _, m, _ in sound_detections)

        if self.settings.mock_models or self._ser_model is None:
            if prosody.is_whisper or whisper_from_sed:
                return "whispered", 0.85, (time.perf_counter() - t0) * 1000.0
            if prosody.is_loud_urgent:
                return "urgent", 0.88, (time.perf_counter() - t0) * 1000.0
            return "neutral", 0.78, (time.perf_counter() - t0) * 1000.0

        assert self._ser_extractor is not None and self._ser_model is not None

        # Trim to most recent 4 seconds for SER speed
        max_samples = 4 * self.settings.sample_rate
        clip = audio_16k[-max_samples:] if audio_16k.size > max_samples else audio_16k

        inputs = self._ser_extractor(
            clip,
            sampling_rate=self.settings.sample_rate,
            return_tensors="pt",
            padding=True,
        )
        first_ser_param = next(self._ser_model.parameters())
        model_device = first_ser_param.device
        model_dtype = first_ser_param.dtype

        try:
            with torch.inference_mode():
                moved = {
                    k: v.to(model_device, dtype=model_dtype)
                    if v.is_floating_point()
                    else v.to(model_device)
                    for k, v in inputs.items()
                }
                logits = self._ser_model(**moved).logits[0]
        except Exception:
            try:
                self._ser_model.to("cpu", dtype=torch.float32)
                with torch.inference_mode():
                    moved = {k: v.to("cpu") for k, v in inputs.items()}
                    logits = self._ser_model(**moved).logits[0]
            except Exception as exc:
                self.warnings.append(f"SER inference fallback ({str(exc)[:100]}).")
                if whisper_from_sed or prosody.is_whisper:
                    return "whispered", 0.80, (time.perf_counter() - t0) * 1000.0
                if prosody.is_loud_urgent:
                    return "urgent", 0.80, (time.perf_counter() - t0) * 1000.0
                return "neutral", 0.70, (time.perf_counter() - t0) * 1000.0

        probs = torch.softmax(logits.float(), dim=-1).detach().cpu().numpy()
        best_idx = int(np.argmax(probs))
        best_prob = float(probs[best_idx])
        raw_emotion = self._ser_id2label.get(best_idx, "neu").lower()
        emotion: EmotionLabel = SER_LABEL_MAP.get(raw_emotion, "neutral")

        # Acoustic fusion for whispered & urgent tone
        if whisper_from_sed or prosody.is_whisper:
            emotion = "whispered"
            best_prob = max(best_prob, 0.75)
        elif prosody.is_loud_urgent and emotion in ("angry", "neutral", "happy"):
            emotion = "urgent"
            best_prob = max(best_prob, 0.80)
        elif best_prob < 0.45:
            emotion = "neutral"

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return emotion, round(best_prob, 3), elapsed_ms

    def process_window(
        self,
        sed_audio_16k: np.ndarray,
        speech_audio_16k: np.ndarray | None = None,
        run_asr: bool = True,
        run_sed: bool = True,
    ) -> PipelineResult:
        """Process audio buffers and return transcript, emotion, sound events, and latency."""
        t_start = time.perf_counter()
        result = PipelineResult(
            loudness_db=round(compute_rms_db(sed_audio_16k), 1),
        )

        if run_sed and sed_audio_16k.size > 0:
            detections, sed_ms = self.run_sed(sed_audio_16k)
            result.sound_detections = detections
            result.sed_ms = round(sed_ms, 1)
            result.overlap_detected = any(m.is_overlap_cue for _, m, _ in detections)

        if run_asr and speech_audio_16k is not None and speech_audio_16k.size > 0:
            text, asr_ms = self.run_asr(speech_audio_16k)
            result.text = text
            result.asr_ms = round(asr_ms, 1)
            if text:
                emotion, emo_conf, ser_ms = self.run_ser(speech_audio_16k, result.sound_detections)
                result.emotion = emotion
                result.emotion_confidence = emo_conf
                result.ser_ms = round(ser_ms, 1)

        total_ms = (time.perf_counter() - t_start) * 1000.0
        result.total_ms = round(total_ms, 1)
        audio_dur_s = max(
            0.25,
            (speech_audio_16k.size if (run_asr and speech_audio_16k is not None) else sed_audio_16k.size)
            / float(self.settings.sample_rate),
        )
        result.rtf = round((total_ms / 1000.0) / audio_dur_s, 3)
        return result

    def _mock_sed(self, audio_16k: np.ndarray) -> list[tuple[str, SoundMapping, float]]:
        """Deterministic spectral detector for fast MOCK_MODELS=1 tests."""
        rms_db = compute_rms_db(audio_16k)
        if rms_db < -48.0:
            return []
        fft = np.abs(np.fft.rfft(audio_16k * np.hanning(audio_16k.size).astype(np.float32)))
        freqs = np.fft.rfftfreq(audio_16k.size, d=1.0 / self.settings.sample_rate)
        peak_freq = float(freqs[int(np.argmax(fft))])

        detections: list[tuple[str, SoundMapping, float]] = []
        if peak_freq >= 2200.0:
            m = map_audioset_label("Fire alarm")
            if m:
                detections.append(("Fire alarm", m, 0.91))
        elif 800.0 <= peak_freq < 2200.0:
            m = map_audioset_label("Siren")
            if m:
                detections.append(("Siren", m, 0.87))
        elif 450.0 <= peak_freq < 800.0:
            m = map_audioset_label("Doorbell")
            if m:
                detections.append(("Doorbell", m, 0.84))
        elif 180.0 <= peak_freq < 450.0 and not is_speech_frame(audio_16k):
            m = map_audioset_label("Music")
            if m:
                detections.append(("Music", m, 0.79))
        return detections

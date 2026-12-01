from typing import Literal
from pydantic import BaseModel


class ServerStatusEvent(BaseModel):
    type: Literal["status"] = "status"
    state: Literal["loading", "ready", "error"]
    models: dict[str, str]
    device: str
    message: str | None = None


EmotionLabel = Literal["neutral", "happy", "angry", "sad", "urgent", "whispered"]
TierName = Literal["hazard", "attention", "ambient"]


class CaptionEvent(BaseModel):
    type: Literal["caption"] = "caption"
    id: str
    text: str
    is_final: bool
    timestamp_ms: int
    speaker_id: str
    speaker_label: str
    emotion: EmotionLabel
    emotion_confidence: float
    overlap_detected: bool = False
    loudness_db: float = -40.0


class SoundEventPayload(BaseModel):
    id: str
    label: str
    display_name: str
    tier: TierName
    icon: str
    confidence: float
    duration_s: float
    active: bool
    last_seen_ms: int


class SoundUpdateEvent(BaseModel):
    type: Literal["sound_events"] = "sound_events"
    hazards: list[SoundEventPayload]
    attentions: list[SoundEventPayload]
    ambients: list[SoundEventPayload]
    audio_level_db: float


class TelemetryEvent(BaseModel):
    type: Literal["telemetry"] = "telemetry"
    asr_ms: float
    sed_ms: float
    ser_ms: float
    total_ms: float
    rtf: float
    audio_duration_s: float
    queue_dropped: int = 0

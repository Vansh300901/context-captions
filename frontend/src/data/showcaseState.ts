import type {
  CaptionEntry,
  ServerStatus,
  SoundEventItem,
  SoundTimelineRecord,
  TelemetryData,
} from "../types";

export interface ShowcaseDashboardState {
  hazards: SoundEventItem[];
  attentions: SoundEventItem[];
  ambients: SoundEventItem[];
  telemetry: TelemetryData;
  serverStatus: ServerStatus;
  captions: CaptionEntry[];
  soundTimeline: SoundTimelineRecord[];
  audioLevel: number;
}

const BASE_TIME_MS = 1_765_168_200_000;

export const SHOWCASE_STATE: ShowcaseDashboardState = {
  hazards: [
    {
      id: "fire_alarm",
      label: "Fire alarm",
      display_name: "Fire Alarm",
      tier: "hazard",
      icon: "flame",
      confidence: 0.88,
      duration_s: 1.2,
      active: true,
      last_seen_ms: BASE_TIME_MS,
    },
  ],
  attentions: [
    {
      id: "doorbell",
      label: "Doorbell",
      display_name: "Doorbell",
      tier: "attention",
      icon: "bell",
      confidence: 0.84,
      duration_s: 0.8,
      active: true,
      last_seen_ms: BASE_TIME_MS,
    },
  ],
  ambients: [
    {
      id: "dog_bark",
      label: "Dog",
      display_name: "Dog Barking",
      tier: "ambient",
      icon: "wind",
      confidence: 0.76,
      duration_s: 2.0,
      active: true,
      last_seen_ms: BASE_TIME_MS,
    },
    {
      id: "music",
      label: "Music",
      display_name: "Music",
      tier: "ambient",
      icon: "music",
      confidence: 0.71,
      duration_s: 4.5,
      active: true,
      last_seen_ms: BASE_TIME_MS,
    },
  ],
  telemetry: {
    asr_ms: 9.4,
    sed_ms: 79.0,
    ser_ms: 12.1,
    total_ms: 89.5,
    rtf: 0.143,
    audio_duration_s: 3.0,
    queue_dropped: 0,
  },
  serverStatus: {
    state: "ready",
    device: "T4 CUDA",
    models: {
      asr: "faster-whisper/small.en",
      sed: "AST AudioSet 527 + LoRA",
      ser: "wav2vec2-base-superb-er",
    },
  },
  captions: [
    {
      id: "showcase-1",
      text: "Please head toward the north exit right away. The hallway alarm just started ringing on the second floor.",
      is_final: true,
      timestamp_ms: BASE_TIME_MS,
      speaker_id: "spk_1",
      speaker_label: "Speaker 1",
      emotion: "urgent",
      emotion_confidence: 0.91,
      overlap_detected: false,
      loudness_db: -12.4,
    },
    {
      id: "showcase-2",
      text: "Got it, everyone in lab room 204 is moving out now. Check if anyone is still near the stairwell.",
      is_final: true,
      timestamp_ms: BASE_TIME_MS + 4_200,
      speaker_id: "spk_2",
      speaker_label: "Speaker 2",
      emotion: "neutral",
      emotion_confidence: 0.85,
      overlap_detected: true,
      loudness_db: -18.2,
    },
    {
      id: "showcase-3",
      text: "I heard the front door chime too, let us wait outside...",
      is_final: true,
      timestamp_ms: BASE_TIME_MS + 8_500,
      speaker_id: "spk_3",
      speaker_label: "Speaker 3",
      emotion: "whispered",
      emotion_confidence: 0.82,
      overlap_detected: false,
      loudness_db: -34.6,
    },
  ],
  soundTimeline: [
    {
      timestamp_ms: BASE_TIME_MS,
      tier: "hazard",
      display_name: "Fire Alarm",
      confidence: 0.88,
    },
    {
      timestamp_ms: BASE_TIME_MS + 1_200,
      tier: "attention",
      display_name: "Doorbell",
      confidence: 0.84,
    },
  ],
  audioLevel: 0.68,
};

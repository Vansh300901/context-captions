export type EmotionLabel =
  | "neutral"
  | "happy"
  | "angry"
  | "sad"
  | "urgent"
  | "whispered";

export type TierName = "hazard" | "attention" | "ambient";

export interface SoundEventItem {
  id: string;
  label: string;
  display_name: string;
  tier: TierName;
  icon: string;
  confidence: number;
  duration_s: number;
  active: boolean;
  last_seen_ms: number;
}

export interface CaptionEntry {
  id: string;
  text: string;
  is_final: boolean;
  timestamp_ms: number;
  speaker_id: string;
  speaker_label: string;
  emotion: EmotionLabel;
  emotion_confidence: number;
  overlap_detected: boolean;
  loudness_db: number;
}

export interface SoundTimelineRecord {
  timestamp_ms: number;
  tier: TierName;
  display_name: string;
  confidence: number;
}

export interface TelemetryData {
  asr_ms: number;
  sed_ms: number;
  ser_ms: number;
  total_ms: number;
  rtf: number;
  audio_duration_s: number;
  queue_dropped: number;
}

export interface ServerStatus {
  state: "loading" | "ready" | "error";
  models: Record<string, string>;
  device: string;
  message?: string | null;
}

export interface DemoScene {
  filename: string;
  title: string;
  description: string;
  expected_tier: TierName;
  url: string;
}

export type ThemeMode = "dark" | "high-contrast" | "light";
export type FontChoice = "atkinson" | "sans" | "dyslexic";
export type CaptionLayoutMode = "cinema" | "split" | "log";

export interface AccessibilitySettings {
  theme: ThemeMode;
  font: FontChoice;
  layoutMode: CaptionLayoutMode;
  fontSizePx: number;
  lineHeight: number;
  readingWidthCh: number;
  calmMode: boolean;
  emotionStyling: boolean;
  hazardFlash: boolean;
  showTelemetry: boolean;
}

export const DEFAULT_SETTINGS: AccessibilitySettings = {
  theme: "dark",
  font: "atkinson",
  layoutMode: "cinema",
  fontSizePx: 26,
  lineHeight: 1.55,
  readingWidthCh: 60,
  calmMode: false,
  emotionStyling: true,
  hazardFlash: false,
  showTelemetry: false,
};

export interface PopoutSyncPayload {
  captions: CaptionEntry[];
  hazards: SoundEventItem[];
  attentions: SoundEventItem[];
  ambients: SoundEventItem[];
  speakerNames: Record<string, string>;
  settings: AccessibilitySettings;
}

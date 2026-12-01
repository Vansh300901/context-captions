import { AlertTriangle, Bell, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import type { ServerStatus, SoundEventItem } from "../types";

interface HazardBannerProps {
  hazards: SoundEventItem[];
  attentions: SoundEventItem[];
  serverStatus: ServerStatus;
  wsState: "connecting" | "open" | "closed";
  isCapturing: boolean;
}

export function HazardBanner({
  hazards,
  attentions,
  serverStatus,
  wsState,
  isCapturing,
}: HazardBannerProps) {
  const topHazard = hazards[0];
  const topAttention = attentions[0];

  if (topHazard) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="hazard-pulse flex min-h-14 items-center justify-between gap-4 border-b-2 px-4 py-2.5"
        style={{
          backgroundColor: "var(--hazard-bg)",
          borderColor: "var(--hazard-border)",
          color: "var(--hazard-text)",
        }}
      >
        <div className="flex items-center gap-3">
          <ShieldAlert className="h-6 w-6 shrink-0" aria-hidden="true" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider">
                Safety Hazard Detected
              </span>
              <span className="text-base font-bold">{topHazard.display_name}</span>
            </div>
            <p className="text-xs opacity-90">
              Ongoing {topHazard.duration_s.toFixed(1)}s ·{" "}
              {Math.round(topHazard.confidence * 100)}% confidence
            </p>
          </div>
        </div>
        {hazards.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {hazards.slice(1, 3).map((item) => (
              <span
                key={item.id}
                className="rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                style={{ borderColor: "var(--hazard-border)" }}
              >
                {item.display_name}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (topAttention) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-14 items-center justify-between gap-4 border-b-2 px-4 py-2.5"
        style={{
          backgroundColor: "var(--attention-bg)",
          borderColor: "var(--attention-border)",
          color: "var(--attention-text)",
        }}
      >
        <div className="flex items-center gap-3">
          <Bell className="h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <span className="mr-2 text-xs font-extrabold uppercase tracking-wider">
              Attention Cue
            </span>
            <span className="text-base font-bold">{topAttention.display_name}</span>
            <span className="ml-2 text-xs opacity-90">
              ({topAttention.duration_s.toFixed(1)}s ·{" "}
              {Math.round(topAttention.confidence * 100)}%)
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Calm idle state with fixed height to eliminate layout shift
  const ready = wsState === "open" && serverStatus.state === "ready";
  return (
    <div
      className="flex min-h-14 items-center justify-between gap-3 border-b px-4 py-2 text-xs"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-muted)",
      }}
    >
      <div className="flex items-center gap-2">
        {serverStatus.state === "error" ? (
          <>
            <AlertTriangle className="h-4 w-4 text-red-400" aria-hidden="true" />
            <span className="text-red-400">
              Backend model error: {serverStatus.message || "Check server logs"}
            </span>
          </>
        ) : ready ? (
          <>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>
              Hazard Radar active ({serverStatus.device.toUpperCase()}) ·{" "}
              {isCapturing ? "Listening to audio stream" : "Ready to start"}
            </span>
          </>
        ) : (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>
              {wsState !== "open"
                ? "Connecting to caption server..."
                : "Warming up Whisper, AST Sound Event & Emotion models..."}
            </span>
          </>
        )}
      </div>
      <span className="hidden sm:inline">Tier-1 Hazards & Attention cues appear here</span>
    </div>
  );
}

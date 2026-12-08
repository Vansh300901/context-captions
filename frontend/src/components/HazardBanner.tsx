import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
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

  if (topHazard || topAttention) {
    return (
      <div className="flex flex-col">
        {topHazard && (
          <div
            role="alert"
            aria-live="assertive"
            className="flex min-h-[50px] items-center justify-between gap-4 border-y-[1.5px] px-5 py-2.5 transition-[background-color,color] duration-150 ease-out"
            style={{
              backgroundColor: "var(--hazard-bg)",
              borderColor: "var(--hazard-border)",
              color: "var(--hazard-text)",
            }}
          >
            <div className="flex items-center gap-3.5">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <polygon points="12,3 22,21 2,21" fill="currentColor" />
              </svg>
              <span className="text-[15px] font-bold tracking-tight">
                Tier 1 Safety Hazard: {topHazard.display_name}
              </span>
            </div>
            <div className="tabular-nums flex items-center gap-3 text-[14px] font-semibold">
              {hazards.length > 1 && (
                <span className="opacity-90">
                  +{hazards.slice(1, 3).map((item) => item.display_name).join(", ")}
                </span>
              )}
              <span>
                {topHazard.duration_s.toFixed(1)}s · {Math.round(topHazard.confidence * 100)}%
              </span>
            </div>
          </div>
        )}

        {topAttention && (
          <div
            role="status"
            aria-live="polite"
            className="flex min-h-[46px] items-center justify-between gap-4 border-b-[1.5px] px-5 py-2 transition-[background-color,color] duration-150 ease-out"
            style={{
              backgroundColor: "var(--attention-bg)",
              borderColor: "var(--attention-border)",
              color: "var(--attention-text)",
            }}
          >
            <div className="flex items-center gap-3.5">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="mx-0.5 shrink-0"
              >
                <circle cx="12" cy="12" r="9" fill="currentColor" />
              </svg>
              <span className="text-[14.5px] font-bold tracking-tight">
                Tier 1.5 Attention Cue: {topAttention.display_name}
              </span>
            </div>
            <span className="tabular-nums text-[14px] font-medium opacity-95">
              {topAttention.duration_s.toFixed(1)}s · {Math.round(topAttention.confidence * 100)}%
            </span>
          </div>
        )}
      </div>
    );
  }

  const ready = wsState === "open" && serverStatus.state === "ready";
  return (
    <div
      className="flex min-h-10 items-center justify-between gap-3 border-b px-5 py-1.5 text-[13px]"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-muted)",
      }}
    >
      <div className="flex items-center gap-2">
        {serverStatus.state === "error" ? (
          <>
            <AlertTriangle className="h-4 w-4 text-red-400" aria-hidden="true" />
            <span className="text-red-400">
              Backend error: {serverStatus.message || "Check server logs"}
            </span>
          </>
        ) : ready ? (
          <>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>
              {isCapturing ? "Listening" : "Ready"} · {serverStatus.device.toUpperCase()}
            </span>
          </>
        ) : (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>
              {wsState !== "open"
                ? "Connecting to caption stream..."
                : "Warming up speech and sound models..."}
            </span>
          </>
        )}
      </div>
      <span className="hidden sm:inline">Hazard radar monitoring</span>
    </div>
  );
}

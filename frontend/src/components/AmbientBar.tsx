import type { SoundEventItem } from "../types";

interface AmbientBarProps {
  ambients: SoundEventItem[];
  calmMode: boolean;
  audioLevel: number;
  isCapturing: boolean;
}

export function AmbientBar({ ambients, calmMode, audioLevel, isCapturing }: AmbientBarProps) {
  return (
    <footer
      aria-label="Ambient sound context"
      className="flex min-h-[54px] flex-wrap items-center justify-between gap-4 border-t px-5 py-2.5 text-[13.5px]"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-secondary)",
      }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold" style={{ color: "var(--text-muted)" }}>
          Tier 3 Ambient:
        </span>
        {calmMode ? (
          <span style={{ color: "var(--text-muted)" }}>Calm mode active</span>
        ) : ambients.length === 0 ? (
          <span style={{ color: "var(--text-muted)" }}>Quiet</span>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            {ambients.map((item) => (
              <span
                key={item.id}
                className="tabular-nums inline-flex items-center rounded-full border px-4 py-1 text-[13px] font-medium"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {item.display_name} · {item.duration_s.toFixed(1)}s
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Input level bar */}
      <div className="flex items-center gap-3">
        <span className="text-[13.5px]" style={{ color: "var(--text-muted)" }}>
          Mic level:
        </span>
        <div
          className="h-4 w-48 overflow-hidden rounded-full border p-0.5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
          aria-label="Audio input level"
        >
          <div
            className="h-full rounded-full transition-[width] duration-75 ease-out"
            style={{
              width: `${isCapturing ? Math.max(8, Math.min(100, Math.round(audioLevel * 100))) : 0}%`,
              backgroundColor: "var(--accent)",
            }}
          />
        </div>
      </div>
    </footer>
  );
}

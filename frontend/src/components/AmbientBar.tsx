import { Music, Smile, Users, Volume2, Wind } from "lucide-react";
import type { SoundEventItem } from "../types";

interface AmbientBarProps {
  ambients: SoundEventItem[];
  calmMode: boolean;
  audioLevel: number;
  isCapturing: boolean;
}

function AmbientIcon({ icon }: { icon: string }) {
  if (icon === "music") return <Music className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  if (icon === "laugh" || icon === "clap" || icon === "cheer") {
    return <Smile className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  if (icon === "users") return <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  return <Wind className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
}

export function AmbientBar({ ambients, calmMode, audioLevel, isCapturing }: AmbientBarProps) {
  return (
    <footer
      aria-label="Ambient sound context"
      className="flex min-h-10 flex-wrap items-center justify-between gap-3 border-t px-5 py-2 text-[13px]"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-secondary)",
      }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
          Environment
        </span>
        {calmMode ? (
          <span style={{ color: "var(--text-muted)" }}>Calm mode active</span>
        ) : ambients.length === 0 ? (
          <span style={{ color: "var(--text-muted)" }}>Quiet</span>
        ) : (
          <div className="flex flex-wrap items-center gap-4">
            {ambients.map((item) => (
              <span
                key={item.id}
                className="tabular-nums inline-flex items-center gap-1.5 font-medium"
                style={{ color: "var(--text-primary)" }}
              >
                <AmbientIcon icon={item.icon} />
                <span>{item.display_name}</span>
                <span style={{ color: "var(--text-muted)" }}>
                  {item.duration_s.toFixed(0)}s
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Input level bar */}
      <div className="flex items-center gap-2">
        <Volume2 className="h-4 w-4" style={{ color: "var(--text-muted)" }} aria-hidden="true" />
        <div
          className="h-1.5 w-24 overflow-hidden rounded-full"
          style={{ backgroundColor: "var(--bg-elevated)" }}
          aria-label="Audio input level"
        >
          <div
            className="h-full transition-[width] duration-75 ease-out"
            style={{
              width: `${isCapturing ? Math.max(6, Math.round(audioLevel * 100)) : 0}%`,
              backgroundColor: "var(--accent)",
            }}
          />
        </div>
      </div>
    </footer>
  );
}

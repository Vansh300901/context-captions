import { Music, Smile, Users, Volume2, Wind } from "lucide-react";
import type { SoundEventItem } from "../types";

interface AmbientBarProps {
  ambients: SoundEventItem[];
  calmMode: boolean;
  audioLevel: number;
  isCapturing: boolean;
}

function AmbientIcon({ icon }: { icon: string }) {
  if (icon === "music") return <Music className="h-3.5 w-3.5" aria-hidden="true" />;
  if (icon === "laugh" || icon === "clap" || icon === "cheer") {
    return <Smile className="h-3.5 w-3.5" aria-hidden="true" />;
  }
  if (icon === "users") return <Users className="h-3.5 w-3.5" aria-hidden="true" />;
  return <Wind className="h-3.5 w-3.5" aria-hidden="true" />;
}

export function AmbientBar({ ambients, calmMode, audioLevel, isCapturing }: AmbientBarProps) {
  return (
    <footer
      aria-label="Ambient sound context"
      className="flex min-h-12 flex-wrap items-center justify-between gap-3 border-t px-4 py-2"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
          Ambient
        </span>
        {calmMode ? (
          <span className="text-xs italic" style={{ color: "var(--text-muted)" }}>
            Calm Mode active — non-critical ambient tags hidden
          </span>
        ) : ambients.length === 0 ? (
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            Quiet / speech only
          </span>
        ) : (
          ambients.map((item) => (
            <span
              key={item.id}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
              style={{
                backgroundColor: "var(--ambient-bg)",
                color: "var(--ambient-text)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <AmbientIcon icon={item.icon} />
              <span>{item.display_name}</span>
              <span className="opacity-70">· {item.duration_s.toFixed(0)}s</span>
            </span>
          ))
        )}
      </div>

      {/* Live audio input meter */}
      <div className="flex items-center gap-2">
        <Volume2 className="h-4 w-4" style={{ color: "var(--text-muted)" }} aria-hidden="true" />
        <div
          className="h-2 w-24 overflow-hidden rounded-full"
          style={{ backgroundColor: "var(--bg-elevated)" }}
          aria-label="Audio input level"
        >
          <div
            className="h-full transition-all duration-75"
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

import { useState } from "react";
import {
  Activity,
  Download,
  ExternalLink,
  Film,
  Mic,
  MicOff,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import type { AccessibilitySettings } from "../types";

interface HeaderBarProps {
  inputMode: "mic" | "media";
  onModeChange: (mode: "mic" | "media") => void;
  isCapturing: boolean;
  onToggleCapture: () => void;
  onReset: () => void;
  onPopout: () => void;
  onExport: (fmt: "srt" | "vtt" | "txt" | "json") => void;
  onOpenSettings: () => void;
  settings: AccessibilitySettings;
  onUpdateSettings: (patch: Partial<AccessibilitySettings>) => void;
}

export function HeaderBar({
  inputMode,
  onModeChange,
  isCapturing,
  onToggleCapture,
  onReset,
  onPopout,
  onExport,
  onOpenSettings,
  settings,
  onUpdateSettings,
}: HeaderBarProps) {
  const [exportOpen, setExportOpen] = useState(false);

  return (
    <header
      className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Brand */}
      <div className="flex items-center gap-3">
        <div
          className="flex h-9 w-9 items-center justify-center rounded-lg font-bold"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-contrast)",
          }}
          aria-hidden="true"
        >
          CC
        </div>
        <div>
          <h1 className="text-base font-bold leading-tight tracking-tight">ContextCaptions</h1>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Context-Aware Smart Captioning
          </p>
        </div>
      </div>

      {/* Mode Switch & Capture Control */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Audio input source"
          className="inline-flex rounded-lg border p-0.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => onModeChange("mic")}
            className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition"
            style={{
              backgroundColor: inputMode === "mic" ? "var(--accent)" : "transparent",
              color: inputMode === "mic" ? "var(--accent-contrast)" : "var(--text-secondary)",
            }}
            aria-pressed={inputMode === "mic"}
          >
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            Live Mic
          </button>
          <button
            type="button"
            onClick={() => onModeChange("media")}
            className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition"
            style={{
              backgroundColor: inputMode === "media" ? "var(--accent)" : "transparent",
              color: inputMode === "media" ? "var(--accent-contrast)" : "var(--text-secondary)",
            }}
            aria-pressed={inputMode === "media"}
          >
            <Film className="h-3.5 w-3.5" aria-hidden="true" />
            File Demo
          </button>
        </div>

        {inputMode === "mic" && (
          <button
            type="button"
            onClick={onToggleCapture}
            className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition"
            style={{
              backgroundColor: isCapturing ? "#dc2626" : "var(--accent)",
              color: isCapturing ? "#ffffff" : "var(--accent-contrast)",
            }}
          >
            {isCapturing ? (
              <>
                <MicOff className="h-4 w-4" aria-hidden="true" />
                Stop Mic
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" aria-hidden="true" />
                Start Live Captions
              </>
            )}
          </button>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onUpdateSettings({ calmMode: !settings.calmMode })}
          aria-pressed={settings.calmMode}
          className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
          style={{
            backgroundColor: settings.calmMode ? "var(--accent)" : "var(--bg-elevated)",
            color: settings.calmMode ? "var(--accent-contrast)" : "var(--text-primary)",
            borderColor: "var(--border-subtle)",
          }}
          title="Hide non-critical ambient sounds and soften styling to reduce visual load"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Calm Mode
        </button>

        <button
          type="button"
          onClick={onPopout}
          className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
          title="Open compact floating caption overlay"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Pop-Out
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setExportOpen((v) => !v)}
            aria-expanded={exportOpen}
            className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export
          </button>
          {exportOpen && (
            <div
              className="absolute right-0 z-30 mt-1 w-40 rounded-lg border p-1 shadow-xl"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {(["srt", "vtt", "txt", "json"] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => {
                    onExport(fmt);
                    setExportOpen(false);
                  }}
                  className="block w-full rounded px-3 py-1.5 text-left text-xs font-medium hover:opacity-80"
                  style={{ color: "var(--text-primary)" }}
                >
                  Download .{fmt.toUpperCase()}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onUpdateSettings({ showTelemetry: !settings.showTelemetry })}
          aria-pressed={settings.showTelemetry}
          className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
          style={{
            backgroundColor: settings.showTelemetry ? "var(--accent)" : "var(--bg-elevated)",
            color: settings.showTelemetry ? "var(--accent-contrast)" : "var(--text-primary)",
            borderColor: "var(--border-subtle)",
          }}
          title="Toggle live latency & RTF telemetry bar"
        >
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          Stats
        </button>

        <button
          type="button"
          onClick={onReset}
          className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
          title="Clear captions and reset audio buffers"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Clear
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Accessibility
        </button>
      </div>
    </header>
  );
}

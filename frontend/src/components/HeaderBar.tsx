import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Download,
  ExternalLink,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type { AccessibilitySettings, CaptionLayoutMode } from "../types";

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
  showcaseMode: boolean;
  onToggleShowcase: () => void;
}

const LAYOUT_OPTIONS: Array<{ id: CaptionLayoutMode; label: string }> = [
  { id: "cinema", label: "Cinema" },
  { id: "split", label: "Split" },
  { id: "log", label: "Log" },
];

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
  showcaseMode,
  onToggleShowcase,
}: HeaderBarProps) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!toolsOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setToolsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [toolsOpen]);

  return (
    <header
      className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Acoustic wordmark */}
      <div className="flex items-center gap-2.5">
        <svg
          width="22"
          height="22"
          viewBox="0 0 22 22"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect x="2" y="6" width="3.5" height="10" rx="1.75" fill="var(--accent)" />
          <rect x="9.25" y="2.5" width="3.5" height="17" rx="1.75" fill="var(--text-primary)" />
          <rect x="16.5" y="7" width="3.5" height="8" rx="1.75" fill="var(--text-muted)" />
        </svg>
        <h1
          className="text-[18px] font-bold tracking-[-0.02em]"
          style={{ color: "var(--text-primary)" }}
        >
          ContextCaptions
        </h1>
      </div>

      {/* Primary input source and capture CTA */}
      <div className="flex flex-wrap items-center gap-2.5">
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
            className="rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
            style={{
              backgroundColor: inputMode === "mic" ? "var(--bg-elevated)" : "transparent",
              color: inputMode === "mic" ? "var(--text-primary)" : "var(--text-muted)",
            }}
            aria-pressed={inputMode === "mic"}
          >
            Live mic
          </button>
          <button
            type="button"
            onClick={() => onModeChange("media")}
            className="rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
            style={{
              backgroundColor: inputMode === "media" ? "var(--bg-elevated)" : "transparent",
              color: inputMode === "media" ? "var(--text-primary)" : "var(--text-muted)",
            }}
            aria-pressed={inputMode === "media"}
          >
            Media demo
          </button>
        </div>

        {(inputMode === "mic" || showcaseMode) && (
          <button
            type="button"
            onClick={onToggleCapture}
            className="rounded-lg px-5 py-1.5 text-[14px] font-semibold transition-[background-color,opacity] duration-150 ease-out"
            style={{
              backgroundColor: isCapturing ? "#dc2626" : "var(--accent)",
              color: isCapturing ? "#ffffff" : "var(--accent-contrast)",
            }}
          >
            {isCapturing ? "Stop listening" : "Start captions"}
          </button>
        )}
      </div>

      {/* Layout switch, calm toggle, consolidated tools | display */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div
          role="group"
          aria-label="Caption layout mode"
          className="inline-flex rounded-lg border p-0.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {LAYOUT_OPTIONS.map((opt) => {
            const active = settings.layoutMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ layoutMode: opt.id })}
                aria-pressed={active}
                className="rounded-md px-3 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
                style={{
                  backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={settings.calmMode}
          onClick={() => onUpdateSettings({ calmMode: !settings.calmMode })}
          className="flex items-center gap-2 rounded-lg border px-4 py-1.5 text-[13px] font-medium transition-[background-color,color,border-color] duration-150 ease-out"
          style={{
            backgroundColor: settings.calmMode ? "var(--bg-elevated)" : "var(--bg-primary)",
            borderColor: settings.calmMode ? "var(--text-muted)" : "var(--border-subtle)",
            color: settings.calmMode ? "var(--text-primary)" : "var(--text-secondary)",
          }}
          title="Hide non-critical ambient sounds to reduce visual distraction"
        >
          {settings.calmMode && (
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: "var(--accent)" }}
              aria-hidden="true"
            />
          )}
          Calm mode
        </button>

        <div className="relative" ref={menuRef}>
          <div
            className="inline-flex items-center rounded-lg border"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setToolsOpen((v) => !v)}
              aria-expanded={toolsOpen}
              className="rounded-l-lg px-3.5 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
              style={{
                backgroundColor: toolsOpen ? "var(--bg-elevated)" : "transparent",
                color: toolsOpen ? "var(--text-primary)" : "var(--text-secondary)",
              }}
            >
              Tools
            </button>
            <span
              className="h-4 w-px"
              style={{ backgroundColor: "var(--border-subtle)" }}
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={onOpenSettings}
              className="rounded-r-lg px-3.5 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
              style={{
                backgroundColor: "transparent",
                color: "var(--text-secondary)",
              }}
            >
              Display
            </button>
          </div>

          {toolsOpen && (
            <div
              className="absolute right-0 z-30 mt-1.5 w-56 rounded-lg border py-1 shadow-xl"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  onToggleShowcase();
                  setToolsOpen(false);
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] transition-[background-color] duration-150 ease-out hover:opacity-80"
                style={{ color: "var(--text-primary)" }}
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Showcase preview
                </span>
                <span
                  className="text-[12px] font-semibold"
                  style={{ color: showcaseMode ? "var(--accent)" : "var(--text-muted)" }}
                >
                  {showcaseMode ? "On" : "Off"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onPopout();
                  setToolsOpen(false);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] transition-[background-color] duration-150 ease-out hover:opacity-80"
                style={{ color: "var(--text-primary)" }}
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Pop-out window
              </button>

              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({ showTelemetry: !settings.showTelemetry });
                  setToolsOpen(false);
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] transition-[background-color] duration-150 ease-out hover:opacity-80"
                style={{ color: "var(--text-primary)" }}
              >
                <span className="flex items-center gap-2">
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  Latency telemetry
                </span>
                <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                  {settings.showTelemetry ? "On" : "Off"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onReset();
                  setToolsOpen(false);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] transition-[background-color] duration-150 ease-out hover:opacity-80"
                style={{ color: "var(--text-primary)" }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Clear transcript
              </button>

              <div
                className="my-1 border-t pt-1"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <p
                  className="px-3 py-1 text-[12px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Export transcript
                </p>
                {(["srt", "vtt", "txt", "json"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      onExport(fmt);
                      setToolsOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] hover:opacity-80"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download .{fmt}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

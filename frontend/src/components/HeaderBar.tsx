import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ChevronDown,
  Download,
  ExternalLink,
  Film,
  Mic,
  MicOff,
  RotateCcw,
  SlidersHorizontal,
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
      className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-2.5"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Acoustic wordmark */}
      <div className="flex items-center gap-2.5">
        <svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect x="2" y="6" width="3" height="8" rx="1.5" fill="var(--accent)" />
          <rect x="8.5" y="3" width="3" height="14" rx="1.5" fill="var(--text-primary)" />
          <rect x="15" y="7" width="3" height="6" rx="1.5" fill="var(--text-muted)" />
        </svg>
        <h1
          className="text-[18px] font-bold tracking-[-0.03em]"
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
          className="inline-flex rounded-md border p-0.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => onModeChange("mic")}
            className="flex items-center gap-1.5 rounded px-3 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
            style={{
              backgroundColor: inputMode === "mic" ? "var(--bg-elevated)" : "transparent",
              color: inputMode === "mic" ? "var(--text-primary)" : "var(--text-muted)",
            }}
            aria-pressed={inputMode === "mic"}
          >
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            Live mic
          </button>
          <button
            type="button"
            onClick={() => onModeChange("media")}
            className="flex items-center gap-1.5 rounded px-3 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
            style={{
              backgroundColor: inputMode === "media" ? "var(--bg-elevated)" : "transparent",
              color: inputMode === "media" ? "var(--text-primary)" : "var(--text-muted)",
            }}
            aria-pressed={inputMode === "media"}
          >
            <Film className="h-3.5 w-3.5" aria-hidden="true" />
            Media demo
          </button>
        </div>

        {inputMode === "mic" && (
          <button
            type="button"
            onClick={onToggleCapture}
            className="flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-semibold transition-[background-color,opacity] duration-150 ease-out"
            style={{
              backgroundColor: isCapturing ? "#dc2626" : "var(--accent)",
              color: isCapturing ? "#ffffff" : "var(--accent-contrast)",
            }}
          >
            {isCapturing ? (
              <>
                <MicOff className="h-4 w-4" aria-hidden="true" />
                Stop listening
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" aria-hidden="true" />
                Start captions
              </>
            )}
          </button>
        )}
      </div>

      {/* Layout switch, calm toggle, consolidated tools, and display drawer */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Caption layout mode"
          className="inline-flex rounded-md border p-0.5"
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
                className="rounded px-2.5 py-1 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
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
          className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-[13px] font-medium transition-[background-color,color,border-color] duration-150 ease-out"
          style={{
            backgroundColor: settings.calmMode ? "var(--bg-elevated)" : "transparent",
            borderColor: settings.calmMode ? "var(--text-muted)" : "var(--border-subtle)",
            color: settings.calmMode ? "var(--text-primary)" : "var(--text-secondary)",
          }}
          title="Hide non-critical ambient sounds to reduce visual distraction"
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{
              backgroundColor: settings.calmMode ? "var(--accent)" : "var(--text-muted)",
            }}
            aria-hidden="true"
          />
          Calm mode
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setToolsOpen((v) => !v)}
            aria-expanded={toolsOpen}
            className="flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
            style={{
              backgroundColor: toolsOpen ? "var(--bg-elevated)" : "transparent",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            Tools
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          {toolsOpen && (
            <div
              className="absolute right-0 z-30 mt-1.5 w-52 rounded-md border py-1 shadow-xl"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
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
                <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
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
                  className="px-3 py-1 text-[13px] font-medium"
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

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
          style={{
            backgroundColor: "transparent",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Display
        </button>
      </div>
    </header>
  );
}

import { X } from "lucide-react";
import {
  DEFAULT_SETTINGS,
  type AccessibilitySettings,
  type CaptionLayoutMode,
  type FontChoice,
  type ThemeMode,
} from "../types";

interface AccessibilityDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: AccessibilitySettings;
  onUpdate: (patch: Partial<AccessibilitySettings>) => void;
}

export function AccessibilityDrawer({
  open,
  onClose,
  settings,
  onUpdate,
}: AccessibilityDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label="Display and accessibility preferences"
    >
      <div
        className="flex h-full w-full max-w-sm flex-col gap-5 overflow-y-auto border-l p-6 shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <div
          className="flex items-center justify-between border-b pb-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <h2 className="text-base font-bold">Display and accessibility</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close display settings"
            className="rounded-md border p-1.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Contrast Theme */}
        <div>
          <label className="mb-2 block text-[13px] font-semibold" style={{ color: "var(--text-secondary)" }}>
            Contrast theme
          </label>
          <div
            role="group"
            aria-label="Contrast theme"
            className="grid grid-cols-3 rounded-md border p-0.5"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(
              [
                { id: "dark", label: "Dark" },
                { id: "high-contrast", label: "AAA" },
                { id: "light", label: "Light" },
              ] as Array<{ id: ThemeMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdate({ theme: opt.id })}
                className="rounded px-2 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
                style={{
                  backgroundColor: settings.theme === opt.id ? "var(--bg-elevated)" : "transparent",
                  color: settings.theme === opt.id ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Caption Layout */}
        <div>
          <label className="mb-2 block text-[13px] font-semibold" style={{ color: "var(--text-secondary)" }}>
            Caption layout
          </label>
          <div
            role="group"
            aria-label="Caption layout"
            className="grid grid-cols-3 rounded-md border p-0.5"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(
              [
                { id: "cinema", label: "Cinema" },
                { id: "split", label: "Split" },
                { id: "log", label: "Log" },
              ] as Array<{ id: CaptionLayoutMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdate({ layoutMode: opt.id })}
                className="rounded px-2 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
                style={{
                  backgroundColor:
                    settings.layoutMode === opt.id ? "var(--bg-elevated)" : "transparent",
                  color:
                    settings.layoutMode === opt.id ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Font family */}
        <div>
          <label className="mb-2 block text-[13px] font-semibold" style={{ color: "var(--text-secondary)" }}>
            Caption typeface
          </label>
          <div
            role="group"
            aria-label="Caption typeface"
            className="grid grid-cols-3 rounded-md border p-0.5"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(
              [
                { id: "atkinson", label: "Atkinson" },
                { id: "sans", label: "Sans" },
                { id: "dyslexic", label: "Dyslexic" },
              ] as Array<{ id: FontChoice; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdate({ font: opt.id })}
                className="rounded px-2 py-1.5 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
                style={{
                  backgroundColor: settings.font === opt.id ? "var(--bg-elevated)" : "transparent",
                  color: settings.font === opt.id ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Font size */}
        <div>
          <div className="tabular-nums mb-1 flex justify-between text-[13px] font-medium">
            <label htmlFor="font-size-range">Caption size</label>
            <span>{settings.fontSizePx}px</span>
          </div>
          <input
            id="font-size-range"
            type="range"
            min={18}
            max={40}
            step={1}
            value={settings.fontSizePx}
            onChange={(e) => onUpdate({ fontSizePx: Number(e.target.value) })}
            className="w-full"
          />
        </div>

        {/* Line height */}
        <div>
          <div className="tabular-nums mb-1 flex justify-between text-[13px] font-medium">
            <label htmlFor="line-height-range">Line spacing</label>
            <span>{settings.lineHeight.toFixed(1)}</span>
          </div>
          <input
            id="line-height-range"
            type="range"
            min={1.3}
            max={2.0}
            step={0.1}
            value={settings.lineHeight}
            onChange={(e) => onUpdate({ lineHeight: Number(e.target.value) })}
            className="w-full"
          />
        </div>

        {/* Reading width */}
        <div>
          <div className="tabular-nums mb-1 flex justify-between text-[13px] font-medium">
            <label htmlFor="width-range">Column width</label>
            <span>{settings.readingWidthCh}ch</span>
          </div>
          <input
            id="width-range"
            type="range"
            min={44}
            max={74}
            step={2}
            value={settings.readingWidthCh}
            onChange={(e) => onUpdate({ readingWidthCh: Number(e.target.value) })}
            className="w-full"
          />
        </div>

        {/* Toggles */}
        <div
          className="flex flex-col gap-3 border-t pt-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Calm mode (hide environment cues)</span>
            <input
              type="checkbox"
              checked={settings.calmMode}
              onChange={(e) => onUpdate({ calmMode: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Tone and emphasis styling</span>
            <input
              type="checkbox"
              checked={settings.emotionStyling}
              onChange={(e) => onUpdate({ emotionStyling: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Hazard screen border flash</span>
            <input
              type="checkbox"
              checked={settings.hazardFlash}
              onChange={(e) => onUpdate({ hazardFlash: e.target.checked })}
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => onUpdate(DEFAULT_SETTINGS)}
          className="mt-auto rounded-md border px-3 py-2 text-[13px] font-medium"
          style={{
            backgroundColor: "transparent",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          Reset defaults
        </button>
      </div>
    </div>
  );
}

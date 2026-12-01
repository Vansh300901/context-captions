import { X } from "lucide-react";
import {
  DEFAULT_SETTINGS,
  type AccessibilitySettings,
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
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="Accessibility preferences"
    >
      <div
        className="flex h-full w-full max-w-sm flex-col gap-5 overflow-y-auto border-l p-5 shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--border-subtle)" }}>
          <h2 className="text-base font-bold">Accessibility & Display</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close accessibility settings"
            className="rounded-lg border p-1.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Theme */}
        <div>
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider">
            Contrast Theme (WCAG AAA)
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "dark", label: "Dark" },
                { id: "high-contrast", label: "High Contrast" },
                { id: "light", label: "Light" },
              ] as Array<{ id: ThemeMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdate({ theme: opt.id })}
                className="rounded-lg border px-2.5 py-2 text-xs font-semibold"
                style={{
                  backgroundColor:
                    settings.theme === opt.id ? "var(--accent)" : "var(--bg-elevated)",
                  color:
                    settings.theme === opt.id ? "var(--accent-contrast)" : "var(--text-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Font family */}
        <div>
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider">
            Caption Typeface
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "atkinson", label: "Atkinson" },
                { id: "inter", label: "Inter" },
                { id: "dyslexic", label: "Dyslexic" },
              ] as Array<{ id: FontChoice; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdate({ font: opt.id })}
                className="rounded-lg border px-2.5 py-2 text-xs font-semibold"
                style={{
                  backgroundColor:
                    settings.font === opt.id ? "var(--accent)" : "var(--bg-elevated)",
                  color:
                    settings.font === opt.id ? "var(--accent-contrast)" : "var(--text-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Font size */}
        <div>
          <div className="mb-1 flex justify-between text-xs font-semibold">
            <label htmlFor="font-size-range">Caption Size</label>
            <span>{settings.fontSizePx}px</span>
          </div>
          <input
            id="font-size-range"
            type="range"
            min={16}
            max={36}
            step={1}
            value={settings.fontSizePx}
            onChange={(e) => onUpdate({ fontSizePx: Number(e.target.value) })}
            className="w-full"
          />
        </div>

        {/* Line height */}
        <div>
          <div className="mb-1 flex justify-between text-xs font-semibold">
            <label htmlFor="line-height-range">Line Spacing</label>
            <span>{settings.lineHeight.toFixed(1)}</span>
          </div>
          <input
            id="line-height-range"
            type="range"
            min={1.4}
            max={2.0}
            step={0.1}
            value={settings.lineHeight}
            onChange={(e) => onUpdate({ lineHeight: Number(e.target.value) })}
            className="w-full"
          />
        </div>

        {/* Reading width */}
        <div>
          <div className="mb-1 flex justify-between text-xs font-semibold">
            <label htmlFor="width-range">Reading Column Width</label>
            <span>{settings.readingWidthCh}ch</span>
          </div>
          <input
            id="width-range"
            type="range"
            min={48}
            max={72}
            step={2}
            value={settings.readingWidthCh}
            onChange={(e) => onUpdate({ readingWidthCh: Number(e.target.value) })}
            className="w-full"
          />
        </div>

        {/* Toggles */}
        <div className="flex flex-col gap-3 border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Calm Mode (hide ambient cues)</span>
            <input
              type="checkbox"
              checked={settings.calmMode}
              onChange={(e) => onUpdate({ calmMode: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Dynamic Emotion Styling</span>
            <input
              type="checkbox"
              checked={settings.emotionStyling}
              onChange={(e) => onUpdate({ emotionStyling: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Hazard Border Flash</span>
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
          className="mt-auto rounded-lg border px-3 py-2 text-xs font-semibold"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          Reset to Defaults
        </button>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { ArrowDown, Edit3, Users, VolumeX } from "lucide-react";
import type { AccessibilitySettings, CaptionEntry, EmotionLabel } from "../types";

interface CaptionStreamProps {
  captions: CaptionEntry[];
  speakerNames: Record<string, string>;
  onRenameSpeaker: (speakerId: string, newName: string) => void;
  settings: AccessibilitySettings;
}

const SPEAKER_STYLES = [
  { color: "#38bdf8", shape: "●" },
  { color: "#f59e0b", shape: "▲" },
  { color: "#34d399", shape: "■" },
  { color: "#c084fc", shape: "◆" },
];

function speakerMeta(speakerId: string) {
  const num = parseInt(speakerId.replace(/\D/g, ""), 10);
  const idx = Number.isFinite(num) && num > 0 ? (num - 1) % SPEAKER_STYLES.length : 0;
  return SPEAKER_STYLES[idx];
}

const EMOTION_BADGE: Record<EmotionLabel, { label: string; color: string; bg: string }> = {
  neutral: { label: "", color: "", bg: "" },
  happy: { label: "warm / happy", color: "#34d399", bg: "rgba(52, 211, 153, 0.14)" },
  angry: { label: "tense / angry", color: "#fb7185", bg: "rgba(251, 113, 133, 0.16)" },
  sad: { label: "somber / sad", color: "#93c5fd", bg: "rgba(147, 197, 253, 0.14)" },
  urgent: { label: "urgent tone", color: "#fbbf24", bg: "rgba(251, 191, 36, 0.18)" },
  whispered: { label: "whispered", color: "#cbd5e1", bg: "rgba(148, 163, 184, 0.16)" },
};

export function CaptionStream({
  captions,
  speakerNames,
  onRenameSpeaker,
  settings,
}: CaptionStreamProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [editingSpeakerId, setEditingSpeakerId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");

  useEffect(() => {
    if (autoScroll && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [captions, autoScroll]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
    setAutoScroll(nearBottom);
  };

  const jumpToLive = () => {
    setAutoScroll(true);
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  };

  return (
    <section
      aria-label="Live caption transcript"
      className="relative flex-1 overflow-y-auto px-4 py-6"
      ref={containerRef}
      onScroll={handleScroll}
    >
      <div
        className="mx-auto flex flex-col gap-4"
        style={{ maxWidth: `${settings.readingWidthCh}ch` }}
        aria-live="polite"
        aria-atomic="false"
      >
        {captions.length === 0 ? (
          <div
            className="mt-10 rounded-xl border p-6 text-center"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <p className="text-lg font-semibold">Waiting for speech or audio...</p>
            <p className="mt-2 text-sm" style={{ color: "var(--text-secondary)" }}>
              Click <strong>Start Live Captions</strong> to stream from your microphone, or switch
              to <strong>File Demo</strong> to play built-in alarm, doorbell, or uploaded media
              scenes.
            </p>
          </div>
        ) : (
          captions.map((entry) => {
            const spkStyle = speakerMeta(entry.speaker_id);
            const displaySpeaker = speakerNames[entry.speaker_id] || entry.speaker_label;
            const showEmotion =
              settings.emotionStyling && !settings.calmMode && entry.emotion !== "neutral";
            const emo = EMOTION_BADGE[entry.emotion];
            const isWhisper = settings.emotionStyling && entry.emotion === "whispered";
            const isUrgent = settings.emotionStyling && entry.emotion === "urgent";

            return (
              <article
                key={entry.id}
                className="rounded-xl border px-4 py-3 transition-opacity"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: isUrgent && !settings.calmMode ? "#fbbf24" : "var(--border-subtle)",
                  borderLeftWidth: "5px",
                  borderLeftColor: spkStyle.color,
                  opacity: entry.is_final ? 1 : 0.85,
                }}
              >
                <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
                  {editingSpeakerId === entry.speaker_id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onRenameSpeaker(entry.speaker_id, draftName);
                        setEditingSpeakerId(null);
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        autoFocus
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={() => setEditingSpeakerId(null)}
                        aria-label="Rename speaker"
                        className="rounded border px-2 py-0.5 text-xs font-semibold"
                        style={{
                          backgroundColor: "var(--bg-primary)",
                          borderColor: "var(--accent)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSpeakerId(entry.speaker_id);
                        setDraftName(displaySpeaker);
                      }}
                      className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 font-bold hover:underline"
                      style={{ color: spkStyle.color }}
                      title="Click to rename speaker"
                    >
                      <span aria-hidden="true">{spkStyle.shape}</span>
                      <span>{displaySpeaker}</span>
                      <Edit3 className="h-3 w-3 opacity-60" aria-hidden="true" />
                    </button>
                  )}

                  <span style={{ color: "var(--text-muted)" }}>
                    {new Date(entry.timestamp_ms).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>

                  {showEmotion && emo.label && (
                    <span
                      className="rounded-full px-2 py-0.5 font-semibold"
                      style={{ color: emo.color, backgroundColor: emo.bg }}
                    >
                      [{emo.label}]
                    </span>
                  )}

                  {entry.overlap_detected && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold"
                      style={{
                        color: "#fbbf24",
                        backgroundColor: "rgba(251, 191, 36, 0.14)",
                      }}
                    >
                      <Users className="h-3 w-3" aria-hidden="true" />
                      overlapping voices
                    </span>
                  )}

                  {!entry.is_final && (
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        color: "var(--text-muted)",
                      }}
                    >
                      live
                    </span>
                  )}
                </div>

                <p
                  className="caption-font"
                  style={{
                    fontSize: `${settings.fontSizePx}px`,
                    lineHeight: settings.lineHeight,
                    fontWeight: isUrgent && !settings.calmMode ? 700 : 400,
                    fontStyle: isWhisper ? "italic" : "normal",
                    opacity: isWhisper ? 0.9 : 1,
                  }}
                >
                  {isWhisper && (
                    <VolumeX className="mr-2 inline h-4 w-4 opacity-70" aria-hidden="true" />
                  )}
                  {entry.text}
                </p>
              </article>
            );
          })
        )}
      </div>

      {!autoScroll && captions.length > 0 && (
        <button
          type="button"
          onClick={jumpToLive}
          className="fixed bottom-20 right-6 z-20 flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold shadow-lg"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-contrast)",
          }}
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          Jump to Live
        </button>
      )}
    </section>
  );
}

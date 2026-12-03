import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Users, VolumeX } from "lucide-react";
import type { AccessibilitySettings, CaptionEntry, EmotionLabel } from "../types";

interface CaptionStreamProps {
  captions: CaptionEntry[];
  speakerNames: Record<string, string>;
  onRenameSpeaker: (speakerId: string, newName: string) => void;
  settings: AccessibilitySettings;
}

export interface SpeakerTurn {
  id: string;
  speaker_id: string;
  speaker_label: string;
  start_ms: number;
  last_ms: number;
  latest_emotion: EmotionLabel;
  overlap_detected: boolean;
  finalSegments: string[];
  interimText: string;
}

const SPEAKER_STYLES = [
  { color: "#38bdf8", shape: "●" },
  { color: "#f59e0b", shape: "▲" },
  { color: "#34d399", shape: "■" },
  { color: "#c084fc", shape: "◆" },
];

function speakerNumber(speakerId: string): number {
  const num = parseInt(speakerId.replace(/\D/g, ""), 10);
  return Number.isFinite(num) && num > 0 ? num : 1;
}

export function speakerMeta(speakerId: string) {
  const idx = (speakerNumber(speakerId) - 1) % SPEAKER_STYLES.length;
  return SPEAKER_STYLES[idx];
}

const EMOTION_LABEL: Record<EmotionLabel, string> = {
  neutral: "",
  happy: "warm",
  angry: "tense",
  sad: "somber",
  urgent: "urgent",
  whispered: "whispered",
};

/** Merge consecutive same-speaker caption entries into continuous flowing turns. */
export function groupCaptionTurns(captions: CaptionEntry[]): SpeakerTurn[] {
  const turns: SpeakerTurn[] = [];
  const turnMaxGapMs = 45_000;

  for (const entry of captions) {
    const cleanText = entry.text.trim();
    if (!cleanText) continue;

    const last = turns[turns.length - 1];
    const sameSpeaker =
      last &&
      last.speaker_id === entry.speaker_id &&
      entry.timestamp_ms - last.last_ms <= turnMaxGapMs;

    if (!sameSpeaker) {
      turns.push({
        id: entry.id,
        speaker_id: entry.speaker_id,
        speaker_label: entry.speaker_label,
        start_ms: entry.timestamp_ms,
        last_ms: entry.timestamp_ms,
        latest_emotion: entry.emotion,
        overlap_detected: entry.overlap_detected,
        finalSegments: entry.is_final ? [cleanText] : [],
        interimText: entry.is_final ? "" : cleanText,
      });
      continue;
    }

    last.last_ms = entry.timestamp_ms;
    if (entry.emotion !== "neutral") {
      last.latest_emotion = entry.emotion;
    }
    if (entry.overlap_detected) {
      last.overlap_detected = true;
    }

    if (entry.is_final) {
      last.finalSegments.push(cleanText);
      last.interimText = "";
    } else {
      last.interimText = cleanText;
    }
  }

  return turns;
}

function SpeakerLabelButton({
  speakerId,
  displaySpeaker,
  editingSpeakerId,
  draftName,
  onStartEdit,
  onDraftChange,
  onCommitEdit,
  onCancelEdit,
}: {
  speakerId: string;
  displaySpeaker: string;
  editingSpeakerId: string | null;
  draftName: string;
  onStartEdit: (id: string, current: string) => void;
  onDraftChange: (val: string) => void;
  onCommitEdit: (id: string) => void;
  onCancelEdit: () => void;
}) {
  const meta = speakerMeta(speakerId);
  if (editingSpeakerId === speakerId) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onCommitEdit(speakerId);
        }}
        className="inline-flex items-center"
      >
        <input
          autoFocus
          type="text"
          value={draftName}
          onChange={(e) => onDraftChange(e.target.value)}
          onBlur={onCancelEdit}
          aria-label="Rename speaker"
          className="rounded border px-2 py-0.5 text-[13px] font-semibold"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--accent)",
            color: "var(--text-primary)",
          }}
        />
      </form>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onStartEdit(speakerId, displaySpeaker)}
      className="inline-flex items-center gap-1.5 text-[13px] font-semibold hover:underline"
      style={{ color: meta.color }}
      title="Rename speaker"
    >
      <span aria-hidden="true">{meta.shape}</span>
      <span>{displaySpeaker}</span>
    </button>
  );
}

function TurnBody({
  turn,
  settings,
}: {
  turn: SpeakerTurn;
  settings: AccessibilitySettings;
}) {
  const isWhisper = settings.emotionStyling && turn.latest_emotion === "whispered";
  const isUrgent =
    settings.emotionStyling && !settings.calmMode && turn.latest_emotion === "urgent";
  const finalJoined = turn.finalSegments.join(" ");

  return (
    <p
      className="caption-font"
      style={{
        fontSize: `${settings.fontSizePx}px`,
        lineHeight: settings.lineHeight,
        fontWeight: isUrgent ? 700 : 400,
        fontStyle: isWhisper ? "italic" : "normal",
        color: "var(--text-primary)",
        opacity: isWhisper ? 0.9 : 1,
      }}
    >
      {isWhisper && (
        <VolumeX className="mr-2 inline h-4 w-4 opacity-70" aria-hidden="true" />
      )}
      {finalJoined && <span>{finalJoined}</span>}
      {turn.interimText && (
        <span style={{ opacity: 0.68 }}>
          {finalJoined ? " " : ""}
          {turn.interimText}
        </span>
      )}
    </p>
  );
}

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

  const turns = useMemo(() => groupCaptionTurns(captions), [captions]);
  const distinctSpeakers = useMemo(() => {
    const seen = new Map<string, string>();
    for (const t of turns) {
      if (!seen.has(t.speaker_id)) {
        seen.set(t.speaker_id, speakerNames[t.speaker_id] || t.speaker_label);
      }
    }
    return Array.from(seen.entries());
  }, [turns, speakerNames]);

  useEffect(() => {
    if (autoScroll && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [turns, autoScroll]);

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

  const startEdit = (id: string, current: string) => {
    setEditingSpeakerId(id);
    setDraftName(current);
  };

  const commitEdit = (id: string) => {
    onRenameSpeaker(id, draftName);
    setEditingSpeakerId(null);
  };

  const renderTurnCues = (turn: SpeakerTurn) => {
    const emoText =
      settings.emotionStyling && !settings.calmMode
        ? EMOTION_LABEL[turn.latest_emotion]
        : "";
    if (!emoText && !turn.overlap_detected) return null;
    return (
      <span className="ml-2.5 text-[13px] font-medium" style={{ color: "var(--text-muted)" }}>
        {emoText ? `(${emoText})` : ""}
        {turn.overlap_detected && (
          <span className="ml-2 inline-flex items-center gap-1" style={{ color: "#f59e0b" }}>
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            overlapping speech
          </span>
        )}
      </span>
    );
  };

  return (
    <section
      aria-label="Live caption transcript"
      className="relative flex-1 overflow-y-auto px-5 py-8"
      ref={containerRef}
      onScroll={handleScroll}
    >
      {turns.length === 0 ? (
        <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center text-center">
          <h2
            className="text-xl font-semibold tracking-tight"
            style={{ color: "var(--text-primary)" }}
          >
            Ready for live speech
          </h2>
          <p className="mt-2 text-sm" style={{ color: "var(--text-muted)" }}>
            Start live captions from your microphone, or switch to Media demo to play a sound scene
            or video.
          </p>
        </div>
      ) : settings.layoutMode === "split" ? (
        <div
          className="mx-auto grid max-w-6xl grid-cols-1 gap-8 md:grid-cols-2"
          aria-live="polite"
          aria-atomic="false"
        >
          {[0, 1].map((laneIdx) => {
            const laneTurns = turns.filter(
              (t) => (speakerNumber(t.speaker_id) - 1) % 2 === laneIdx,
            );
            const fallbackId = `spk_${laneIdx + 1}`;
            const activeId = laneTurns[0]?.speaker_id ?? distinctSpeakers[laneIdx]?.[0] ?? fallbackId;
            const label =
              speakerNames[activeId] ||
              laneTurns[0]?.speaker_label ||
              `Speaker ${laneIdx + 1}`;

            return (
              <div
                key={laneIdx}
                className={
                  laneIdx === 1
                    ? "flex flex-col gap-5 md:border-l md:pl-8"
                    : "flex flex-col gap-5"
                }
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div
                  className="flex items-center justify-between border-b pb-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <SpeakerLabelButton
                    speakerId={activeId}
                    displaySpeaker={label}
                    editingSpeakerId={editingSpeakerId}
                    draftName={draftName}
                    onStartEdit={startEdit}
                    onDraftChange={setDraftName}
                    onCommitEdit={commitEdit}
                    onCancelEdit={() => setEditingSpeakerId(null)}
                  />
                </div>

                {laneTurns.length === 0 ? (
                  <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                    Waiting for {label.toLowerCase()}...
                  </p>
                ) : (
                  <div className="flex flex-col gap-5">
                    {laneTurns.map((turn) => (
                      <div key={turn.id}>
                        {renderTurnCues(turn) && (
                          <div className="mb-1">{renderTurnCues(turn)}</div>
                        )}
                        <TurnBody turn={turn} settings={settings} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : settings.layoutMode === "log" ? (
        <div
          className="mx-auto flex flex-col divide-y"
          style={{
            maxWidth: `${Math.max(settings.readingWidthCh, 64)}ch`,
            borderColor: "var(--border-subtle)",
          }}
          aria-live="polite"
          aria-atomic="false"
        >
          {turns.map((turn) => {
            const displaySpeaker = speakerNames[turn.speaker_id] || turn.speaker_label;
            return (
              <div
                key={turn.id}
                className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[96px_1fr]"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span
                  className="tabular-nums pt-1 text-[13px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {new Date(turn.start_ms).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
                <div>
                  <div className="mb-1 flex flex-wrap items-center">
                    <SpeakerLabelButton
                      speakerId={turn.speaker_id}
                      displaySpeaker={displaySpeaker}
                      editingSpeakerId={editingSpeakerId}
                      draftName={draftName}
                      onStartEdit={startEdit}
                      onDraftChange={setDraftName}
                      onCommitEdit={commitEdit}
                      onCancelEdit={() => setEditingSpeakerId(null)}
                    />
                    {renderTurnCues(turn)}
                  </div>
                  <TurnBody turn={turn} settings={settings} />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Default Cinema Mode: continuous YouTube / Netflix / Prime flowing captions */
        <div
          className="mx-auto flex flex-col gap-6"
          style={{ maxWidth: `${settings.readingWidthCh}ch` }}
          aria-live="polite"
          aria-atomic="false"
        >
          {turns.map((turn, idx) => {
            const displaySpeaker = speakerNames[turn.speaker_id] || turn.speaker_label;
            const showSpeakerLine = distinctSpeakers.length > 1 || idx === 0;
            return (
              <div key={turn.id} className="flex flex-col gap-1">
                {showSpeakerLine && (
                  <div className="flex flex-wrap items-center">
                    <SpeakerLabelButton
                      speakerId={turn.speaker_id}
                      displaySpeaker={displaySpeaker}
                      editingSpeakerId={editingSpeakerId}
                      draftName={draftName}
                      onStartEdit={startEdit}
                      onDraftChange={setDraftName}
                      onCommitEdit={commitEdit}
                      onCancelEdit={() => setEditingSpeakerId(null)}
                    />
                    {renderTurnCues(turn)}
                  </div>
                )}
                {!showSpeakerLine && renderTurnCues(turn)}
                <TurnBody turn={turn} settings={settings} />
              </div>
            );
          })}
        </div>
      )}

      {!autoScroll && turns.length > 0 && (
        <button
          type="button"
          onClick={jumpToLive}
          className="fixed bottom-16 right-6 z-20 flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold shadow-lg transition-[opacity,transform] duration-150 ease-out"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-contrast)",
          }}
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          Jump to live
        </button>
      )}
    </section>
  );
}

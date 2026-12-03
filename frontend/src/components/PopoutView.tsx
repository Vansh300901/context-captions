import { useEffect, useMemo, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { SYNC_CHANNEL_NAME } from "../hooks/useCaptionStream";
import { DEFAULT_SETTINGS, type PopoutSyncPayload } from "../types";
import { groupCaptionTurns, speakerMeta } from "./CaptionStream";

export function PopoutView() {
  const [data, setData] = useState<PopoutSyncPayload>({
    captions: [],
    hazards: [],
    attentions: [],
    ambients: [],
    speakerNames: {},
    settings: DEFAULT_SETTINGS,
  });

  useEffect(() => {
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    channel.onmessage = (event) => {
      if (event.data) {
        setData(event.data as PopoutSyncPayload);
      }
    };
    return () => channel.close();
  }, []);

  const topHazard = data.hazards[0];
  const topAttention = data.attentions[0];
  const latestTurns = useMemo(() => groupCaptionTurns(data.captions).slice(-2), [data.captions]);

  return (
    <div
      data-theme={data.settings.theme}
      data-font={data.settings.font}
      className="flex h-screen flex-col justify-between p-4"
      style={{
        backgroundColor: "var(--bg-primary)",
        color: "var(--text-primary)",
      }}
    >
      {(topHazard || topAttention) && (
        <div
          className="mb-2 flex items-center gap-2 rounded-md border px-3 py-1.5 text-[13px] font-semibold"
          style={{
            backgroundColor: topHazard ? "var(--hazard-bg)" : "var(--attention-bg)",
            borderColor: topHazard ? "var(--hazard-border)" : "var(--attention-border)",
            color: topHazard ? "var(--hazard-text)" : "var(--attention-text)",
          }}
        >
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{(topHazard || topAttention).display_name}</span>
        </div>
      )}

      <div className="flex flex-1 flex-col justify-end gap-2 overflow-hidden">
        {latestTurns.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Waiting for live captions...
          </p>
        ) : (
          latestTurns.map((turn) => {
            const spk = data.speakerNames[turn.speaker_id] || turn.speaker_label;
            const meta = speakerMeta(turn.speaker_id);
            const finalText = turn.finalSegments.join(" ");
            return (
              <div key={turn.id} className="caption-font leading-snug">
                <span className="mr-2 text-[13px] font-semibold" style={{ color: meta.color }}>
                  {spk}
                  {turn.latest_emotion !== "neutral" && !data.settings.calmMode
                    ? ` (${turn.latest_emotion})`
                    : ""}
                  :
                </span>
                <span style={{ fontSize: `${Math.max(18, data.settings.fontSizePx - 4)}px` }}>
                  {finalText}
                  {turn.interimText && (
                    <span style={{ opacity: 0.7 }}>
                      {finalText ? " " : ""}
                      {turn.interimText}
                    </span>
                  )}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

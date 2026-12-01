import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { SYNC_CHANNEL_NAME } from "../hooks/useCaptionStream";
import { DEFAULT_SETTINGS, type PopoutSyncPayload } from "../types";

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
  const latest = data.captions.slice(-2);

  return (
    <div
      data-theme={data.settings.theme}
      data-font={data.settings.font}
      className="flex h-screen flex-col justify-between p-3"
      style={{
        backgroundColor: "var(--bg-primary)",
        color: "var(--text-primary)",
      }}
    >
      {(topHazard || topAttention) && (
        <div
          className="mb-2 flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-bold"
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
        {latest.length === 0 ? (
          <p className="text-sm opacity-70">Waiting for live captions from main window...</p>
        ) : (
          latest.map((entry) => {
            const spk = data.speakerNames[entry.speaker_id] || entry.speaker_label;
            return (
              <div key={entry.id} className="caption-font leading-snug">
                <span className="mr-2 text-xs font-bold" style={{ color: "var(--accent)" }}>
                  {spk}
                  {entry.emotion !== "neutral" && !data.settings.calmMode
                    ? ` [${entry.emotion}]`
                    : ""}
                  :
                </span>
                <span style={{ fontSize: `${Math.max(18, data.settings.fontSizePx - 2)}px` }}>
                  {entry.text}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

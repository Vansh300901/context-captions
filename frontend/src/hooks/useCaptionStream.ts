import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AccessibilitySettings,
  CaptionEntry,
  PopoutSyncPayload,
  ServerStatus,
  SoundEventItem,
  SoundTimelineRecord,
  TelemetryData,
} from "../types";

export const SYNC_CHANNEL_NAME = "context-captions-sync";

export function useCaptionStream(settings: AccessibilitySettings) {
  const [wsState, setWsState] = useState<"connecting" | "open" | "closed">("connecting");
  const [serverStatus, setServerStatus] = useState<ServerStatus>({
    state: "loading",
    models: {},
    device: "auto",
  });
  const [captions, setCaptions] = useState<CaptionEntry[]>([]);
  const [hazards, setHazards] = useState<SoundEventItem[]>([]);
  const [attentions, setAttentions] = useState<SoundEventItem[]>([]);
  const [ambients, setAmbients] = useState<SoundEventItem[]>([]);
  const [soundTimeline, setSoundTimeline] = useState<SoundTimelineRecord[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryData | null>(null);
  const [speakerNames, setSpeakerNames] = useState<Record<string, string>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const heartbeatTimerRef = useRef<number | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastTimelineKeyRef = useRef<string>("");
  const calmModeRef = useRef(settings.calmMode);
  calmModeRef.current = settings.calmMode;

  const connect = useCallback(() => {
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/ws/stream`;
    setWsState("connecting");
    const ws = new WebSocket(url);
    ws.binaryType = "arraybuffer";

    ws.onopen = () => {
      setWsState("open");
      ws.send(JSON.stringify({ type: "config", calm_mode: calmModeRef.current }));
      if (heartbeatTimerRef.current !== null) {
        window.clearInterval(heartbeatTimerRef.current);
      }
      heartbeatTimerRef.current = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping" }));
        }
      }, 15000);
    };

    ws.onmessage = (event) => {
      if (typeof event.data !== "string") return;
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "status") {
          setServerStatus({
            state: msg.state,
            models: msg.models || {},
            device: msg.device || "cpu",
            message: msg.message,
          });
        } else if (msg.type === "sound_events") {
          const nextHazards: SoundEventItem[] = msg.hazards || [];
          const nextAttentions: SoundEventItem[] = msg.attentions || [];
          const nextAmbients: SoundEventItem[] = msg.ambients || [];
          setHazards(nextHazards);
          setAttentions(nextAttentions);
          setAmbients(nextAmbients);

          const topEvent = nextHazards[0] || nextAttentions[0] || nextAmbients[0];
          if (topEvent) {
            const key = `${topEvent.id}:${Math.floor(topEvent.last_seen_ms / 4000)}`;
            if (key !== lastTimelineKeyRef.current) {
              lastTimelineKeyRef.current = key;
              setSoundTimeline((prev) => [
                ...prev.slice(-199),
                {
                  timestamp_ms: topEvent.last_seen_ms,
                  tier: topEvent.tier,
                  display_name: topEvent.display_name,
                  confidence: topEvent.confidence,
                },
              ]);
            }
          }
        } else if (msg.type === "caption") {
          const entry: CaptionEntry = msg;
          setCaptions((prev) => {
            const idx = prev.findIndex((item) => item.id === entry.id);
            if (idx >= 0) {
              const updated = [...prev];
              updated[idx] = entry;
              return updated;
            }
            return [...prev.slice(-199), entry];
          });
        } else if (msg.type === "telemetry") {
          setTelemetry(msg);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onclose = () => {
      setWsState("closed");
      if (heartbeatTimerRef.current !== null) {
        window.clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      reconnectTimerRef.current = window.setTimeout(() => {
        connect();
      }, 2000);
    };

    ws.onerror = () => {
      ws.close();
    };

    wsRef.current = ws;
  }, []);

  useEffect(() => {
    connect();
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    channelRef.current = channel;
    return () => {
      if (heartbeatTimerRef.current !== null) {
        window.clearInterval(heartbeatTimerRef.current);
      }
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
      channel.close();
    };
  }, [connect]);

  // Sync calmMode updates to backend
  useEffect(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "config", calm_mode: settings.calmMode }));
    }
  }, [settings.calmMode]);

  // Broadcast state to any open Pop-Out overlay window
  useEffect(() => {
    const payload: PopoutSyncPayload = {
      captions: captions.slice(-10),
      hazards,
      attentions,
      ambients,
      speakerNames,
      settings,
    };
    channelRef.current?.postMessage(payload);
  }, [captions, hazards, attentions, ambients, speakerNames, settings]);

  const sendAudioChunk = useCallback((buffer: ArrayBuffer) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(buffer);
    }
  }, []);

  const resetSession = useCallback(() => {
    setCaptions([]);
    setHazards([]);
    setAttentions([]);
    setAmbients([]);
    setSoundTimeline([]);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "reset" }));
    }
  }, []);

  const triggerTestCue = useCallback((cue: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "test_cue", cue }));
    }
  }, []);

  const renameSpeaker = useCallback((speakerId: string, newLabel: string) => {
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    setSpeakerNames((prev) => ({ ...prev, [speakerId]: trimmed }));
  }, []);

  return {
    wsState,
    serverStatus,
    captions,
    hazards,
    attentions,
    ambients,
    soundTimeline,
    telemetry,
    speakerNames,
    sendAudioChunk,
    resetSession,
    triggerTestCue,
    renameSpeaker,
  };
}

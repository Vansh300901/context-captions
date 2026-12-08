import { useCallback, useEffect, useState } from "react";
import { AccessibilityDrawer } from "./components/AccessibilityDrawer";
import { AmbientBar } from "./components/AmbientBar";
import { CaptionStream } from "./components/CaptionStream";
import { HazardBanner } from "./components/HazardBanner";
import { HeaderBar } from "./components/HeaderBar";
import { MediaDemoPlayer } from "./components/MediaDemoPlayer";
import { PopoutView } from "./components/PopoutView";
import { TelemetryHud } from "./components/TelemetryHud";
import { SHOWCASE_STATE } from "./data/showcaseState";
import { useAudioCapture } from "./hooks/useAudioCapture";
import { SYNC_CHANNEL_NAME, useCaptionStream } from "./hooks/useCaptionStream";
import {
  DEFAULT_SETTINGS,
  type AccessibilitySettings,
  type PopoutSyncPayload,
} from "./types";
import { exportTranscript } from "./utils/exportTranscript";

const SETTINGS_STORAGE_KEY = "context-captions-a11y-settings-v2";

function loadSavedSettings(): AccessibilitySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const merged: AccessibilitySettings = {
      ...DEFAULT_SETTINGS,
      ...(parsed as Partial<AccessibilitySettings>),
    };
    if ((parsed.font as string | undefined) === "inter") {
      merged.font = "sans";
    }
    if (!merged.layoutMode) {
      merged.layoutMode = "cinema";
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function App() {
  const isPopout =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("mode") === "popout";

  if (isPopout) {
    return <PopoutView />;
  }

  return <MainWorkspace />;
}

function MainWorkspace() {
  const [settings, setSettings] = useState<AccessibilitySettings>(loadSavedSettings);
  const [inputMode, setInputMode] = useState<"mic" | "media">("mic");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showcaseMode, setShowcaseMode] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("demo") === "1";
  });

  const updateSettings = useCallback((patch: Partial<AccessibilitySettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const {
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
  } = useCaptionStream(settings);

  const {
    isCapturing,
    audioLevel,
    captureError,
    startMicrophone,
    startMediaElement,
    stopCapture,
  } = useAudioCapture(sendAudioChunk);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
    document.documentElement.setAttribute("data-font", settings.font);
  }, [settings.theme, settings.font]);

  const effectiveCaptions = showcaseMode ? SHOWCASE_STATE.captions : captions;
  const effectiveHazards = showcaseMode ? SHOWCASE_STATE.hazards : hazards;
  const effectiveAttentions = showcaseMode ? SHOWCASE_STATE.attentions : attentions;
  const effectiveAmbients = showcaseMode
    ? settings.calmMode
      ? []
      : SHOWCASE_STATE.ambients
    : ambients;
  const effectiveSoundTimeline = showcaseMode
    ? SHOWCASE_STATE.soundTimeline
    : soundTimeline;
  const effectiveTelemetry = showcaseMode ? SHOWCASE_STATE.telemetry : telemetry;
  const effectiveServerStatus = showcaseMode
    ? SHOWCASE_STATE.serverStatus
    : serverStatus;
  const effectiveAudioLevel = showcaseMode ? SHOWCASE_STATE.audioLevel : audioLevel;
  const effectiveCapturing = showcaseMode || isCapturing;
  const effectiveWsState = showcaseMode ? "open" : wsState;

  // Broadcast showcase state to Pop-Out overlay when previewing
  useEffect(() => {
    if (!showcaseMode) return;
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    const payload: PopoutSyncPayload = {
      captions: effectiveCaptions.slice(-10),
      hazards: effectiveHazards,
      attentions: effectiveAttentions,
      ambients: effectiveAmbients,
      speakerNames,
      settings,
    };
    channel.postMessage(payload);
    return () => channel.close();
  }, [
    showcaseMode,
    effectiveCaptions,
    effectiveHazards,
    effectiveAttentions,
    effectiveAmbients,
    speakerNames,
    settings,
  ]);

  const handleModeChange = (mode: "mic" | "media") => {
    stopCapture();
    setShowcaseMode(false);
    setInputMode(mode);
  };

  const handleToggleMic = () => {
    if (showcaseMode) {
      setShowcaseMode(false);
      return;
    }
    if (isCapturing) {
      stopCapture();
    } else {
      startMicrophone();
    }
  };

  const handleReset = () => {
    setShowcaseMode(false);
    resetSession();
  };

  const handlePopout = async () => {
    const docPip = (
      window as Window & {
        documentPictureInPicture?: {
          requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
        };
      }
    ).documentPictureInPicture;

    if (docPip) {
      try {
        const pipWin = await docPip.requestWindow({ width: 680, height: 220 });
        pipWin.location.href = `${window.location.origin}/?mode=popout`;
        return;
      } catch {
        // Fall back to standard popup window
      }
    }
    window.open(
      "/?mode=popout",
      "ContextCaptionsPopout",
      "popup=yes,width=680,height=220,resizable=yes",
    );
  };

  const showBorderFlash = settings.hazardFlash && effectiveHazards.length > 0;

  return (
    <div
      className={`flex h-screen flex-col overflow-hidden ${showBorderFlash ? "hazard-screen-flash" : ""}`}
      style={{
        backgroundColor: "var(--bg-primary)",
        color: "var(--text-primary)",
      }}
    >
      <HeaderBar
        inputMode={inputMode}
        onModeChange={handleModeChange}
        isCapturing={effectiveCapturing}
        onToggleCapture={handleToggleMic}
        onReset={handleReset}
        onPopout={handlePopout}
        onExport={(fmt) =>
          exportTranscript(fmt, effectiveCaptions, effectiveSoundTimeline, speakerNames)
        }
        onOpenSettings={() => setDrawerOpen(true)}
        settings={settings}
        onUpdateSettings={updateSettings}
        showcaseMode={showcaseMode}
        onToggleShowcase={() => setShowcaseMode((prev) => !prev)}
      />

      {/* Tier 1 (Hazards) & Tier 1.5 (Attention) */}
      <HazardBanner
        hazards={effectiveHazards}
        attentions={effectiveAttentions}
        serverStatus={effectiveServerStatus}
        wsState={effectiveWsState}
        isCapturing={effectiveCapturing}
      />

      {settings.showTelemetry && (
        <TelemetryHud telemetry={effectiveTelemetry} serverStatus={effectiveServerStatus} />
      )}

      {captureError && (
        <div
          role="alert"
          className="border-b px-5 py-2 text-[13px] font-medium"
          style={{
            backgroundColor: "var(--hazard-bg)",
            borderColor: "var(--hazard-border)",
            color: "var(--hazard-text)",
          }}
        >
          Audio capture error: {captureError}
        </div>
      )}

      {inputMode === "media" && (
        <MediaDemoPlayer
          onAttachMedia={startMediaElement}
          onDetachMedia={stopCapture}
          onTriggerTestCue={triggerTestCue}
        />
      )}

      {/* Tier 2 (Primary Speech + Speaker + Emotion Stream) */}
      <main className="flex flex-1 flex-col overflow-hidden">
        <CaptionStream
          captions={effectiveCaptions}
          speakerNames={speakerNames}
          onRenameSpeaker={renameSpeaker}
          settings={settings}
        />
      </main>

      {/* Tier 3 (Debounced Ambient Bar) */}
      <AmbientBar
        ambients={effectiveAmbients}
        calmMode={settings.calmMode}
        audioLevel={effectiveAudioLevel}
        isCapturing={effectiveCapturing}
      />

      <AccessibilityDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        settings={settings}
        onUpdate={updateSettings}
      />
    </div>
  );
}

export default App;

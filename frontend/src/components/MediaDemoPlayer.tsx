import { useEffect, useRef, useState } from "react";
import { FileAudio, Play, Sparkles, Upload } from "lucide-react";
import type { DemoScene } from "../types";

interface MediaDemoPlayerProps {
  onAttachMedia: (el: HTMLMediaElement) => Promise<void>;
  onDetachMedia: () => void;
  onTriggerTestCue: (cue: string) => void;
}

export function MediaDemoPlayer({
  onAttachMedia,
  onDetachMedia,
  onTriggerTestCue,
}: MediaDemoPlayerProps) {
  const [scenes, setScenes] = useState<DemoScene[]>([]);
  const [mediaUrl, setMediaUrl] = useState<string>("");
  const [mediaTitle, setMediaTitle] = useState<string>("Select a demo scene or upload audio/video");
  const [isVideo, setIsVideo] = useState(false);

  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    fetch("/api/demo-scenes")
      .then((res) => (res.ok ? res.json() : { scenes: [] }))
      .then((data) => setScenes(data.scenes || []))
      .catch(() => {});

    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setIsVideo(file.type.startsWith("video/"));
    setMediaUrl(url);
    setMediaTitle(file.name);
  };

  const loadScene = async (scene: DemoScene) => {
    onDetachMedia();
    setIsVideo(false);
    setMediaUrl(scene.url);
    setMediaTitle(scene.title);
  };

  useEffect(() => {
    if (!mediaUrl) return;
    const el = mediaRef.current;
    if (el) {
      el.play().catch(() => {});
    }
  }, [mediaUrl]);

  return (
    <section
      aria-label="Audio and video demo player"
      className="border-b px-4 py-3"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
              <FileAudio className="h-4 w-4" aria-hidden="true" />
              Built-in Demo Scenes:
            </span>
            {scenes.map((scene) => (
              <button
                key={scene.filename}
                type="button"
                onClick={() => loadScene(scene)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold hover:opacity-90"
                style={{
                  backgroundColor:
                    mediaUrl === scene.url ? "var(--accent)" : "var(--bg-surface)",
                  color:
                    mediaUrl === scene.url ? "var(--accent-contrast)" : "var(--text-primary)",
                  borderColor: "var(--border-subtle)",
                }}
                title={scene.description}
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                {scene.title}
              </button>
            ))}
          </div>

          <label
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload .wav / .mp3 / .mp4</span>
            <input
              type="file"
              accept="audio/*,video/*"
              className="sr-only"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
          </label>
        </div>

        {/* Media player + instant cue testers */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-[260px] flex-1 items-center gap-3">
            {mediaUrl ? (
              isVideo ? (
                <video
                  key={mediaUrl}
                  ref={(el) => {
                    mediaRef.current = el;
                  }}
                  src={mediaUrl}
                  controls
                  crossOrigin="anonymous"
                  onPlay={(e) => onAttachMedia(e.currentTarget)}
                  onPause={onDetachMedia}
                  onEnded={onDetachMedia}
                  className="max-h-36 w-full max-w-md rounded-lg border"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              ) : (
                <audio
                  key={mediaUrl}
                  ref={(el) => {
                    mediaRef.current = el;
                  }}
                  src={mediaUrl}
                  controls
                  crossOrigin="anonymous"
                  onPlay={(e) => onAttachMedia(e.currentTarget)}
                  onPause={onDetachMedia}
                  onEnded={onDetachMedia}
                  className="w-full max-w-md"
                />
              )
            ) : (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {mediaTitle}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="mr-1 flex items-center gap-1 text-[11px] font-semibold uppercase"
              style={{ color: "var(--text-muted)" }}
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Test UI Cues:
            </span>
            {[
              { key: "fire_alarm", label: "Fire Alarm" },
              { key: "siren", label: "Siren" },
              { key: "doorbell", label: "Doorbell" },
              { key: "laughter", label: "Laughter" },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onTriggerTestCue(item.key)}
                className="rounded border px-2 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

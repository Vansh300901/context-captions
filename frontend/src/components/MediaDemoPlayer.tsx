import { useEffect, useRef, useState } from "react";
import { Play, Upload } from "lucide-react";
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
  const [mediaTitle, setMediaTitle] = useState<string>("Choose a sample clip or upload media");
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

  const loadScene = (scene: DemoScene) => {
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
      className="border-b px-5 py-3"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="group"
            aria-label="Sample sound scenes"
            className="inline-flex flex-wrap rounded-md border p-0.5"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {scenes.map((scene) => {
              const active = mediaUrl === scene.url;
              return (
                <button
                  key={scene.filename}
                  type="button"
                  onClick={() => loadScene(scene)}
                  className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[13px] font-medium transition-[background-color,color] duration-150 ease-out"
                  style={{
                    backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                    color: active ? "var(--text-primary)" : "var(--text-muted)",
                  }}
                  title={scene.description}
                >
                  <Play className="h-3 w-3" aria-hidden="true" />
                  {scene.title}
                </button>
              );
            })}
          </div>

          <label
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] font-medium"
            style={{
              backgroundColor: "transparent",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload audio or video</span>
            <input
              type="file"
              accept="audio/*,video/*"
              className="sr-only"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
          </label>
        </div>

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
                  className="max-h-36 w-full max-w-md rounded-md border"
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
              <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                {mediaTitle}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[13px]">
            <span style={{ color: "var(--text-muted)" }}>Simulate alert:</span>
            {[
              { key: "fire_alarm", label: "Fire alarm" },
              { key: "siren", label: "Siren" },
              { key: "doorbell", label: "Doorbell" },
              { key: "laughter", label: "Laughter" },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onTriggerTestCue(item.key)}
                className="font-medium underline-offset-4 hover:underline"
                style={{ color: "var(--text-secondary)" }}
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

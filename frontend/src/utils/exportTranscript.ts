import type { CaptionEntry, SoundTimelineRecord } from "../types";

function pad(num: number, width = 2): string {
  return String(Math.floor(num)).padStart(width, "0");
}

function formatSubtitleTime(ms: number, sep: "," | "."): string {
  const safe = Math.max(0, ms);
  const hours = Math.floor(safe / 3_600_000);
  const mins = Math.floor((safe % 3_600_000) / 60_000);
  const secs = Math.floor((safe % 60_000) / 1000);
  const millis = Math.floor(safe % 1000);
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}${sep}${pad(millis, 3)}`;
}

function formatWallTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function resolveSpeaker(entry: CaptionEntry, speakerNames: Record<string, string>): string {
  return speakerNames[entry.speaker_id] || entry.speaker_label;
}

function formatCaptionLine(entry: CaptionEntry, speakerNames: Record<string, string>): string {
  const spk = resolveSpeaker(entry, speakerNames);
  const tags: string[] = [];
  if (entry.emotion && entry.emotion !== "neutral") {
    tags.push(entry.emotion);
  }
  if (entry.overlap_detected) {
    tags.push("overlapping voices");
  }
  const tagPrefix = tags.length > 0 ? `[${tags.join(", ")}] ` : "";
  return `${spk}: ${tagPrefix}${entry.text}`;
}

function triggerDownload(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportTranscript(
  format: "srt" | "vtt" | "txt" | "json",
  captions: CaptionEntry[],
  soundTimeline: SoundTimelineRecord[],
  speakerNames: Record<string, string>,
): void {
  const finals = captions.filter((c) => c.text.trim().length > 0);
  const originMs = finals[0]?.timestamp_ms ?? soundTimeline[0]?.timestamp_ms ?? Date.now();
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");

  if (format === "json") {
    const payload = {
      exported_at: new Date().toISOString(),
      captions: finals.map((c) => ({
        ...c,
        speaker_label: resolveSpeaker(c, speakerNames),
      })),
      sound_events: soundTimeline,
    };
    triggerDownload(JSON.stringify(payload, null, 2), `captions-${stamp}.json`, "application/json");
    return;
  }

  if (format === "txt") {
    const combined: Array<{ ts: number; line: string }> = [
      ...finals.map((c) => ({
        ts: c.timestamp_ms,
        line: `[${formatWallTime(c.timestamp_ms)}] ${formatCaptionLine(c, speakerNames)}`,
      })),
      ...soundTimeline.map((s) => ({
        ts: s.timestamp_ms,
        line: `[${formatWallTime(s.timestamp_ms)}] [${s.tier.toUpperCase()}: ${s.display_name}]`,
      })),
    ].sort((a, b) => a.ts - b.ts);

    const body = combined.map((item) => item.line).join("\n");
    triggerDownload(body || "No captions recorded.", `captions-${stamp}.txt`, "text/plain");
    return;
  }

  // SRT / VTT merged timeline
  const cues: Array<{ start: number; end: number; text: string }> = [];
  finals.forEach((c, idx) => {
    const start = Math.max(0, c.timestamp_ms - originMs);
    const nextStart =
      idx + 1 < finals.length ? finals[idx + 1].timestamp_ms - originMs : start + 3500;
    const end = Math.max(start + 1200, Math.min(start + 5000, nextStart));
    cues.push({ start, end, text: formatCaptionLine(c, speakerNames) });
  });
  soundTimeline.forEach((s) => {
    const start = Math.max(0, s.timestamp_ms - originMs);
    cues.push({
      start,
      end: start + 2500,
      text: `[${s.tier === "hazard" ? "ALERT: " : ""}${s.display_name}]`,
    });
  });
  cues.sort((a, b) => a.start - b.start);

  if (format === "srt") {
    const srt = cues
      .map(
        (q, i) =>
          `${i + 1}\n${formatSubtitleTime(q.start, ",")} --> ${formatSubtitleTime(q.end, ",")}\n${q.text}\n`,
      )
      .join("\n");
    triggerDownload(srt, `captions-${stamp}.srt`, "application/x-subrip");
    return;
  }

  const vttBody = cues
    .map(
      (q) =>
        `${formatSubtitleTime(q.start, ".")} --> ${formatSubtitleTime(q.end, ".")}\n${q.text}\n`,
    )
    .join("\n");
  triggerDownload(`WEBVTT\n\n${vttBody}`, `captions-${stamp}.vtt`, "text/vtt");
}

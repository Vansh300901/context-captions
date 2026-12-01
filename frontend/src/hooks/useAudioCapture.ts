import { useCallback, useEffect, useRef, useState } from "react";

const TARGET_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 4096; // ~256ms at 16 kHz

// Cache MediaElementAudioSourceNode per HTMLMediaElement to avoid InvalidStateError
const mediaSourceCache = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

function downsampleTo16kInt16(input: Float32Array, inputRate: number): Int16Array {
  if (inputRate === TARGET_SAMPLE_RATE) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputRate / TARGET_SAMPLE_RATE;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    const avg = count > 0 ? sum / count : 0;
    const clamped = Math.max(-1, Math.min(1, avg));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out;
}

export function useAudioCapture(onChunk: (pcm16Buffer: ArrayBuffer) => void) {
  const [isCapturing, setIsCapturing] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [captureError, setCaptureError] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const sourceNodeRef = useRef<AudioNode | null>(null);
  const pendingRef = useRef<number[]>([]);
  const onChunkRef = useRef(onChunk);
  onChunkRef.current = onChunk;

  const stopCapture = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      sourceNodeRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    pendingRef.current = [];
    setAudioLevel(0);
    setIsCapturing(false);
  }, []);

  const attachProcessor = useCallback(
    (ctx: AudioContext, source: AudioNode, routeToSpeakers: boolean) => {
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const gainZero = ctx.createGain();
      gainZero.gain.value = 0;

      processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        let sumSq = 0;
        for (let i = 0; i < input.length; i++) {
          sumSq += input[i] * input[i];
        }
        const rms = Math.sqrt(sumSq / input.length);
        setAudioLevel(Math.min(1, rms * 4.5));

        const int16 = downsampleTo16kInt16(input, ctx.sampleRate);
        for (let i = 0; i < int16.length; i++) {
          pendingRef.current.push(int16[i]);
        }

        while (pendingRef.current.length >= CHUNK_SAMPLES) {
          const slice = pendingRef.current.splice(0, CHUNK_SAMPLES);
          const packet = new Int16Array(slice);
          onChunkRef.current(packet.buffer);
        }
      };

      source.connect(processor);
      processor.connect(gainZero);
      gainZero.connect(ctx.destination);

      if (routeToSpeakers) {
        source.connect(ctx.destination);
      }

      processorRef.current = processor;
      sourceNodeRef.current = source;
    },
    [],
  );

  const startMicrophone = useCallback(async () => {
    setCaptureError(null);
    stopCapture();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          // Keep noiseSuppression OFF so sirens/alarms/doorbells reach SED!
          noiseSuppression: false,
          autoGainControl: true,
        },
      });
      const ctx = new AudioContext();
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      const source = ctx.createMediaStreamSource(stream);
      micStreamRef.current = stream;
      audioCtxRef.current = ctx;
      attachProcessor(ctx, source, false);
      setIsCapturing(true);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Microphone access failed or was denied.";
      setCaptureError(message);
      stopCapture();
    }
  }, [attachProcessor, stopCapture]);

  const startMediaElement = useCallback(
    async (element: HTMLMediaElement) => {
      setCaptureError(null);
      stopCapture();
      try {
        const ctx = new AudioContext();
        if (ctx.state === "suspended") {
          await ctx.resume();
        }

        let source = mediaSourceCache.get(element);
        if (!source) {
          source = ctx.createMediaElementSource(element);
          mediaSourceCache.set(element, source);
        } else if (source.context !== ctx) {
          // If an earlier AudioContext was closed, captureStream fallback is safer
          const captureFn =
            (element as HTMLMediaElement & { captureStream?: () => MediaStream }).captureStream ||
            (element as HTMLMediaElement & { mozCaptureStream?: () => MediaStream })
              .mozCaptureStream;
          if (captureFn) {
            const mediaStream = captureFn.call(element);
            const streamSource = ctx.createMediaStreamSource(mediaStream);
            audioCtxRef.current = ctx;
            attachProcessor(ctx, streamSource, false);
            setIsCapturing(true);
            return;
          }
          throw new Error("Please reload or pick a file again to rebind audio capture.");
        }

        audioCtxRef.current = ctx;
        attachProcessor(ctx, source, true);
        setIsCapturing(true);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unable to capture audio from media element.";
        setCaptureError(message);
        stopCapture();
      }
    },
    [attachProcessor, stopCapture],
  );

  useEffect(() => {
    return () => stopCapture();
  }, [stopCapture]);

  return {
    isCapturing,
    audioLevel,
    captureError,
    startMicrophone,
    startMediaElement,
    stopCapture,
  };
}

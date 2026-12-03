import { useCallback, useEffect, useRef, useState } from "react";

const TARGET_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 2048; // ~128ms at 16 kHz for low-latency streaming

interface MediaBinding {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
}

// Keep each HTMLMediaElement bound to a single live AudioContext + source node
const mediaSourceCache = new WeakMap<HTMLMediaElement, MediaBinding>();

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

  const captureKindRef = useRef<"mic" | "media" | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const gainZeroRef = useRef<GainNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const sourceNodeRef = useRef<AudioNode | null>(null);
  const pendingRef = useRef<number[]>([]);
  const onChunkRef = useRef(onChunk);
  onChunkRef.current = onChunk;

  const stopCapture = useCallback(() => {
    if (processorRef.current) {
      if (sourceNodeRef.current) {
        try {
          sourceNodeRef.current.disconnect(processorRef.current);
        } catch {
          // Ignore if already disconnected
        }
      }
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
      if (gainZeroRef.current) {
        gainZeroRef.current.disconnect();
        gainZeroRef.current = null;
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
        // Only close the AudioContext when stopping microphone capture; media elements keep their bound AudioContext alive.
        if (
          captureKindRef.current === "mic" &&
          audioCtxRef.current &&
          audioCtxRef.current.state !== "closed"
        ) {
          audioCtxRef.current.close().catch(() => { });
          audioCtxRef.current = null;
        }
        sourceNodeRef.current = null;
        captureKindRef.current = null;
        pendingRef.current = [];
        setAudioLevel(0);
        setIsCapturing(false);
      }, []);

      const attachProcessor = useCallback((ctx: AudioContext, source: AudioNode) => {
        const processor = ctx.createScriptProcessor(2048, 1, 1);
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

        processorRef.current = processor;
        gainZeroRef.current = gainZero;
        sourceNodeRef.current = source;
      }, []);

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
      captureKindRef.current = "mic";
      attachProcessor(ctx, source);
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
          let binding = mediaSourceCache.get(element);
          if (!binding || binding.ctx.state === "closed") {
            const ctx = new AudioContext();
            const source = ctx.createMediaElementSource(element);
            source.connect(ctx.destination);
            binding = { ctx, source };
            mediaSourceCache.set(element, binding);
          }

            if (binding.ctx.state === "suspended") {
              await binding.ctx.resume();
            }

            audioCtxRef.current = binding.ctx;
            captureKindRef.current = "media";
            attachProcessor(binding.ctx, binding.source);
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
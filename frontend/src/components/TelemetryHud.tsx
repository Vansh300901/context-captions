import type { ServerStatus, TelemetryData } from "../types";

interface TelemetryHudProps {
  telemetry: TelemetryData | null;
  serverStatus: ServerStatus;
}

export function TelemetryHud({ telemetry, serverStatus }: TelemetryHudProps) {
  const rawDevice = serverStatus.device.trim();
  const deviceLabel =
    rawDevice.toLowerCase() === "cuda" ? "T4 CUDA" : rawDevice.toUpperCase();

  return (
    <div
      className="tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b px-5 py-2 text-[13px]"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-muted)",
      }}
    >
      <span className="font-medium" style={{ color: "var(--text-muted)" }}>
        Telemetry HUD:
      </span>
      <span style={{ color: "var(--text-secondary)" }}>
        ASR {telemetry ? `${telemetry.asr_ms.toFixed(1)} ms` : "--"}
      </span>
      <span aria-hidden="true" style={{ color: "var(--border-subtle)" }}>
        |
      </span>
      <span style={{ color: "var(--text-secondary)" }}>
        SED {telemetry ? `${telemetry.sed_ms.toFixed(1)} ms` : "--"}
      </span>
      <span aria-hidden="true" style={{ color: "var(--border-subtle)" }}>
        |
      </span>
      <span style={{ color: "var(--text-secondary)" }}>
        SER {telemetry ? `${telemetry.ser_ms.toFixed(1)} ms` : "--"}
      </span>
      <span aria-hidden="true" style={{ color: "var(--border-subtle)" }}>
        |
      </span>
      <span style={{ color: "var(--text-secondary)" }}>
        Total {telemetry ? `${telemetry.total_ms.toFixed(1)} ms` : "--"}
      </span>
      <span aria-hidden="true" style={{ color: "var(--border-subtle)" }}>
        |
      </span>
      <span style={{ color: "var(--text-secondary)" }}>
        RTF {telemetry ? telemetry.rtf.toFixed(3) : "--"} ({deviceLabel})
      </span>
      {telemetry && telemetry.queue_dropped > 0 && (
        <>
          <span aria-hidden="true" style={{ color: "var(--border-subtle)" }}>
            |
          </span>
          <span style={{ color: "var(--text-muted)" }}>
            Dropped {telemetry.queue_dropped}
          </span>
        </>
      )}
    </div>
  );
}

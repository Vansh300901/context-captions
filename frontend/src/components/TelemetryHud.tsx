import type { ServerStatus, TelemetryData } from "../types";

interface TelemetryHudProps {
  telemetry: TelemetryData | null;
  serverStatus: ServerStatus;
}

export function TelemetryHud({ telemetry, serverStatus }: TelemetryHudProps) {
  return (
    <div
      className="tabular-nums flex flex-wrap items-center justify-between gap-3 border-b px-5 py-1.5 text-[13px]"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-secondary)",
      }}
    >
      <div className="flex flex-wrap items-center gap-4">
        <span>
          Device {serverStatus.device.toUpperCase()}
        </span>
        <span>
          ASR {telemetry ? `${telemetry.asr_ms.toFixed(0)} ms` : "--"}
        </span>
        <span>
          SED {telemetry ? `${telemetry.sed_ms.toFixed(0)} ms` : "--"}
        </span>
        <span>
          SER {telemetry ? `${telemetry.ser_ms.toFixed(0)} ms` : "--"}
        </span>
        <span>
          RTF {telemetry ? telemetry.rtf.toFixed(3) : "--"}
        </span>
        <span>
          Dropped {telemetry ? telemetry.queue_dropped : 0}
        </span>
      </div>
      <span className="truncate" style={{ color: "var(--text-muted)" }}>
        {Object.values(serverStatus.models).join(" · ")}
      </span>
    </div>
  );
}

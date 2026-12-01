import type { ServerStatus, TelemetryData } from "../types";

interface TelemetryHudProps {
  telemetry: TelemetryData | null;
  serverStatus: ServerStatus;
}

export function TelemetryHud({ telemetry, serverStatus }: TelemetryHudProps) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-1.5 text-xs font-mono"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-secondary)",
      }}
    >
      <div className="flex flex-wrap items-center gap-4">
        <span>
          <strong>Device:</strong> {serverStatus.device.toUpperCase()}
        </span>
        <span>
          <strong>ASR:</strong> {telemetry ? `${telemetry.asr_ms.toFixed(0)} ms` : "—"}
        </span>
        <span>
          <strong>SED:</strong> {telemetry ? `${telemetry.sed_ms.toFixed(0)} ms` : "—"}
        </span>
        <span>
          <strong>SER:</strong> {telemetry ? `${telemetry.ser_ms.toFixed(0)} ms` : "—"}
        </span>
        <span>
          <strong>Total:</strong> {telemetry ? `${telemetry.total_ms.toFixed(0)} ms` : "—"}
        </span>
        <span>
          <strong>RTF:</strong> {telemetry ? telemetry.rtf.toFixed(3) : "—"}
        </span>
        <span>
          <strong>Dropped:</strong> {telemetry ? telemetry.queue_dropped : 0}
        </span>
      </div>
      <span className="truncate opacity-75">
        {Object.values(serverStatus.models).join(" · ")}
      </span>
    </div>
  );
}

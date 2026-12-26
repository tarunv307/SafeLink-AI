import React from "react";
import { AlertTriangle, Cpu, Network, Shield } from "lucide-react";

export const DocsPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
          Engineering Documentation &amp; Limitations
        </p>
        <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
          About SafeLink AI
        </h1>
      </div>

      <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--alert-text)]" />
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--alert-text)]">
              Safety Limitations &amp; Experimental Prototype Disclaimer
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              SafeLink AI is an academic/experimental IoT &amp; AI prototype. It is{" "}
              <strong>not</strong> certified as an automotive airbag sensor, medical alert device,
              or public emergency dispatch system, and does not automatically contact emergency
              services. AI motion classifications are strictly advisory and cannot guarantee crash
              certainty.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="surface-panel rounded-2xl p-6">
          <Cpu className="h-5 w-5 text-[var(--accent-text)]" />
          <h2 className="font-display mt-3 text-lg font-bold text-[var(--text-primary)]">
            Hardware Architecture
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            The Accident Node runs on an ESP32 DevKit V1 wired to an MPU6050 (I2C GPIO 21/22),
            NEO-6M GPS (UART2 GPIO 16/17), RA-02 433 MHz LoRa transceiver (VSPI 18/19/23/5 + RST 14
            + DIO0 34), L298N motor driver powering 4 DC motors, a debounced manual SOS button
            (GPIO 35 with external 10kΩ pull-up), and an active buzzer (GPIO 27).
          </p>
        </div>

        <div className="surface-panel rounded-2xl p-6">
          <Network className="h-5 w-5 text-[var(--accent-text)]" />
          <h2 className="font-display mt-3 text-lg font-bold text-[var(--text-primary)]">
            Communication Workflow
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            Packets use a fixed 56-byte <code className="font-mono">SafeLinkPacket</code> binary
            frame protected by CRC16-CCITT at 433 MHz (SF7, BW 125 kHz, Sync 0x34). The Gateway
            validates checksums, deduplicates <code className="font-mono">(device_id, msg_id)</code>{" "}
            pairs, appends SX1278 RSSI/SNR telemetry, and forwards over authenticated HTTPS to
            FastAPI.
          </p>
        </div>

        <div className="surface-panel rounded-2xl p-6">
          <Shield className="h-5 w-5 text-[var(--success-text)]" />
          <h2 className="font-display mt-3 text-lg font-bold text-[var(--text-primary)]">
            Software &amp; Cloud Security
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            FastAPI validates Pydantic schemas, enforces timestamp bounds and sliding-window rate
            limits, verifies <code className="font-mono">X-Device-Key</code> with constant-time
            comparison, and writes to Firebase Realtime Database using Admin SDK credentials never
            exposed to the browser.
          </p>
        </div>

        <div className="surface-panel rounded-2xl p-6">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Project Team &amp; Ownership
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            Built across Embedded Firmware, LoRa RF Communications, FastAPI &amp; Firebase Cloud
            Engineering, AI Motion Classification, and 3D Web Visualization. See{" "}
            <code className="font-mono">docs/</code> in the repository for full wiring tables,
            OpenAPI references, and testing reports.
          </p>
        </div>
      </div>
    </div>
  );
};

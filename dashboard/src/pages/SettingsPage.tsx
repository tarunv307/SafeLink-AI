import React, { useState } from "react";
import { CheckCircle2, Lock, Moon, Radio, Server, Sun } from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";
import { useTheme } from "../hooks/useTheme";
import {
  clearOperatorSession,
  getSessionOperatorKey,
  hasOperatorCredentials,
  safelinkApi,
  setSessionBearerToken,
  setSessionOperatorKey,
} from "../services/api";

export const SettingsPage: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const [deviceId, setDeviceId] = useState(
    () => window.localStorage.getItem("safelink-device-id") || "SL-NODE-01"
  );
  const [gatewayId, setGatewayId] = useState(
    () => window.localStorage.getItem("safelink-gateway-id") || "SL-GW-01"
  );
  const [operatorKeyInput, setOperatorKeyInput] = useState(() => getSessionOperatorKey());
  const [bearerInput, setBearerInput] = useState("");
  const [authSavedMsg, setAuthSavedMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [healthStatus, setHealthStatus] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    window.localStorage.setItem("safelink-device-id", deviceId.trim());
    window.localStorage.setItem("safelink-gateway-id", gatewayId.trim());
    setSavedMsg("Preferences saved locally.");
  };

  const handleTestBackend = async () => {
    try {
      const h = await safelinkApi.getHealth();
      setHealthStatus(
        `OK (${h.storage_mode}, firebase_connected=${String(h.firebase_connected)})`
      );
    } catch (err) {
      setHealthStatus(`Error: ${err instanceof Error ? err.message : "Unreachable"}`);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
          Platform Preferences &amp; Hardware Readiness
        </p>
        <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
          Settings
        </h1>
      </div>

      {/* Theme Selection */}
      <div className="surface-panel rounded-2xl p-6">
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
          Appearance Theme
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Switch between high-contrast Light Dashboard and Deep Navy Dark Command mode.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setTheme("light")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              theme === "light"
                ? "btn-primary"
                : "border border-[var(--border-subtle)] text-[var(--text-primary)]"
            }`}
          >
            <Sun className="h-4 w-4" /> Light Theme
          </button>
          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              theme === "dark"
                ? "btn-primary"
                : "border border-[var(--border-subtle)] text-[var(--text-primary)]"
            }`}
          >
            <Moon className="h-4 w-4" /> Dark Theme
          </button>
        </div>
      </div>

      {/* Device Configuration */}
      <form onSubmit={handleSave} className="surface-panel space-y-4 rounded-2xl p-6">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-[var(--accent-text)]" />
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Device &amp; Gateway Identifiers
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cfg-device" className="block text-xs font-medium text-[var(--text-muted)]">
              Rover Device ID
            </label>
            <input
              id="cfg-device"
              type="text"
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="cfg-gw" className="block text-xs font-medium text-[var(--text-muted)]">
              LoRa Gateway ID
            </label>
            <input
              id="cfg-gw"
              type="text"
              value={gatewayId}
              onChange={(e) => setGatewayId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
            />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold">
            Save Preferences
          </button>
          {savedMsg && (
            <span className="inline-flex items-center gap-1 text-xs text-[var(--success-text)]">
              <CheckCircle2 className="h-4 w-4" /> {savedMsg}
            </span>
          )}
        </div>
      </form>

      {/* Operator Authentication (Runtime Session Storage Only) */}
      <div className="surface-panel space-y-4 rounded-2xl p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[var(--accent-text)]" />
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Operator Authentication (Session Only)
            </h2>
          </div>
          <StatusBadge label={hasOperatorCredentials() ? "ONLINE" : "UNKNOWN"} />
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Required when backend runs in production or with{" "}
          <code className="font-mono">SAFELINK_REQUIRE_OPERATOR_AUTH=true</code>. Credentials are
          kept only in browser <code className="font-mono">sessionStorage</code> and never bundled
          into the frontend build.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cfg-opkey" className="block text-xs font-medium text-[var(--text-muted)]">
              Operator API Key (X-Operator-Key)
            </label>
            <input
              id="cfg-opkey"
              type="password"
              autoComplete="off"
              value={operatorKeyInput}
              onChange={(e) => setOperatorKeyInput(e.target.value)}
              placeholder="Enter operator key at runtime"
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="cfg-bearer" className="block text-xs font-medium text-[var(--text-muted)]">
              Firebase ID Token (Bearer, optional)
            </label>
            <input
              id="cfg-bearer"
              type="password"
              autoComplete="off"
              value={bearerInput}
              onChange={(e) => setBearerInput(e.target.value)}
              placeholder="Paste Firebase ID token"
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSessionOperatorKey(operatorKeyInput);
              setSessionBearerToken(bearerInput);
              setAuthSavedMsg("Session credentials saved (cleared when tab closes).");
            }}
            className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
          >
            Save Session Credentials
          </button>
          <button
            type="button"
            onClick={() => {
              clearOperatorSession();
              setOperatorKeyInput("");
              setBearerInput("");
              setAuthSavedMsg("Session credentials cleared.");
            }}
            className="surface-panel rounded-xl px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
          >
            Clear Session
          </button>
          {authSavedMsg && (
            <span className="font-mono text-xs text-[var(--success-text)]">{authSavedMsg}</span>
          )}
        </div>
      </div>

      {/* Connection Settings */}
      <div className="surface-panel space-y-4 rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-[var(--accent-text)]" />
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Backend &amp; Firebase Readiness
            </h2>
          </div>
          <StatusBadge label="OFFLINE" />
        </div>
        <div className="space-y-1 font-mono text-xs text-[var(--text-muted)]">
          <div>Configured API Base: {safelinkApi.baseUrl}</div>
          <div>
            Firebase Client SDK:{" "}
            {import.meta.env.VITE_ENABLE_FIREBASE_CLIENT === "true"
              ? "ENABLED"
              : "DISABLED (REST + SSE mode)"}
          </div>
          <div className="text-[11px]">
            Note: Device API keys and Firebase Admin credentials are kept exclusively on the backend.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleTestBackend()}
            className="surface-panel rounded-xl px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-soft-border)]"
          >
            Test Backend Connection
          </button>
          {healthStatus && (
            <span className="font-mono text-xs text-[var(--accent-text)]">{healthStatus}</span>
          )}
        </div>
      </div>
    </div>
  );
};

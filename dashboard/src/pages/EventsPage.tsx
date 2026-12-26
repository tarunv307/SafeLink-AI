import React, { useState } from "react";
import { CheckCircle2, FlaskConical, ShieldAlert } from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";
import { useSafeLinkData } from "../hooks/useSafeLinkData";
import { safelinkApi } from "../services/api";
import type { DataOrigin, SafeLinkEvent } from "../types/safelink";

export const EventsPage: React.FC = () => {
  const { events, refresh } = useSafeLinkData(5000);
  const [filterOrigin, setFilterOrigin] = useState<DataOrigin | "ALL">("ALL");
  const [selectedEvent, setSelectedEvent] = useState<SafeLinkEvent | null>(null);
  const [operatorName, setOperatorName] = useState("Operator-1");
  const [testNotes, setTestNotes] = useState("Controlled dashboard bench test");
  const [testLat, setTestLat] = useState("");
  const [testLng, setTestLng] = useState("");
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const filtered =
    filterOrigin === "ALL" ? events : events.filter((e) => e.data_origin === filterOrigin);

  const handleCreateTestEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setActionMsg(null);
    try {
      const lat = testLat.trim() ? Number(testLat) : null;
      const lng = testLng.trim() ? Number(testLng) : null;
      const created = await safelinkApi.createTestEvent({
        device_id: "SL-TEST-NODE",
        event_type: "MANUAL_TEST",
        latitude: Number.isFinite(lat) ? lat : null,
        longitude: Number.isFinite(lng) ? lng : null,
        notes: testNotes || "Controlled test event",
      });
      setSelectedEvent(created);
      setActionMsg(`Created clearly labeled TEST event ${created.event_id}.`);
      await refresh();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Failed to create test event");
    } finally {
      setBusy(false);
    }
  };

  const handleAcknowledge = async (eventId: string) => {
    setBusy(true);
    setActionMsg(null);
    try {
      const updated = await safelinkApi.acknowledgeEvent(eventId, {
        acknowledged_by: operatorName.trim() || "Operator",
      });
      setSelectedEvent(updated);
      setActionMsg(`Acknowledged ${eventId}.`);
      await refresh();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Failed to acknowledge event");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
            Incident Log &amp; Controlled Verification
          </p>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            Emergency Events
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["ALL", "LIVE", "TEST", "SIMULATED"] as const).map((origin) => (
            <button
              key={origin}
              type="button"
              onClick={() => setFilterOrigin(origin)}
              className={`rounded-xl px-3 py-1.5 font-mono text-xs font-semibold transition ${
                filterOrigin === origin
                  ? "btn-primary"
                  : "surface-panel text-[var(--text-muted)]"
              }`}
            >
              {origin}
            </button>
          ))}
        </div>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] px-4 py-3 font-mono text-xs text-[var(--accent-strong)]">
          {actionMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-panel rounded-2xl p-5 lg:col-span-8">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Event History
          </h2>
          {filtered.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-[var(--border-subtle)] p-10 text-center">
              <ShieldAlert className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              <p className="mt-2 font-mono text-sm font-semibold text-[var(--text-primary)]">
                NO VERIFIED EVENTS
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Real hardware alerts appear as LIVE DATA. Use the Test Event panel to verify the
                pipeline safely.
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] font-mono uppercase text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2 pr-3">Event ID</th>
                    <th className="py-2 pr-3">Device</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Origin</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-primary)]">
                  {filtered.map((evt) => (
                    <tr key={evt.event_id} className="hover:bg-[var(--accent-soft-bg)]">
                      <td className="py-3 pr-3 font-mono font-semibold">{evt.event_id}</td>
                      <td className="py-3 pr-3 font-mono">{evt.device_id}</td>
                      <td className="py-3 pr-3">{evt.event_type}</td>
                      <td className="py-3 pr-3">
                        <StatusBadge label={evt.data_origin} />
                      </td>
                      <td className="py-3 pr-3">
                        <StatusBadge label={evt.verification_status} />
                      </td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedEvent(evt)}
                          className="font-semibold text-[var(--accent-text)] hover:underline"
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-6 lg:col-span-4">
          {selectedEvent && (
            <div className="surface-panel space-y-3 rounded-2xl border-[var(--accent-soft-border)] p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  {selectedEvent.event_id}
                </h3>
                <StatusBadge label={selectedEvent.data_origin} />
              </div>
              <div className="space-y-1 font-mono text-xs text-[var(--text-muted)]">
                <div>Device: {selectedEvent.device_id}</div>
                <div>Classification: {selectedEvent.event_type}</div>
                <div>Comm: {selectedEvent.communication_status}</div>
                <div>Status: {selectedEvent.verification_status}</div>
                <div>Time: {new Date(selectedEvent.timestamp).toLocaleString()}</div>
                <div>
                  GPS:{" "}
                  {selectedEvent.gps.valid
                    ? `${selectedEvent.gps.latitude?.toFixed(5)}, ${selectedEvent.gps.longitude?.toFixed(5)}`
                    : "INVALID / NO FIX"}
                </div>
                {selectedEvent.ai_assessment && (
                  <div className="pt-1 font-semibold text-[var(--accent-strong)]">
                    AI Advisory: {selectedEvent.ai_assessment.classification}
                  </div>
                )}
                {selectedEvent.notes && <div>Notes: {selectedEvent.notes}</div>}
              </div>

              {selectedEvent.verification_status !== "ACKNOWLEDGED" && (
                <div className="space-y-2 pt-2">
                  <input
                    type="text"
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="Operator ID"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAcknowledge(selectedEvent.event_id)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Acknowledge Event
                  </button>
                </div>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => void handleCreateTestEvent(e)}
            className="surface-panel space-y-3 rounded-2xl p-5"
          >
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-[var(--accent-text)]" />
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Create Test Event (TEST DATA)
              </h2>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Explicitly tagged <code className="font-mono text-[var(--accent-text)]">TEST</code>.
              Does not contact real emergency services.
            </p>
            <div>
              <label htmlFor="test-notes" className="block text-xs text-[var(--text-muted)]">
                Notes
              </label>
              <input
                id="test-notes"
                type="text"
                value={testNotes}
                onChange={(e) => setTestNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="test-lat" className="block text-xs text-[var(--text-muted)]">
                  Optional Lat
                </label>
                <input
                  id="test-lat"
                  type="text"
                  placeholder="e.g. 12.9716"
                  value={testLat}
                  onChange={(e) => setTestLat(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="test-lng" className="block text-xs text-[var(--text-muted)]">
                  Optional Lng
                </label>
                <input
                  id="test-lng"
                  type="text"
                  placeholder="e.g. 77.5946"
                  value={testLng}
                  onChange={(e) => setTestLng(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="btn-primary w-full rounded-xl px-4 py-2.5 text-xs font-semibold transition disabled:opacity-50"
            >
              Trigger Controlled Test Event
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

import React, { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  Bell,
  Cpu,
  MapPin,
  Radio,
  ShieldCheck,
  Wifi,
} from "lucide-react";
import { HARDWARE_COMPONENTS } from "../components/HardwareCatalog";

const HeroCityScene = lazy(() =>
  import("../three/HeroCityScene").then((m) => ({ default: m.HeroCityScene }))
);

export const LandingPage: React.FC = () => {
  const [contactSent, setContactSent] = useState(false);
  const [contactForm, setContactForm] = useState({ name: "", email: "", message: "" });

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.email.trim()) return;
    setContactSent(true);
  };

  return (
    <div className="space-y-20 pb-16">
      {/* 1. FULL INTERACTIVE 3D SMART CITY HERO */}
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:pt-10">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="space-y-6 lg:col-span-5"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] px-3 py-1 font-mono text-xs font-medium text-[var(--accent-text)]">
              <Radio className="h-3.5 w-3.5" />
              ESP32 · LoRa 433 MHz · AI IMU Telemetry
            </span>
            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-[var(--text-primary)] sm:text-5xl">
              Intelligent Detection.{" "}
              <span className="text-[var(--accent-text)]">Connected Response.</span> Safer
              Communities.
            </h1>
            <p className="text-base leading-relaxed text-[var(--text-muted)]">
              Explore the interactive 3D SafeLink smart-city corridor, inspect the rover&apos;s
              cutaway electronics bay, and monitor real ESP32 + LoRa + NEO-6M telemetry from a
              single platform.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/city"
                className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition"
              >
                Open 3D Smart City
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/dashboard"
                className="surface-panel inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-soft-border)]"
              >
                Explore Dashboard
              </Link>
              <Link
                to="/hardware"
                className="surface-panel inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-soft-border)]"
              >
                View Technology
              </Link>
            </div>
          </motion.div>

          <div className="h-[440px] sm:h-[520px] lg:col-span-7 lg:h-[560px]">
            <Suspense
              fallback={
                <div className="flex h-full w-full items-center justify-center rounded-2xl border border-[var(--accent-soft-border)] bg-[#071426] font-mono text-sm text-[#70E8FF]">
                  Initializing 3D Smart City Environment...
                </div>
              }
            >
              <HeroCityScene />
            </Suspense>
          </div>
        </div>
      </section>

      {/* 2. ABOUT SAFELINK AI & 3. PROBLEM / 4. SOLUTION */}
      <section id="about" className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="surface-panel rounded-2xl p-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
              About SafeLink AI
            </p>
            <h2 className="font-display mt-2 text-xl font-bold text-[var(--text-primary)]">
              End-to-End IoT Safety Stack
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
              Designed as a full-stack embedded and cloud prototype, SafeLink AI pairs a 4-wheel
              ESP32 rover with a LoRa gateway, FastAPI ingestion service, Firebase Realtime
              Database, and interactive 3D operator platform.
            </p>
          </div>
          <div className="surface-panel rounded-2xl p-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--alert-text)]">
              Problem Statement
            </p>
            <h2 className="font-display mt-2 text-xl font-bold text-[var(--text-primary)]">
              Delayed Dead-Zone Alerts
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
              Roadside incidents in low-cellular corridors often go unreported during critical first
              minutes, while naive threshold alarms generate false positives on rough terrain.
            </p>
          </div>
          <div className="surface-panel rounded-2xl p-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--success-text)]">
              Our Solution
            </p>
            <h2 className="font-display mt-2 text-xl font-bold text-[var(--text-primary)]">
              LoRa + AI Verification
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
              Sub-GHz 433 MHz LoRa transmits CRC-verified GPS + IMU packets to a Wi-Fi gateway,
              where FastAPI deduplicates events and an AI classifier flags anomalous kinematics.
            </p>
          </div>
        </div>
      </section>

      {/* 5. HOW IT WORKS */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
            How It Works
          </p>
          <h2 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            Four-Stage Telemetry Pipeline
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "01",
              title: "Edge Sensing",
              desc: "MPU6050 samples 6-axis motion while NEO-6M acquires validated NMEA coordinates.",
              icon: Activity,
            },
            {
              step: "02",
              title: "Local Safety Action",
              desc: "On impact, rollover, or manual SOS press, L298N halts all 4 motors and sounds the buzzer.",
              icon: Bell,
            },
            {
              step: "03",
              title: "433 MHz LoRa Link",
              desc: "RA-02 transmits a 56-byte CRC16-protected SafeLinkPacket to the gateway node.",
              icon: Radio,
            },
            {
              step: "04",
              title: "Cloud & 3D Ops",
              desc: "FastAPI authenticates, deduplicates, scores with AI, stores in Firebase, and updates the UI.",
              icon: Wifi,
            },
          ].map(({ step, title, desc, icon: Icon }) => (
            <div key={step} className="surface-panel rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[var(--accent-text)]">
                  {step}
                </span>
                <Icon className="h-5 w-5 text-[var(--accent-text)]" />
              </div>
              <h3 className="font-display mt-4 text-lg font-semibold text-[var(--text-primary)]">
                {title}
              </h3>
              <p className="mt-2 text-sm text-[var(--text-muted)]">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. SYSTEM ARCHITECTURE */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="surface-panel grid items-center gap-8 overflow-hidden rounded-2xl p-6 lg:grid-cols-12 lg:p-8">
          <div className="space-y-4 lg:col-span-5">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
              System Architecture
            </p>
            <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Decoupled Edge, Gateway &amp; Cloud Tiers
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-muted)]">
              Hardware acquisition stays strictly isolated on ESP32 firmware, gateway packets are
              authenticated via{" "}
              <code className="font-mono text-[var(--accent-strong)]">X-Device-Key</code>, and AI
              inference executes independently inside FastAPI without modifying raw telemetry.
            </p>
            <Link
              to="/docs"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-text)] hover:underline"
            >
              Read full architecture docs <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="lg:col-span-7">
            <img
              src="/assets/images/architecture.webp"
              alt="SafeLink AI LoRa-to-Cloud Architecture"
              className="w-full rounded-xl border border-[var(--accent-soft-border)] object-cover"
              loading="lazy"
            />
          </div>
        </div>
      </section>

      {/* 7. HARDWARE COMPONENTS */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
              Hardware Platform
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
              Real Prototype Components
            </h2>
          </div>
          <Link
            to="/hardware"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-text)] hover:underline"
          >
            Open 3D Cutaway Explorer <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HARDWARE_COMPONENTS.map((comp) => (
            <Link
              key={comp.id}
              to={`/hardware?part=${comp.id}`}
              className="surface-panel group rounded-2xl p-5 transition hover:border-[var(--accent-soft-border)]"
            >
              <Cpu className="h-5 w-5 text-[var(--accent-text)]" />
              <h3 className="font-display mt-3 text-base font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                {comp.name}
              </h3>
              <p className="font-mono text-xs text-[var(--text-muted)]">{comp.model}</p>
              <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[var(--text-muted)]">
                {comp.purpose}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* 8. TECH STACK & 9. KEY FEATURES */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-panel rounded-2xl p-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
              Technology Stack
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)]">
              Production-Oriented Tooling
            </h2>
            <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
              {[
                ["Firmware", "ESP32 Arduino C++ / PlatformIO"],
                ["RF Link", "SX1278 RA-02 433 MHz LoRa"],
                ["Backend", "Python FastAPI + Pydantic v2"],
                ["Database", "Firebase Realtime Database"],
                ["3D Engine", "Three.js + React Three Fiber"],
                ["AI / ML", "scikit-learn IMU Classifier"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-[var(--border-subtle)] p-3">
                  <div className="font-mono text-[11px] font-semibold uppercase text-[var(--accent-text)]">
                    {k}
                  </div>
                  <div className="mt-1 font-medium text-[var(--text-primary)]">{v}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-panel rounded-2xl p-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--success-text)]">
              Key Engineering Features
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)]">
              Honest Telemetry by Design
            </h2>
            <ul className="mt-5 space-y-3 text-sm text-[var(--text-muted)]">
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success-text)]" />
                Explicit provenance tags: LIVE DATA, TEST DATA, SIMULATED DATA, and OFFLINE.
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success-text)]" />
                CRC16-CCITT LoRa packet integrity + gateway &amp; backend `(device_id, msg_id)`
                deduplication.
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success-text)]" />
                GPS coordinate validation before rendering markers on OpenStreetMap.
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success-text)]" />
                Rate-limited, key-authenticated API with Firebase security rules blocking public
                writes.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 10. EMERGENCY RESPONSE WORKFLOW */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="surface-panel rounded-2xl p-6 sm:p-8">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
            Emergency Response Workflow
          </p>
          <h2 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)]">
            From Impact Event to Operator Acknowledgement
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-5">
            {[
              "1. Impact / Rollover / Button Press",
              "2. Motors Halted + Buzzer Active",
              "3. LoRa Packet Sent (2x Redundancy)",
              "4. AI Advisory + DB Persistence",
              "5. Map Pin + Operator Ack",
            ].map((step) => (
              <div
                key={step}
                className="flex items-center gap-2 rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] p-3 text-xs font-medium text-[var(--text-primary)]"
              >
                <MapPin className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
                <span>{step}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 11. PROJECT TEAM & 12. CONTACT */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="surface-panel rounded-2xl p-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
              Project Team
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)]">
              Multidisciplinary Engineering
            </h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {[
                ["Embedded & LoRa", "ESP32 Firmware, RA-02 RF & Sensor Integration"],
                ["Backend & Cloud", "FastAPI, Firebase RTDB Rules & Security"],
                ["3D & Frontend", "React Three Fiber, GLB Assets & Leaflet Ops"],
                ["AI & Verification", "IMU Kinematic Classifier & End-to-End QA"],
              ].map(([role, scope]) => (
                <div key={role} className="rounded-xl border border-[var(--border-subtle)] p-4">
                  <div className="font-display font-semibold text-[var(--text-primary)]">
                    {role}
                  </div>
                  <div className="mt-1 text-xs text-[var(--text-muted)]">{scope}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-panel rounded-2xl p-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
              Contact
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)]">
              Connect With SafeLink AI
            </h2>
            {contactSent ? (
              <div className="mt-4 rounded-xl border border-teal-500/40 bg-teal-500/10 p-4 text-sm text-[var(--success-text)]">
                Message captured locally in this prototype UI. No external email service is wired yet.
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-medium text-[var(--text-muted)]">
                    Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={contactForm.name}
                    onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-solid)]"
                    placeholder="Your name"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-medium text-[var(--text-muted)]">
                    Email
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={contactForm.email}
                    onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-solid)]"
                    placeholder="you@example.com"
                  />
                </div>
                <div>
                  <label htmlFor="contact-msg" className="block text-xs font-medium text-[var(--text-muted)]">
                    Message
                  </label>
                  <textarea
                    id="contact-msg"
                    rows={3}
                    value={contactForm.message}
                    onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-solid)]"
                    placeholder="Hardware integration or deployment inquiry"
                  />
                </div>
                <button
                  type="submit"
                  className="btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold transition"
                >
                  Send Inquiry
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

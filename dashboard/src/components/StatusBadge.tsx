import React from "react";
import type { DataOrigin, VerificationStatus } from "../types/safelink";

const BADGE_STYLES: Record<string, string> = {
  LIVE: "bg-teal-500/15 text-teal-700 border-teal-600/35 dark:bg-[#16C7C2]/15 dark:text-[#16C7C2] dark:border-[#16C7C2]/40",
  ONLINE: "bg-teal-500/15 text-teal-700 border-teal-600/35 dark:bg-[#16C7C2]/15 dark:text-[#16C7C2] dark:border-[#16C7C2]/40",
  TEST: "bg-sky-500/15 text-sky-700 border-sky-600/35 dark:bg-[#00D9FF]/15 dark:text-[#00D9FF] dark:border-[#00D9FF]/40",
  TEST_EVENT: "bg-sky-500/15 text-sky-700 border-sky-600/35 dark:bg-[#00D9FF]/15 dark:text-[#00D9FF] dark:border-[#00D9FF]/40",
  SIMULATED: "bg-amber-500/15 text-amber-800 border-amber-600/35 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/40",
  OFFLINE: "bg-slate-500/15 text-slate-700 border-slate-400/40 dark:bg-slate-500/15 dark:text-[#A8B5C7] dark:border-slate-500/35",
  UNKNOWN: "bg-slate-400/15 text-slate-700 border-slate-400/45 dark:bg-slate-600/20 dark:text-slate-300 dark:border-slate-500/40",
  DEVICE_OFFLINE: "bg-slate-500/15 text-slate-700 border-slate-400/40 dark:bg-slate-500/15 dark:text-[#A8B5C7] dark:border-slate-500/35",
  UNVERIFIED: "bg-red-500/15 text-red-700 border-red-600/35 dark:bg-[#FF4757]/15 dark:text-[#FF4757] dark:border-[#FF4757]/40",
  ACKNOWLEDGED: "bg-emerald-500/15 text-emerald-700 border-emerald-600/35 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/40",
};

interface StatusBadgeProps {
  label: DataOrigin | VerificationStatus | "ONLINE" | "OFFLINE" | "DEVICE OFFLINE" | string;
  pulse?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ label, pulse }) => {
  const key = label.replace(/\s+/g, "_").toUpperCase();
  const style = BADGE_STYLES[key] || BADGE_STYLES.OFFLINE;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider uppercase ${style}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full bg-current ${pulse ? "animate-pulse" : ""}`}
      />
      {label}
    </span>
  );
};

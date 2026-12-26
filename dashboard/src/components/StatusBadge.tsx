import React from "react";
import type { DataOrigin, VerificationStatus } from "../types/safelink";

const BADGE_STYLES: Record<string, string> = {
  LIVE: "bg-[#16C7C2]/15 text-[#16C7C2] border-[#16C7C2]/40",
  ONLINE: "bg-[#16C7C2]/15 text-[#16C7C2] border-[#16C7C2]/40",
  TEST: "bg-[#00D9FF]/15 text-[#00D9FF] border-[#00D9FF]/40",
  TEST_EVENT: "bg-[#00D9FF]/15 text-[#00D9FF] border-[#00D9FF]/40",
  SIMULATED: "bg-amber-500/15 text-amber-400 border-amber-500/40",
  OFFLINE: "bg-slate-500/15 text-[#A8B5C7] border-slate-500/35",
  DEVICE_OFFLINE: "bg-slate-500/15 text-[#A8B5C7] border-slate-500/35",
  UNVERIFIED: "bg-[#FF4757]/15 text-[#FF4757] border-[#FF4757]/40",
  ACKNOWLEDGED: "bg-emerald-500/15 text-emerald-400 border-emerald-500/40",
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

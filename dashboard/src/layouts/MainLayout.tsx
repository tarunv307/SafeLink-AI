import React, { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  Activity,
  BookOpen,
  Building2,
  Cpu,
  MapPin,
  Menu,
  Moon,
  Radio,
  Settings,
  ShieldAlert,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "../hooks/useTheme";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: Radio },
  { to: "/city", label: "3D City", icon: Building2 },
  { to: "/dashboard", label: "Dashboard", icon: Activity },
  { to: "/map", label: "Live Map", icon: MapPin },
  { to: "/hardware", label: "Rover", icon: Cpu },
  { to: "/events", label: "Alerts", icon: ShieldAlert },
  { to: "/network", label: "Network", icon: Radio },
  { to: "/docs", label: "Arch", icon: BookOpen },
  { to: "/settings", label: "Settings", icon: Settings },
];

export const MainLayout: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <NavLink to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--accent-soft-border)] bg-[var(--bg-elevated)] text-[var(--accent-text)]">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-base font-bold tracking-tight text-[var(--text-primary)]">
                SafeLink <span className="text-[var(--accent-text)]">AI</span>
              </span>
              <p className="hidden text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)] sm:block">
                Experimental Emergency Telemetry
              </p>
            </div>
          </NavLink>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-[var(--accent-soft-bg)] text-[var(--accent-text)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--accent-soft-bg)] hover:text-[var(--text-primary)]"
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              className="surface-panel flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-soft-border)] hover:text-[var(--accent-text)]"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span className="hidden sm:inline">{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="surface-panel flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            className="border-t border-[var(--border-subtle)] px-4 py-3 lg:hidden"
            aria-label="Mobile navigation"
          >
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive
                        ? "bg-[var(--accent-soft-bg)] text-[var(--accent-text)]"
                        : "text-[var(--text-muted)] hover:bg-[var(--accent-soft-bg)]"
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-[var(--border-subtle)] py-6 text-xs text-[var(--text-muted)]">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            <strong className="text-[var(--text-primary)]">SafeLink AI</strong> — Intelligent
            Detection. Connected Response. Safer Communities.
          </p>
          <p className="font-mono text-[11px]">
            Experimental IoT/AI prototype · Not a certified medical or emergency dispatch system
          </p>
        </div>
      </footer>
    </div>
  );
};

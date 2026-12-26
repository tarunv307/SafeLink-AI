import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import App from "./App";

// Mock Three.js heavy WebGL components in jsdom
vi.mock("./three/HeroCityScene", () => ({
  HeroCityScene: () => <div data-testid="hero-3d-mock">Hero 3D Scene</div>,
}));
vi.mock("./three/RoverExplorerScene", () => ({
  RoverExplorerScene: () => <div data-testid="rover-3d-mock">Rover 3D Scene</div>,
}));
vi.mock("./three/NetworkTopologyScene", () => ({
  NetworkTopologyScene: () => <div data-testid="network-3d-mock">Network 3D Scene</div>,
}));
vi.mock("./three/SmartCitySimulator", () => ({
  SmartCitySimulator: () => <div data-testid="smart-city-mock">Smart City 3D Scene</div>,
}));
vi.mock("./components/map/Hybrid3DMap", () => ({
  Hybrid3DMap: () => <div data-testid="hybrid-3d-map-mock">Hybrid 3D MapLibre Scene</div>,
}));

describe("SafeLink AI Dashboard & Navigation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders landing page with brand heading and primary CTAs", async () => {
    window.history.pushState({}, "", "/");
    render(<App />);
    expect(
      screen.getByRole("heading", { name: /Intelligent Detection\./i })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Explore Dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View Technology/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("hero-3d-mock")).toBeInTheDocument();
    });
  });

  it("shows DEVICE OFFLINE and NO VERIFIED EVENTS when backend returns empty state", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = String(input);
      let payload: unknown = [];
      if (url.endsWith("/health")) {
        payload = {
          status: "ok",
          environment: "test",
          storage_mode: "local",
          firebase_connected: false,
          ai_model_status: "READY",
          timestamp: new Date().toISOString(),
          uptime_seconds: 12,
        };
      } else if (url.endsWith("/network/status")) {
        payload = {
          node_status: "OFFLINE",
          gateway_status: "OFFLINE",
          backend_status: "ONLINE",
          database_status: "LOCAL_STORE",
          total_packets_observed: 0,
          duplicates_prevented: 0,
        };
      }
      return Promise.resolve(
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    });

    window.history.pushState({}, "", "/dashboard");
    render(<App />);

    await waitFor(() => {
      expect(screen.getAllByText(/DEVICE OFFLINE/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/NO VERIFIED EVENTS/i)).toBeInTheDocument();
      expect(screen.getByText(/Telemetry Unavailable/i)).toBeInTheDocument();
    });
  });

  it("renders error banner cleanly when backend is unreachable", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Network down"));
    window.history.pushState({}, "", "/dashboard");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Backend connection error: Network down/i)).toBeInTheDocument();
    });
  });

  it("renders all 8 hardware modules on Hardware page", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    window.history.pushState({}, "", "/hardware");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Hardware Monitoring/i })).toBeInTheDocument();
      expect(screen.getByText(/All 8 Hardware Modules/i)).toBeInTheDocument();
      expect(screen.getByText(/MPU6050 6-Axis IMU/i)).toBeInTheDocument();
      expect(screen.getByText(/NEO-6M GPS Module/i)).toBeInTheDocument();
    });
  });

  it("renders Live GPS Map telemetry strip and theme toggle cleanly", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    window.history.pushState({}, "", "/map");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Live GPS Map/i })).toBeInTheDocument();
      expect(screen.getByText(/NO VALID LIVE GPS COORDINATES/i)).toBeInTheDocument();
      expect(screen.getByTestId("hybrid-3d-map-mock")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /3D Hybrid/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /2D Leaflet/i })).toBeInTheDocument();
    });
  });

  it("renders 3D Smart City simulation controls labeled SIMULATED", async () => {
    window.history.pushState({}, "", "/city");
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /3D Smart City World/i })).toBeInTheDocument();
      expect(screen.getByTestId("smart-city-mock")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Emergency Stop/i })).toBeInTheDocument();
      expect(screen.getAllByText(/SIMULATED/i).length).toBeGreaterThan(0);
    });
  });

  it("reports UNKNOWN instead of assumed CONNECTED/READY when telemetry omits hardware fields", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = String(input);
      let payload: unknown = [];
      if (url.endsWith("/devices")) {
        payload = [
          {
            device_id: "SL-PARTIAL-01",
            status: "ONLINE",
            data_origin: "LIVE",
            last_seen: new Date().toISOString(),
            hardware: {},
          },
        ];
      }
      return Promise.resolve(
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    });
    window.history.pushState({}, "", "/hardware");
    render(<App />);

    await waitFor(() => {
      expect(screen.getAllByText("UNKNOWN").length).toBeGreaterThan(0);
      expect(screen.queryByText("CONNECTED")).not.toBeInTheDocument();
      expect(screen.queryByText("STANDBY")).not.toBeInTheDocument();
      expect(screen.queryByText("READY")).not.toBeInTheDocument();
    });
  });
});

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hybrid3DMap } from "./Hybrid3DMap";
import type { SafeLinkEvent } from "../../types/safelink";

const flyToSpy = vi.fn();

vi.mock("maplibre-gl", () => {
  class MockMarker {
    setLngLat() {
      return this;
    }
    addTo() {
      return this;
    }
    remove() {}
  }
  class MockMap {
    private handlers: Record<string, Array<() => void>> = {};
    addControl() {}
    on(event: string, cb: () => void) {
      this.handlers[event] = this.handlers[event] || [];
      this.handlers[event].push(cb);
      if (event === "load") setTimeout(cb, 0);
    }
    once(_event: string, cb: () => void) {
      cb();
    }
    getLayer() {
      return true;
    }
    addLayer() {}
    getSource() {
      return { setData: vi.fn() };
    }
    addSource() {}
    setStyle() {}
    setTerrain() {}
    triggerRepaint() {}
    flyTo(opts: unknown) {
      flyToSpy(opts);
    }
    remove() {}
  }
  return {
    Map: MockMap,
    Marker: MockMarker,
    NavigationControl: class {},
    FullscreenControl: class {},
    MercatorCoordinate: {
      fromLngLat: () => ({ x: 0, y: 0, z: 0, meterInMercatorCoordinateUnits: () => 1 }),
    },
  };
});

describe("Hybrid3DMap — Locate Me / Current Location", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    flyToSpy.mockClear();
  });

  it("handles permission granted, flies camera with 3D pitch, and preserves active accident alert", async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: { latitude: 13.05, longitude: 80.25, accuracy: 12.4 } as GeolocationCoordinates,
        timestamp: Date.now(),
      } as GeolocationPosition);
    });
    Object.defineProperty(globalThis.navigator, "geolocation", {
      value: { getCurrentPosition },
      configurable: true,
    });

    const liveEvent: SafeLinkEvent = {
      event_id: "EVT-LIVE-1",
      device_id: "SL-NODE-01",
      gateway_id: "SL-GW-01",
      msg_id: 1,
      event_type: "IMPACT_ALERT",
      data_origin: "LIVE",
      source: "LIVE",
      verification_status: "UNVERIFIED",
      incident_status: "OPEN",
      timestamp: new Date().toISOString(),
      is_stale: false,
      acceleration: { x: 3.5, y: 0, z: 0.5 },
      gyroscope: { x: 100, y: 0, z: 0 },
      gps: { valid: true, latitude: 12.9716, longitude: 77.5946 },
      communication_status: "DELIVERED_VIA_LORA_GATEWAY",
    };

    render(
      <Hybrid3DMap devices={[]} events={[liveEvent]} originFilter="ALL" isDark />
    );

    await waitFor(() => {
      expect(screen.getByText(/LIVE INCIDENT DETECTED: EVT-LIVE-1/i)).toBeInTheDocument();
    });

    const btn = screen.getByRole("button", { name: "Go to my current location" });
    fireEvent.click(btn);

    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(flyToSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ center: [80.25, 13.05], zoom: 16.5, pitch: 55 })
    );
    await waitFor(() => {
      expect(screen.getByText(/Your Location \(Local\)/i)).toBeInTheDocument();
      expect(screen.getByText(/±12m/i)).toBeInTheDocument();
      // Active accident alert must NOT be dismissed
      expect(screen.getByText(/LIVE INCIDENT DETECTED: EVT-LIVE-1/i)).toBeInTheDocument();
    });
  });

  it("shows clear error messages for permission denied, unavailable, and timeout", async () => {
    const cases = [
      { code: 1, expected: /Location permission denied/i },
      { code: 2, expected: /Current location is unavailable/i },
      { code: 3, expected: /Location request timed out/i },
    ];

    for (const c of cases) {
      const getCurrentPosition = vi.fn((_s: PositionCallback, error?: PositionErrorCallback) => {
        error?.({ code: c.code, message: "err" } as GeolocationPositionError);
      });
      Object.defineProperty(globalThis.navigator, "geolocation", {
        value: { getCurrentPosition },
        configurable: true,
      });

      const { unmount } = render(
        <Hybrid3DMap devices={[]} events={[]} originFilter="ALL" isDark />
      );
      fireEvent.click(screen.getByRole("button", { name: "Go to my current location" }));
      await waitFor(() => {
        expect(screen.getByRole("alert")).toHaveTextContent(c.expected);
      });
      unmount();
    }
  });

  it("guards repeated clicks while location request is pending", async () => {
    const holder: { cb: PositionCallback | null } = { cb: null };
    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      holder.cb = success;
    });
    Object.defineProperty(globalThis.navigator, "geolocation", {
      value: { getCurrentPosition },
      configurable: true,
    });

    render(<Hybrid3DMap devices={[]} events={[]} originFilter="ALL" isDark />);
    const btn = screen.getByRole("button", { name: "Go to my current location" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(btn).toBeDisabled();
    act(() => {
      holder.cb?.({
        coords: { latitude: 13.0, longitude: 80.0, accuracy: 20 } as GeolocationCoordinates,
        timestamp: Date.now(),
      } as GeolocationPosition);
    });
    await waitFor(() => expect(btn).not.toBeDisabled());
  });
});

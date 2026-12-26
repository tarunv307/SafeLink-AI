"""Controlled bench simulator for SafeLink AI Gateway -> Backend integration.

Always tags packets with data_origin="SIMULATED" or "TEST" so simulated
bench verification is never confused with LIVE ESP32 hardware telemetry.
"""

import argparse
import time
import httpx


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://localhost:8000/api/v1")
    parser.add_argument("--device-key", default="dev-device-key-change-me")
    parser.add_argument("--device-id", default="SL-SIM-ROVER-01")
    parser.add_argument("--with-event", action="store_true")
    args = parser.parse_args()

    headers = {"X-Device-Key": args.device_key}
    msg_id = int(time.time())

    tel_payload = {
        "device_id": args.device_id,
        "gateway_id": "SL-SIM-GW-01",
        "msg_id": msg_id,
        "data_origin": "SIMULATED",
        "acceleration": {"x": 0.03, "y": -0.02, "z": 1.0},
        "gyroscope": {"x": 0.8, "y": -0.4, "z": 0.2},
        "gps": {"valid": False},
        "lora": {"rssi_dbm": -78, "snr_db": 7.5, "frequency_mhz": 433.0},
        "hardware_status": {
            "mpu6050": "SIMULATED_OK",
            "neo6m": "NO_FIX",
            "ra02": "SIMULATED_OK",
            "buzzer_active": False,
            "motors_halted": False,
        },
    }

    with httpx.Client(timeout=10.0) as client:
        r = client.post(f"{args.base_url}/telemetry", json=tel_payload, headers=headers)
        print("Telemetry:", r.status_code, r.json())

        if args.with_event:
            evt_payload = {
                **tel_payload,
                "msg_id": msg_id + 1,
                "data_origin": "TEST",
                "event_type": "MANUAL_TEST",
                "acceleration": {"x": 3.25, "y": -0.8, "z": 0.4},
                "gyroscope": {"x": 160.0, "y": 50.0, "z": 30.0},
                "notes": "Controlled bench simulator test alert",
            }
            er = client.post(f"{args.base_url}/events", json=evt_payload, headers=headers)
            print("Event:", er.status_code, er.json())


if __name__ == "__main__":
    main()

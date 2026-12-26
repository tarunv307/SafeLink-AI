"""Generate a reproducible synthetic 6-axis IMU kinematic benchmark dataset.

Clearly labeled as SIMULATED_TRAINING_BENCHMARK so synthetic bench data is
never confused with real-world vehicle collision recordings.
"""

import csv
import math
from pathlib import Path
import numpy as np

OUT_CSV = Path(__file__).resolve().parent / "imu_benchmark.csv"


def generate_dataset(samples_per_class: int = 300, seed: int = 42) -> Path:
    rng = np.random.default_rng(seed)
    rows = []

    # 1. NORMAL_MOTION: steady cruise + minor road vibration (~1g vertical)
    for _ in range(samples_per_class):
        ax = rng.normal(0.0, 0.12)
        ay = rng.normal(0.0, 0.12)
        az = rng.normal(1.0, 0.08)
        gx = rng.normal(0.0, 8.0)
        gy = rng.normal(0.0, 8.0)
        gz = rng.normal(0.0, 12.0)
        rows.append([ax, ay, az, gx, gy, gz, "NORMAL_MOTION", "SIMULATED_TRAINING_BENCHMARK"])

    # 2. ELEVATED_MOTION: speed bumps / sharp cornering (moderate g & pitch, not crash)
    for _ in range(samples_per_class):
        ax = rng.normal(0.0, 0.45)
        ay = rng.normal(0.0, 0.45)
        az = rng.uniform(1.25, 2.05) * rng.choice([-1.0, 1.0])
        if az < 0:
            az = abs(az)
        gx = rng.normal(0.0, 45.0)
        gy = rng.normal(0.0, 45.0)
        gz = rng.normal(0.0, 55.0)
        rows.append([ax, ay, az, gx, gy, gz, "ELEVATED_MOTION", "SIMULATED_TRAINING_BENCHMARK"])

    # 3. ANOMALOUS_IMPACT_OR_ROLLOVER: high-G lateral impact or severe tilt + gyro spike
    for i in range(samples_per_class):
        if i % 2 == 0:
            # Impact spike
            angle = rng.uniform(0, 2 * math.pi)
            mag = rng.uniform(2.9, 6.5)
            ax = mag * math.cos(angle)
            ay = mag * math.sin(angle)
            az = rng.normal(0.7, 0.4)
            gx = rng.normal(0.0, 95.0)
            gy = rng.normal(0.0, 95.0)
            gz = rng.normal(0.0, 120.0)
        else:
            # Rollover / inversion
            ax = rng.choice([-1.0, 1.0]) * rng.uniform(0.75, 1.3)
            ay = rng.normal(0.0, 0.3)
            az = rng.uniform(-0.3, 0.3)
            gx = rng.choice([-1.0, 1.0]) * rng.uniform(210.0, 380.0)
            gy = rng.normal(0.0, 60.0)
            gz = rng.normal(0.0, 60.0)
        rows.append([ax, ay, az, gx, gy, gz, "ANOMALOUS_IMPACT_OR_ROLLOVER", "SIMULATED_TRAINING_BENCHMARK"])

    rng.shuffle(rows)
    OUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_CSV, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["ax_g", "ay_g", "az_g", "gx_dps", "gy_dps", "gz_dps", "label", "origin"])
        writer.writerows(rows)

    return OUT_CSV


if __name__ == "__main__":
    out = generate_dataset()
    print(f"Generated benchmark dataset: {out}")

"""Feature extraction and preprocessing for SafeLink AI 6-axis IMU telemetry."""

import math
from typing import Dict, List


FEATURE_NAMES = [
    "accel_magnitude_g",
    "horizontal_accel_g",
    "abs_az_g",
    "gyro_magnitude_dps",
    "tilt_ratio",
]


def extract_features(
    ax: float,
    ay: float,
    az: float,
    gx: float,
    gy: float,
    gz: float,
) -> Dict[str, float]:
    """Compute rotation-invariant kinematic features from raw 6-axis IMU readings."""
    accel_mag = math.sqrt(ax * ax + ay * ay + az * az)
    horiz_mag = math.sqrt(ax * ax + ay * ay)
    abs_az = abs(az)
    gyro_mag = math.sqrt(gx * gx + gy * gy + gz * gz)
    tilt_ratio = horiz_mag / (abs_az + 0.1)

    return {
        "accel_magnitude_g": round(accel_mag, 5),
        "horizontal_accel_g": round(horiz_mag, 5),
        "abs_az_g": round(abs_az, 5),
        "gyro_magnitude_dps": round(gyro_mag, 5),
        "tilt_ratio": round(tilt_ratio, 5),
    }


def extract_feature_vector(
    ax: float,
    ay: float,
    az: float,
    gx: float,
    gy: float,
    gz: float,
) -> List[float]:
    feats = extract_features(ax, ay, az, gx, gy, gz)
    return [feats[name] for name in FEATURE_NAMES]

"""Standalone AI motion inference module separated from raw sensor acquisition."""

import sys
from pathlib import Path
from typing import Any, Dict

import joblib

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT / "training") not in sys.path:
    sys.path.insert(0, str(AI_ROOT / "training"))

from preprocess import extract_features, extract_feature_vector

MODEL_BUNDLE_PATH = Path(__file__).resolve().parent / "model_bundle.joblib"


class MotionClassifier:
    """Predicts motion anomaly class from 6-axis IMU telemetry as an advisory signal."""

    def __init__(self, bundle_path: Path = MODEL_BUNDLE_PATH) -> None:
        self._bundle = None
        self.status = "TRAINING_PENDING"
        if bundle_path.exists():
            self._bundle = joblib.load(bundle_path)
            self.status = f"TRAINED ({self._bundle.get('dataset_origin', 'BENCHMARK')})"

    def predict_sample(
        self,
        ax: float,
        ay: float,
        az: float,
        gx: float,
        gy: float,
        gz: float,
    ) -> Dict[str, Any]:
        features = extract_features(ax, ay, az, gx, gy, gz)

        if self._bundle is None:
            # Deterministic fallback while model artifact is not yet trained
            accel_mag = features["accel_magnitude_g"]
            gyro_mag = features["gyro_magnitude_dps"]
            abs_az = features["abs_az_g"]
            if accel_mag >= 2.8 or (abs_az < 0.35 and gyro_mag >= 210.0):
                label = "ANOMALOUS_IMPACT_OR_ROLLOVER"
            elif accel_mag >= 1.6 or gyro_mag >= 120.0:
                label = "ELEVATED_MOTION"
            else:
                label = "NORMAL_MOTION"
            return {
                "classification": label,
                "confidence": None,
                "advisory_only": True,
                "model_status": self.status,
                "features": features,
            }

        model = self._bundle["model"]
        vec = [extract_feature_vector(ax, ay, az, gx, gy, gz)]
        pred = str(model.predict(vec)[0])
        proba = model.predict_proba(vec)[0]
        confidence = round(float(max(proba)), 4)

        return {
            "classification": pred,
            "confidence": confidence,
            "advisory_only": True,
            "model_status": self.status,
            "features": features,
        }

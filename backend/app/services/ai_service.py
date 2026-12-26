import math
import os
import sys
from pathlib import Path
from typing import Optional

from app.models.schemas import AIClassificationResult, Vector3

# Resolve optional ai-model/inference module relative to repo root
REPO_ROOT = Path(__file__).resolve().parents[3]
AI_INFERENCE_DIR = REPO_ROOT / "ai-model" / "inference"
if AI_INFERENCE_DIR.exists() and str(AI_INFERENCE_DIR) not in sys.path:
    sys.path.insert(0, str(AI_INFERENCE_DIR))


class BackendAIService:
    """Thin wrapper separating FastAPI ingestion from the AI classification module."""

    def __init__(self) -> None:
        self._classifier = None
        self._load_classifier()

    def _load_classifier(self) -> None:
        try:
            from classifier import MotionClassifier  # type: ignore

            self._classifier = MotionClassifier()
        except Exception:
            self._classifier = None

    @property
    def status(self) -> str:
        if self._classifier is None:
            return "TRAINING_PENDING_HEURISTIC_FALLBACK"
        return getattr(self._classifier, "status", "READY")

    def classify(self, accel: Vector3, gyro: Vector3) -> AIClassificationResult:
        if self._classifier is not None:
            try:
                res = self._classifier.predict_sample(
                    ax=accel.x,
                    ay=accel.y,
                    az=accel.z,
                    gx=gyro.x,
                    gy=gyro.y,
                    gz=gyro.z,
                )
                return AIClassificationResult(
                    classification=res["classification"],
                    confidence=res.get("confidence"),
                    advisory_only=True,
                    model_status=res.get("model_status", self.status),
                    features=res.get("features", {}),
                )
            except Exception:
                pass

        # Deterministic kinematic fallback when trained model artifact isn't built yet
        accel_mag = math.sqrt(accel.x**2 + accel.y**2 + accel.z**2)
        gyro_mag = math.sqrt(gyro.x**2 + gyro.y**2 + gyro.z**2)
        if accel_mag >= 2.8 or (abs(accel.z) < 0.35 and gyro_mag >= 220.0):
            label = "ANOMALOUS_IMPACT_OR_ROLLOVER"
        elif accel_mag >= 1.6 or gyro_mag >= 120.0:
            label = "ELEVATED_MOTION"
        else:
            label = "NORMAL_MOTION"

        return AIClassificationResult(
            classification=label,
            confidence=None,
            advisory_only=True,
            model_status=self.status,
            features={
                "accel_magnitude_g": round(accel_mag, 4),
                "gyro_magnitude_dps": round(gyro_mag, 2),
                "abs_az_g": round(abs(accel.z), 4),
            },
        )

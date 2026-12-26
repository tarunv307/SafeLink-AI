import sys
from pathlib import Path

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT / "training") not in sys.path:
    sys.path.insert(0, str(AI_ROOT / "training"))
if str(AI_ROOT / "inference") not in sys.path:
    sys.path.insert(0, str(AI_ROOT / "inference"))
if str(AI_ROOT / "data") not in sys.path:
    sys.path.insert(0, str(AI_ROOT / "data"))

import generate_benchmark_dataset as gbd
import train_model as tm
from classifier import MotionClassifier
from preprocess import extract_features


def test_feature_extraction():
    feats = extract_features(0.0, 0.0, 1.0, 0.0, 0.0, 0.0)
    assert abs(feats["accel_magnitude_g"] - 1.0) < 1e-4
    assert feats["gyro_magnitude_dps"] == 0.0


def test_train_evaluate_and_infer(tmp_path, monkeypatch):
    tmp_csv = tmp_path / "bench.csv"
    tmp_model = tmp_path / "model.joblib"
    tmp_metrics = tmp_path / "metrics.json"
    tmp_report = tmp_path / "report.md"

    monkeypatch.setattr(gbd, "OUT_CSV", tmp_csv)
    monkeypatch.setattr(tm, "MODEL_OUT", tmp_model)
    monkeypatch.setattr(tm, "METRICS_JSON", tmp_metrics)
    monkeypatch.setattr(tm, "REPORT_MD", tmp_report)

    ds_path = gbd.generate_dataset(samples_per_class=120, seed=7)
    metrics = tm.train_and_evaluate(ds_path)
    assert metrics["macro_f1"] >= 0.90
    assert tmp_model.exists()
    assert tmp_metrics.exists()
    assert tmp_report.exists()

    clf = MotionClassifier(tmp_model)
    normal = clf.predict_sample(0.02, -0.01, 1.0, 1.0, -1.0, 0.5)
    assert normal["classification"] == "NORMAL_MOTION"
    assert normal["advisory_only"] is True
    assert normal["confidence"] is not None

    impact = clf.predict_sample(4.2, -1.5, 0.6, 110.0, 85.0, 60.0)
    assert impact["classification"] == "ANOMALOUS_IMPACT_OR_ROLLOVER"

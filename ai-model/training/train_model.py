"""Train and evaluate the SafeLink AI IMU motion classifier."""

import argparse
import csv
import json
import sys
from pathlib import Path
from typing import List, Tuple

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import train_test_split

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT / "training") not in sys.path:
    sys.path.insert(0, str(AI_ROOT / "training"))
if str(AI_ROOT / "data") not in sys.path:
    sys.path.insert(0, str(AI_ROOT / "data"))

from generate_benchmark_dataset import generate_dataset
from preprocess import FEATURE_NAMES, extract_feature_vector

MODEL_OUT = AI_ROOT / "inference" / "model_bundle.joblib"
METRICS_JSON = AI_ROOT / "evaluation" / "metrics.json"
REPORT_MD = AI_ROOT / "evaluation" / "evaluation_report.md"


def load_csv(path: Path) -> Tuple[np.ndarray, np.ndarray]:
    X: List[List[float]] = []
    y: List[str] = []
    with open(path, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            feats = extract_feature_vector(
                float(row["ax_g"]),
                float(row["ay_g"]),
                float(row["az_g"]),
                float(row["gx_dps"]),
                float(row["gy_dps"]),
                float(row["gz_dps"]),
            )
            X.append(feats)
            y.append(row["label"])
    return np.array(X, dtype=np.float64), np.array(y)


def train_and_evaluate(dataset_path: Path) -> dict:
    X, y = load_csv(dataset_path)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, random_state=42, stratify=y
    )

    clf = RandomForestClassifier(
        n_estimators=120,
        max_depth=8,
        random_state=42,
        class_weight="balanced",
    )
    clf.fit(X_train, y_train)
    y_pred = clf.predict(X_test)

    labels = sorted(list(set(y.tolist())))
    precision = float(precision_score(y_test, y_pred, average="macro", zero_division=0))
    recall = float(recall_score(y_test, y_pred, average="macro", zero_division=0))
    f1 = float(f1_score(y_test, y_pred, average="macro", zero_division=0))
    cm = confusion_matrix(y_test, y_pred, labels=labels).tolist()
    report_dict = classification_report(y_test, y_pred, output_dict=True, zero_division=0)

    MODEL_OUT.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "model": clf,
            "feature_names": FEATURE_NAMES,
            "labels": labels,
            "dataset_origin": "SIMULATED_TRAINING_BENCHMARK",
        },
        MODEL_OUT,
    )

    metrics = {
        "dataset": str(dataset_path.name),
        "dataset_origin": "SIMULATED_TRAINING_BENCHMARK",
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "macro_precision": round(precision, 4),
        "macro_recall": round(recall, 4),
        "macro_f1": round(f1, 4),
        "labels": labels,
        "confusion_matrix": cm,
        "per_class": report_dict,
    }

    METRICS_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(METRICS_JSON, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    md_lines = [
        "# SafeLink AI — IMU Classifier Evaluation Report",
        "",
        f"- **Dataset:** `{dataset_path.name}` (`SIMULATED_TRAINING_BENCHMARK`)",
        f"- **Train / Test Split:** {len(X_train)} / {len(X_test)} samples",
        f"- **Macro Precision:** {precision:.4f}",
        f"- **Macro Recall:** {recall:.4f}",
        f"- **Macro F1 Score:** {f1:.4f}",
        "",
        "> **Advisory Limitation:** Evaluated on synthetic kinematic benchmark samples. "
        "AI predictions assist false-positive reduction and never guarantee real-world accident certainty.",
    ]
    with open(REPORT_MD, "w", encoding="utf-8") as f:
        f.write("\n".join(md_lines) + "\n")

    return metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", type=str, default="")
    args = parser.parse_args()
    ds = Path(args.dataset) if args.dataset else generate_dataset()
    res = train_and_evaluate(ds)
    print(json.dumps({k: res[k] for k in ["macro_precision", "macro_recall", "macro_f1"]}, indent=2))

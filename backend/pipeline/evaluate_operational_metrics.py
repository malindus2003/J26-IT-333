"""
Auxiliary Operational Classification & Tolerance Evaluation for Component 1
Evaluates the Stage-2 Tuned Best Model (Extra Trees) on the held-out 14 real POS days
(trinco_test_predictions_comparison.csv) by mapping continuous portion forecasts into
operational kitchen decision tiers:

1. Binary Active-Order Detection (Inactive = 0 vs Active >= 1)
2. 3-Tier Demand Level Classification (Inactive=0, Moderate=1-2, High Rush=3+)
3. Tolerance & Stockout-Prevention Accuracy (Within +/-1 portion, +/-2 portions, Buffer Coverage)

Outputs:
- backend/app/data/trinco_operational_metrics.json
"""

import json
import os
import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(SCRIPT_DIR, "..", "app", "data")
PREDS_CSV = os.path.join(DATA_DIR, "trinco_test_predictions_comparison.csv")
OUT_JSON = os.path.join(DATA_DIR, "trinco_operational_metrics.json")


def to_3tier(arr: np.ndarray) -> np.ndarray:
    """Maps integer/rounded portion counts to 3 operational tiers: 0=Inactive, 1=Moderate(1-2), 2=High(3+)."""
    tiers = np.zeros(len(arr), dtype=int)
    tiers[(arr >= 1) & (arr <= 2)] = 1
    tiers[arr >= 3] = 2
    return tiers


def evaluate():
    if not os.path.exists(PREDS_CSV):
        raise FileNotFoundError(f"Predictions file not found: {PREDS_CSV}")

    df = pd.read_csv(PREDS_CSV)
    y_true = df["quantity_demanded"].to_numpy(dtype=float)
    y_pred = df["predicted_demand"].to_numpy(dtype=float)
    y_prep = df["recommended_prep_qty"].to_numpy(dtype=float)

    y_pred_round = np.round(y_pred)

    # 1. Binary Active-Order Detection (actual >= 1 vs pred >= 0.5)
    y_true_bin = (y_true >= 1).astype(int)
    y_pred_bin = (y_pred >= 0.5).astype(int)

    bin_acc = float(accuracy_score(y_true_bin, y_pred_bin))
    bin_prec = float(precision_score(y_true_bin, y_pred_bin, zero_division=0))
    bin_rec = float(recall_score(y_true_bin, y_pred_bin, zero_division=0))
    bin_f1 = float(f1_score(y_true_bin, y_pred_bin, zero_division=0))
    bin_cm = confusion_matrix(y_true_bin, y_pred_bin).tolist()

    # 2. 3-Tier Demand Level Classification (0: Inactive, 1: Moderate 1-2, 2: High 3+)
    y_true_3 = to_3tier(y_true)
    y_pred_3 = to_3tier(y_pred_round)

    t3_acc = float(accuracy_score(y_true_3, y_pred_3))
    t3_prec_macro = float(precision_score(y_true_3, y_pred_3, average="macro", zero_division=0))
    t3_rec_macro = float(recall_score(y_true_3, y_pred_3, average="macro", zero_division=0))
    t3_f1_macro = float(f1_score(y_true_3, y_pred_3, average="macro", zero_division=0))
    t3_prec_weighted = float(precision_score(y_true_3, y_pred_3, average="weighted", zero_division=0))
    t3_rec_weighted = float(recall_score(y_true_3, y_pred_3, average="weighted", zero_division=0))
    t3_f1_weighted = float(f1_score(y_true_3, y_pred_3, average="weighted", zero_division=0))
    t3_cm = confusion_matrix(y_true_3, y_pred_3).tolist()

    # 3. Tolerance & Kitchen Prep Buffer Metrics
    abs_err = np.abs(y_true - y_pred)
    exact_match_acc = float(np.mean(y_pred_round == y_true))
    within_1_acc = float(np.mean(abs_err <= 1.0))
    within_2_acc = float(np.mean(abs_err <= 2.0))
    buffer_coverage = float(np.mean(y_prep >= y_true))

    report = {
        "model": "Extra Trees (Stage 2 GridSearch)",
        "test_samples": int(len(df)),
        "test_date_range": f"{df['date'].min()} to {df['date'].max()}",
        "active_order_detection_binary": {
            "definition": "Actual >= 1 portion vs Predicted >= 0.5 portions",
            "accuracy": round(bin_acc, 4),
            "accuracy_pct": round(bin_acc * 100.0, 2),
            "precision": round(bin_prec, 4),
            "recall": round(bin_rec, 4),
            "f1_score": round(bin_f1, 4),
            "confusion_matrix_TN_FP_FN_TP": bin_cm,
        },
        "demand_tier_3class": {
            "classes": ["Inactive (0)", "Moderate (1-2)", "High Rush (3+)"],
            "accuracy": round(t3_acc, 4),
            "accuracy_pct": round(t3_acc * 100.0, 2),
            "precision_macro": round(t3_prec_macro, 4),
            "recall_macro": round(t3_rec_macro, 4),
            "f1_macro": round(t3_f1_macro, 4),
            "precision_weighted": round(t3_prec_weighted, 4),
            "recall_weighted": round(t3_rec_weighted, 4),
            "f1_weighted": round(t3_f1_weighted, 4),
            "confusion_matrix_3x3": t3_cm,
        },
        "tolerance_and_prep_accuracy": {
            "exact_rounded_match_pct": round(exact_match_acc * 100.0, 2),
            "within_1_portion_accuracy_pct": round(within_1_acc * 100.0, 2),
            "within_2_portions_accuracy_pct": round(within_2_acc * 100.0, 2),
            "prep_buffer_stockout_coverage_pct": round(buffer_coverage * 100.0, 2),
        },
    }

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print("=" * 70)
    print("  AUXILIARY OPERATIONAL CLASSIFICATION & TOLERANCE METRICS")
    print("=" * 70)
    print(f"Model: {report['model']} | Test Samples: {report['test_samples']:,} ({report['test_date_range']})")
    print("\n1) Binary Active-Order Detection (Inactive=0 vs Active>=1):")
    print(f"   Accuracy:  {report['active_order_detection_binary']['accuracy_pct']:.2f}%")
    print(f"   Precision: {report['active_order_detection_binary']['precision']:.4f}")
    print(f"   Recall:    {report['active_order_detection_binary']['recall']:.4f}")
    print(f"   F1-Score:  {report['active_order_detection_binary']['f1_score']:.4f}")
    print(f"   Confusion Matrix [[TN, FP], [FN, TP]]: {bin_cm}")

    print("\n2) 3-Tier Demand Level Classification (0 / 1-2 / 3+):")
    print(f"   Accuracy:           {report['demand_tier_3class']['accuracy_pct']:.2f}%")
    print(f"   Precision (Weighted / Macro): {t3_prec_weighted:.4f} / {t3_prec_macro:.4f}")
    print(f"   Recall    (Weighted / Macro): {t3_rec_weighted:.4f} / {t3_rec_macro:.4f}")
    print(f"   F1-Score  (Weighted / Macro): {t3_f1_weighted:.4f} / {t3_f1_macro:.4f}")

    print("\n3) Operational Tolerance & Prep Coverage:")
    print(f"   Within +/- 1 Portion Accuracy: {report['tolerance_and_prep_accuracy']['within_1_portion_accuracy_pct']:.2f}%")
    print(f"   Within +/- 2 Portions Accuracy:{report['tolerance_and_prep_accuracy']['within_2_portions_accuracy_pct']:.2f}%")
    print(f"   Prep Buffer Stockout Coverage: {report['tolerance_and_prep_accuracy']['prep_buffer_stockout_coverage_pct']:.2f}%")
    print("=" * 70)
    print(f"[OK] Saved -> {OUT_JSON}")


if __name__ == "__main__":
    evaluate()

"""
Stage 2: Focused GridSearchCV Fine-Tuning (Coarse-to-Fine Polish)
Refines the top models identified in Stage 1 (RandomizedSearchCV) using exhaustive
GridSearchCV over narrow parameter neighborhoods with the same 3-fold Date-Grouped
TimeSeriesSplit and held-out 14-day real POS test set.

Models refined:
- XGBRegressor (around Stage 1 + baseline sweet spot)
- ExtraTreesRegressor (around Stage 1 best)
- RandomForestRegressor (around Stage 1 best)
- Ridge (exhaustive alpha grid)

Merges Stage 2 results with Stage 1 (trinco_model_evaluation_results.csv) and
exports the final best model bundle.
"""

import json
import os
import time
import joblib
import numpy as np
import pandas as pd

from sklearn.ensemble import ExtraTreesRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.model_selection import GridSearchCV
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBRegressor

from step3_trinco_tune_and_compare import (
    BEST_MODEL_PATH,
    EVAL_CSV,
    FEATURE_COLS,
    FEATURES_CSV,
    PREDS_CSV,
    TUNING_JSON,
    calc_metrics,
    make_date_timeseries_splits,
)


def run_stage2_gridsearch():
    print("=" * 75)
    print("  STAGE 2: FOCUSED GridSearchCV FINE-TUNING (TOP MODELS)")
    print("=" * 75)

    df = pd.read_csv(FEATURES_CSV)
    df = df.sort_values(["date", "item"]).reset_index(drop=True)

    dates = sorted(df["date"].unique())
    test_cutoff = dates[-14]
    train_df = df[df["date"] < test_cutoff].copy().reset_index(drop=True)
    test_df = df[df["date"] >= test_cutoff].copy().reset_index(drop=True)

    X_train = train_df[FEATURE_COLS]
    y_train = train_df["quantity_demanded"].to_numpy()
    X_test = test_df[FEATURE_COLS]
    y_test = test_df["quantity_demanded"].to_numpy()

    cv_splits = make_date_timeseries_splits(train_df["date"], n_splits=3)

    grid_specs = [
        (
            "XGBoost (Stage 2 GridSearch)",
            XGBRegressor(
                subsample=0.85,
                colsample_bytree=0.8,
                reg_alpha=0.1,
                reg_lambda=3.0,
                objective="reg:squarederror",
                tree_method="hist",
                random_state=42,
                n_jobs=-1,
            ),
            {
                "max_depth": [4, 5, 6],
                "learning_rate": [0.04, 0.08],
                "n_estimators": [150],
                "min_child_weight": [5, 10],
            },
        ),
        (
            "Extra Trees (Stage 2 GridSearch)",
            ExtraTreesRegressor(min_samples_split=5, random_state=42, n_jobs=-1),
            {
                "n_estimators": [100, 150],
                "max_depth": [8, 10],
                "min_samples_leaf": [3, 5],
                "max_features": [0.5, 0.7],
            },
        ),
        (
            "Random Forest (Stage 2 GridSearch)",
            RandomForestRegressor(min_samples_split=10, random_state=42, n_jobs=-1),
            {
                "n_estimators": [100, 150],
                "max_depth": [8, 10],
                "min_samples_leaf": [3, 5],
                "max_features": ["sqrt"],
            },
        ),
        (
            "Ridge Linear (Stage 2 GridSearch)",
            Pipeline([("scaler", StandardScaler()), ("ridge", Ridge())]),
            {"ridge__alpha": [10.0, 50.0, 100.0, 250.0, 500.0, 1000.0]},
        ),
    ]

    stage2_rows = []
    stage2_models = {}
    stage2_report = {}

    for label, estimator, param_grid in grid_specs:
        n_combos = 1
        for vals in param_grid.values():
            n_combos *= len(vals)
        t0 = time.perf_counter()
        print(f"\n[+] GridSearchCV: {label} ({n_combos} combos x 3 folds = {n_combos * 3} fits)...", flush=True)

        gs = GridSearchCV(
            estimator=estimator,
            param_grid=param_grid,
            scoring="neg_root_mean_squared_error",
            cv=cv_splits,
            n_jobs=1,
            refit=True,
        )
        gs.fit(X_train, y_train)
        elapsed = round(time.perf_counter() - t0, 1)

        best_est = gs.best_estimator_
        preds = best_est.predict(X_test)
        metrics = calc_metrics(y_test, preds, label)
        metrics["CV Best RMSE"] = round(float(-gs.best_score_), 4)
        metrics["Tune Time (s)"] = elapsed

        stage2_rows.append(metrics)
        stage2_models[label] = (best_est, preds)
        effective_params = {
            k: (v.item() if hasattr(v, "item") else v)
            for k, v in best_est.get_params().items()
            if k in param_grid or k in {
                "subsample", "colsample_bytree", "reg_alpha", "reg_lambda",
                "objective", "tree_method", "min_samples_split", "n_estimators",
                "max_depth", "min_samples_leaf", "max_features", "learning_rate",
                "min_child_weight", "ridge__alpha",
            }
        }
        stage2_report[label] = {
            "cv_best_rmse": metrics["CV Best RMSE"],
            "test_metrics": metrics,
            "grid_best_params": {k: (v.item() if hasattr(v, "item") else v) for k, v in gs.best_params_.items()},
            "best_params": effective_params,
            "grid_combinations": n_combos,
            "tune_time_sec": elapsed,
        }
        print(
            f"    -> Best Params: {stage2_report[label]['best_params']}\n"
            f"    -> Test MAE: {metrics['MAE (Portions)']:.4f} | RMSE: {metrics['RMSE']:.4f} | R2: {metrics['R2']:.4f} | Time: {elapsed}s",
            flush=True,
        )

    # Compute True Library Default Reference Models cleanly
    default_rows = []
    for def_name, def_est in [
        ("Random Forest (Default)", RandomForestRegressor(random_state=42, n_jobs=-1)),
        ("XGBoost (Default)", XGBRegressor(random_state=42, n_jobs=-1)),
        ("Extra Trees (Default)", ExtraTreesRegressor(random_state=42, n_jobs=-1)),
    ]:
        print(f"[+] Evaluating {def_name}...", flush=True)
        def_est.fit(X_train, y_train)
        default_rows.append(calc_metrics(y_test, def_est.predict(X_test), def_name))

    # Merge with Stage 1 evaluation CSV (replacing any prior Stage 2 or Untuned Manual/Default rows)
    prev_df = pd.read_csv(EVAL_CSV)
    drop_mask = prev_df["Model"].str.contains("Stage 2 GridSearch|Untuned Manual|\\(Default\\)", na=False, regex=True)
    prev_df = prev_df[~drop_mask]
    combined_df = pd.concat([prev_df, pd.DataFrame(default_rows), pd.DataFrame(stage2_rows)], ignore_index=True)
    combined_df = combined_df.sort_values("RMSE", ascending=True).reset_index(drop=True)
    combined_df.to_csv(EVAL_CSV, index=False)

    print("\n" + "=" * 75)
    print("  COMBINED STAGE 1 + STAGE 2 EVALUATION RESULTS (14 REAL POS DAYS)")
    print("=" * 75)
    print(combined_df.to_string(index=False))
    print("=" * 75)

    # Merge into tuning JSON
    tuning_data = {}
    if os.path.exists(TUNING_JSON):
        with open(TUNING_JSON, "r", encoding="utf-8") as f:
            tuning_data = json.load(f)
    tuning_data.update(stage2_report)
    with open(TUNING_JSON, "w", encoding="utf-8") as f:
        json.dump(tuning_data, f, indent=2)

    # Pick best Stage 2 model (or compare against previous best)
    best_s2 = sorted(stage2_rows, key=lambda r: (r["RMSE"], r["MAE (Portions)"]))[0]
    best_s2_name = best_s2["Model"]
    best_s2_model, best_s2_preds = stage2_models[best_s2_name]

    prev_bundle = joblib.load(BEST_MODEL_PATH) if os.path.exists(BEST_MODEL_PATH) else None
    prev_rmse = float("inf")
    if prev_bundle:
        for row in prev_bundle.get("test_metrics", []):
            if row.get("Model") == prev_bundle.get("model_name"):
                prev_rmse = float(row.get("RMSE", float("inf")))
                break

    if best_s2["RMSE"] <= prev_rmse:
        core_est = best_s2_model.named_steps[list(best_s2_model.named_steps.keys())[-1]] if isinstance(best_s2_model, Pipeline) else best_s2_model
        fi_records = []
        if hasattr(core_est, "feature_importances_"):
            fi_df = pd.DataFrame({
                "Feature": FEATURE_COLS,
                "Importance": core_est.feature_importances_,
            }).sort_values("Importance", ascending=False)
            fi_records = fi_df.to_dict(orient="records")

        bundle = {
            "model": best_s2_model,
            "model_name": best_s2_name,
            "feature_cols": FEATURE_COLS,
            "test_metrics": combined_df.to_dict(orient="records"),
            "best_params": stage2_report[best_s2_name]["best_params"],
            "feature_importances": fi_records,
        }
        joblib.dump(bundle, BEST_MODEL_PATH)

        preds_df = test_df[["date", "item", "item_category", "quantity_demanded"]].copy()
        preds_df["predicted_demand"] = np.round(np.clip(best_s2_preds, 0, None), 2)
        preds_df["recommended_prep_qty"] = np.ceil(preds_df["predicted_demand"] * 1.15).astype(int)
        preds_df.to_csv(PREDS_CSV, index=False)
        print(f"\n[OK] Updated best model bundle -> {best_s2_name} (RMSE={best_s2['RMSE']:.4f})")
    else:
        # Update test_metrics inside existing bundle so CSV and bundle stay consistent
        prev_bundle["test_metrics"] = combined_df.to_dict(orient="records")
        joblib.dump(prev_bundle, BEST_MODEL_PATH)
        print(f"\n[OK] Kept previous best model ({prev_bundle['model_name']}, RMSE={prev_rmse:.4f}) and updated metrics table.")


if __name__ == "__main__":
    run_stage2_gridsearch()

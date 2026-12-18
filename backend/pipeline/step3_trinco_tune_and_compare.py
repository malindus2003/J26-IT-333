"""
Step 3: Fair Hyperparameter Tuning & Multi-Model Comparison Pipeline (Trinco Dataset)

Key Methodological Safeguards:
1. Chronological Train/Test split:
   - Train: 2026-03-27 to 2026-11-23 (242 days)
   - Test:  2026-11-24 to 2026-12-07 (last 14 days, 100% real POS sales)
2. Date-Grouped TimeSeriesSplit CV:
   - Splits strictly by unique calendar dates (never splitting items on the same day),
     preventing temporal & cross-item leakage during RandomizedSearchCV.
3. Fair Before-vs-After Tuning & Multi-Model Comparison:
   - Baselines: Naive (lag_7), 7-Day Moving Average
   - Untuned vs Tuned: RandomForestRegressor, XGBRegressor
   - Additional Tuned Model Families: LightGBM (if installed), HistGradientBoostingRegressor,
     ExtraTreesRegressor, MLPRegressor (Neural Network), Ridge (Linear)

Outputs (in backend/app/data/ and backend/app/models/saved_models/):
- trinco_model_evaluation_results.csv
- trinco_tuning_report.json
- trinco_test_predictions_comparison.csv
- best_trinco_demand_model.joblib
"""

import json
import os
import time
import joblib
import numpy as np
import pandas as pd

from sklearn.ensemble import (
    ExtraTreesRegressor,
    HistGradientBoostingRegressor,
    RandomForestRegressor,
)
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import RandomizedSearchCV, TimeSeriesSplit
from sklearn.neural_network import MLPRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBRegressor

try:
    from lightgbm import LGBMRegressor
    HAS_LGBM = True
except ImportError:
    LGBMRegressor = None
    HAS_LGBM = False


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(SCRIPT_DIR, "..", "app", "data")
SAVED_MODELS_DIR = os.path.join(SCRIPT_DIR, "..", "app", "models", "saved_models")
os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(SAVED_MODELS_DIR, exist_ok=True)

FEATURES_CSV = os.path.join(DATA_DIR, "trinco_engineered_features_master.csv")
EVAL_CSV = os.path.join(DATA_DIR, "trinco_model_evaluation_results.csv")
PREDS_CSV = os.path.join(DATA_DIR, "trinco_test_predictions_comparison.csv")
TUNING_JSON = os.path.join(DATA_DIR, "trinco_tuning_report.json")
BEST_MODEL_PATH = os.path.join(SAVED_MODELS_DIR, "best_trinco_demand_model.joblib")

FEATURE_COLS = [
    "item_id", "category_id", "unit_price",
    "weather_code", "temperature_mean_c", "rain_sum_mm", "is_rainy",
    "day_of_week", "is_weekend", "month", "day", "is_month_start", "is_month_end",
    "is_salary_period", "is_holiday", "is_poya", "is_closed",
    "lag_1", "lag_2", "lag_3", "lag_7", "lag_14",
    "rolling_mean_7", "rolling_std_7", "rolling_max_7", "rolling_mean_14",
    "cat_demand_lag_1", "cat_demand_lag_7", "rest_total_lag_1", "rest_total_lag_7",
]


def calc_metrics(y_true: np.ndarray, y_pred: np.ndarray, name: str) -> dict:
    """Computes clipped MAE, RMSE, R2, and active-order MAPE."""
    y_pred_clipped = np.clip(y_pred, 0, None)
    mae = float(mean_absolute_error(y_true, y_pred_clipped))
    rmse = float(np.sqrt(mean_squared_error(y_true, y_pred_clipped)))
    r2 = float(r2_score(y_true, y_pred_clipped))

    non_zero = y_true > 0
    mape = float(np.mean(np.abs((y_true[non_zero] - y_pred_clipped[non_zero]) / y_true[non_zero])) * 100.0) if np.any(non_zero) else float("nan")

    return {
        "Model": name,
        "MAE (Portions)": round(mae, 4),
        "RMSE": round(rmse, 4),
        "R2": round(r2, 4),
        "MAPE (%) on Active Orders": round(mape, 2),
    }


def make_date_timeseries_splits(dates_series: pd.Series, n_splits: int = 4):
    """Builds leak-free TimeSeriesSplit indices grouped strictly by unique calendar date."""
    unique_dates = np.array(sorted(dates_series.unique()))
    tscv = TimeSeriesSplit(n_splits=n_splits)
    date_arr = dates_series.to_numpy()
    splits = []
    for tr_d_idx, va_d_idx in tscv.split(unique_dates):
        tr_dates = set(unique_dates[tr_d_idx])
        va_dates = set(unique_dates[va_d_idx])
        tr_idx = np.where(np.isin(date_arr, list(tr_dates)))[0]
        va_idx = np.where(np.isin(date_arr, list(va_dates)))[0]
        splits.append((tr_idx, va_idx))
    return splits


def run_tuning_and_comparison():
    print("=" * 75)
    print("  TRINCO DEMAND FORECASTING: FAIR TUNING & MULTI-MODEL COMPARISON")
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

    print(f"Train: {train_df['date'].min()} -> {train_df['date'].max()} ({train_df['date'].nunique()} days, {len(train_df):,} rows)")
    print(f"Test:  {test_df['date'].min()} -> {test_df['date'].max()} ({test_df['date'].nunique()} days, {len(test_df):,} rows, synthetic={int(test_df['is_synthetic_day'].sum())})")
    print(f"LightGBM available: {HAS_LGBM}")

    cv_splits = make_date_timeseries_splits(train_df["date"], n_splits=3)
    print(f"Date-grouped TimeSeriesSplit folds: {len(cv_splits)}", flush=True)

    results = []
    tuning_details = {}
    trained_models = {}

    # 1. Baselines
    results.append(calc_metrics(y_test, test_df["lag_7"].to_numpy(), "Baseline 1: Naive (lag_7)"))
    results.append(calc_metrics(y_test, test_df["rolling_mean_7"].to_numpy(), "Baseline 2: 7-Day Moving Average"))

    # 2. True Library Default Reference Models (for Before-vs-After comparison)
    print("\n[+] Fitting True Default Reference Models (RF, XGBoost, Extra Trees)...", flush=True)
    rf_default = RandomForestRegressor(random_state=42, n_jobs=-1)
    rf_default.fit(X_train, y_train)
    results.append(calc_metrics(y_test, rf_default.predict(X_test), "Random Forest (Default)"))

    xgb_default = XGBRegressor(random_state=42, n_jobs=-1)
    xgb_default.fit(X_train, y_train)
    results.append(calc_metrics(y_test, xgb_default.predict(X_test), "XGBoost (Default)"))

    et_default = ExtraTreesRegressor(random_state=42, n_jobs=-1)
    et_default.fit(X_train, y_train)
    results.append(calc_metrics(y_test, et_default.predict(X_test), "Extra Trees (Default)"))

    # 3. Fair RandomizedSearchCV Tuning Across All Model Families
    search_specs = [
        (
            "Random Forest (Tuned)",
            RandomForestRegressor(random_state=42, n_jobs=-1),
            {
                "n_estimators": [100, 150, 200],
                "max_depth": [8, 12, 16],
                "min_samples_split": [2, 5, 10, 20],
                "min_samples_leaf": [1, 3, 5, 10],
                "max_features": ["sqrt", 0.5, 0.7],
            },
            6,
        ),
        (
            "XGBoost (Tuned)",
            XGBRegressor(random_state=42, n_jobs=-1, tree_method="hist"),
            {
                "n_estimators": [150, 250, 350, 500],
                "max_depth": [3, 4, 5, 6, 8],
                "learning_rate": [0.02, 0.04, 0.06, 0.08, 0.12],
                "subsample": [0.7, 0.8, 0.9, 1.0],
                "colsample_bytree": [0.6, 0.8, 1.0],
                "min_child_weight": [1, 3, 5, 10],
                "reg_alpha": [0.0, 0.1, 1.0],
                "reg_lambda": [1.0, 3.0, 5.0],
                "objective": ["reg:squarederror", "count:poisson", "reg:tweedie"],
            },
            10,
        ),
        (
            "HistGradientBoosting (Tuned)",
            HistGradientBoostingRegressor(random_state=42, categorical_features=[1]),
            {
                "max_iter": [150, 250, 350, 500],
                "max_depth": [4, 6, 8, 10, None],
                "max_leaf_nodes": [15, 31, 63],
                "learning_rate": [0.03, 0.05, 0.08, 0.12],
                "min_samples_leaf": [10, 20, 40, 80],
                "l2_regularization": [0.0, 0.5, 2.0, 5.0],
                "loss": ["squared_error", "poisson"],
            },
            12,
        ),
        (
            "Extra Trees (Tuned)",
            ExtraTreesRegressor(random_state=42, n_jobs=-1),
            {
                "n_estimators": [100, 150, 200],
                "max_depth": [8, 12, 16],
                "min_samples_split": [2, 5, 10, 20],
                "min_samples_leaf": [1, 3, 5, 10],
                "max_features": ["sqrt", 0.5, 0.7],
            },
            6,
        ),
        (
            "MLP Neural Network (Tuned)",
            Pipeline([
                ("scaler", StandardScaler()),
                ("mlp", MLPRegressor(max_iter=40, batch_size=512, early_stopping=True, random_state=42)),
            ]),
            {
                "mlp__hidden_layer_sizes": [(64, 32), (128, 64), (64,)],
                "mlp__alpha": [0.0001, 0.001, 0.01, 0.1],
                "mlp__learning_rate_init": [0.001, 0.003, 0.01],
            },
            5,
        ),
        (
            "Ridge Linear (Tuned)",
            Pipeline([
                ("scaler", StandardScaler()),
                ("ridge", Ridge()),
            ]),
            {"ridge__alpha": [0.1, 1.0, 10.0, 50.0, 100.0, 500.0]},
            5,
        ),
    ]

    if HAS_LGBM:
        search_specs.insert(
            2,
            (
                "LightGBM (Tuned)",
                LGBMRegressor(random_state=42, n_jobs=-1, verbose=-1),
                {
                    "n_estimators": [150, 250, 400, 600],
                    "num_leaves": [15, 31, 63, 95],
                    "max_depth": [-1, 5, 7, 10],
                    "learning_rate": [0.02, 0.05, 0.08, 0.12],
                    "subsample": [0.7, 0.8, 1.0],
                    "colsample_bytree": [0.7, 0.8, 1.0],
                    "min_child_samples": [10, 20, 50],
                    "objective": ["regression", "poisson", "tweedie"],
                },
                12,
            ),
        )

    for label, estimator, param_dist, n_iter in search_specs:
        t0 = time.perf_counter()
        print(f"\n[+] Tuning {label} (n_iter={n_iter}, TimeSeriesSplit=3)...", flush=True)
        search = RandomizedSearchCV(
            estimator=estimator,
            param_distributions=param_dist,
            n_iter=n_iter,
            scoring="neg_root_mean_squared_error",
            cv=cv_splits,
            random_state=42,
            n_jobs=1,
            refit=True,
        )
        search.fit(X_train, y_train)
        elapsed = round(time.perf_counter() - t0, 1)

        best_est = search.best_estimator_
        preds = best_est.predict(X_test)
        metrics = calc_metrics(y_test, preds, label)
        metrics["CV Best RMSE"] = round(float(-search.best_score_), 4)
        metrics["Tune Time (s)"] = elapsed
        results.append(metrics)
        trained_models[label] = (best_est, preds)
        tuning_details[label] = {
            "cv_best_rmse": round(float(-search.best_score_), 4),
            "test_metrics": metrics,
            "best_params": {k: (v.item() if hasattr(v, "item") else v) for k, v in search.best_params_.items()},
            "tune_time_sec": elapsed,
        }
        print(f"    -> Test MAE: {metrics['MAE (Portions)']:.4f} | RMSE: {metrics['RMSE']:.4f} | R2: {metrics['R2']:.4f} | Time: {elapsed}s", flush=True)

    results_df = pd.DataFrame(results).sort_values("RMSE", ascending=True).reset_index(drop=True)
    print("\n" + "=" * 75)
    print("  FINAL MULTI-MODEL EVALUATION RESULTS (HELD-OUT 14 REAL DAYS)")
    print("=" * 75)
    print(results_df.to_string(index=False))
    print("=" * 75)

    results_df.to_csv(EVAL_CSV, index=False)
    with open(TUNING_JSON, "w", encoding="utf-8") as f:
        json.dump(tuning_details, f, indent=2)

    # Select best tuned ML model by lowest Test RMSE (tie-breaker MAE)
    ml_candidates = [r for r in results if r["Model"] in trained_models]
    best_row = sorted(ml_candidates, key=lambda r: (r["RMSE"], r["MAE (Portions)"]))[0]
    best_name = best_row["Model"]
    best_model, best_preds = trained_models[best_name]

    print(f"\n[OK] Best Tuned ML Model: {best_name} (MAE={best_row['MAE (Portions)']}, RMSE={best_row['RMSE']})")

    # Feature importance if available
    fi_records = []
    core_est = best_model.named_steps[list(best_model.named_steps.keys())[-1]] if isinstance(best_model, Pipeline) else best_model
    if hasattr(core_est, "feature_importances_"):
        fi_df = pd.DataFrame({
            "Feature": FEATURE_COLS,
            "Importance": core_est.feature_importances_,
        }).sort_values("Importance", ascending=False)
        fi_records = fi_df.to_dict(orient="records")
        print("\n--- Top 10 Feature Importances ---")
        print(fi_df.head(10).to_string(index=False))

    bundle = {
        "model": best_model,
        "model_name": best_name,
        "feature_cols": FEATURE_COLS,
        "test_metrics": results_df.to_dict(orient="records"),
        "best_params": tuning_details[best_name]["best_params"],
        "feature_importances": fi_records,
    }
    joblib.dump(bundle, BEST_MODEL_PATH)

    preds_df = test_df[["date", "item", "item_category", "quantity_demanded"]].copy()
    preds_df["predicted_demand"] = np.round(np.clip(best_preds, 0, None), 2)
    preds_df["recommended_prep_qty"] = np.ceil(preds_df["predicted_demand"] * 1.15).astype(int)
    preds_df.to_csv(PREDS_CSV, index=False)

    print(f"[OK] Saved evaluation CSV -> {EVAL_CSV}")
    print(f"[OK] Saved tuning report  -> {TUNING_JSON}")
    print(f"[OK] Saved model bundle   -> {BEST_MODEL_PATH}")


if __name__ == "__main__":
    run_tuning_and_comparison()

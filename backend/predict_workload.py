import os
import csv
import json
import joblib
import numpy as np
from datetime import datetime
from collections import defaultdict
from sklearn.ensemble import RandomForestRegressor
from sklearn.multioutput import MultiOutputRegressor
from sklearn.model_selection import cross_val_score
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from xgboost import XGBRegressor

print("=== SPRINT 2: KITCHEN WORKLOAD PREDICTION (XGBoost Regressor) & BENCHMARK EVALUATION ===")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
SAVED_MODELS_DIR = os.path.join(BASE_DIR, "app", "models", "saved_models")
os.makedirs(SAVED_MODELS_DIR, exist_ok=True)

input_candidates = [
    os.path.join(BASE_DIR, "kitchen_workload_processed.csv"),
    os.path.join(DATA_DIR, "kitchen_workload_processed.csv"),
]
input_file = next((p for p in input_candidates if os.path.exists(p)), input_candidates[0])

output_paths = [
    os.path.join(BASE_DIR, "predicted_daily_workload.csv"),
    os.path.join(DATA_DIR, "predicted_daily_workload.csv"),
]
model_bundle_path = os.path.join(SAVED_MODELS_DIR, "kitchen_workload_xgb_model.joblib")
metadata_path = os.path.join(SAVED_MODELS_DIR, "kitchen_workload_model_metadata.json")

STATIONS = [
    "Hot Kitchen / Saute",
    "Grill Station",
    "Cold & Salad Station",
    "Pizza Station",
    "Fryer Station",
]
FEATURE_NAMES = [
    "lag_1",
    "lag_2",
    "lag_3",
    "lag_7",
    "rolling_avg_3",
    "rolling_avg_7",
    "day_of_week",
    "is_weekend",
    "month",
]


def parse_date(d_str: str) -> datetime:
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%d/%m/%Y", "%d.%m.%Y"):
        try:
            return datetime.strptime(d_str, fmt)
        except ValueError:
            pass
    return datetime.today()


def normalize_date_str(raw_date: str) -> str:
    date_str = raw_date.split(" ")[0] if " " in raw_date else raw_date
    if "2036" in date_str:
        date_str = date_str.replace("2036", "2026")
    return date_str


# 1. Read & aggregate daily kitchen workload data
daily_data = defaultdict(lambda: defaultdict(int))
all_dates = set()

with open(input_file, mode="r", encoding="utf-8") as f:
    reader = csv.DictReader(f)
    for row in reader:
        date_str = normalize_date_str(row["Date"])
        station = row["Station"]
        qty = int(row["Quantity"])

        if station != "Bar & Beverage":
            daily_data[date_str]["Total_Kitchen_Food"] += qty
            daily_data[date_str][station] += qty

        all_dates.add(date_str)

sorted_dates = sorted(list(all_dates), key=parse_date)

# 2. Feature engineering (7-day lag & rolling context)
records = []
for i, curr_date in enumerate(sorted_dates):
    if i >= 7:
        dt = parse_date(curr_date)
        lags = [daily_data[sorted_dates[i - k]]["Total_Kitchen_Food"] for k in range(1, 8)]
        rolling_avg_3 = sum(lags[:3]) / 3.0
        rolling_avg_7 = sum(lags) / 7.0
        day_of_week = dt.weekday()
        is_weekend = 1 if day_of_week in [4, 5, 6] else 0
        month = dt.month

        records.append({
            "date": curr_date,
            "features": [
                lags[0],
                lags[1],
                lags[2],
                lags[6],
                rolling_avg_3,
                rolling_avg_7,
                day_of_week,
                is_weekend,
                month,
            ],
            "actual_total": daily_data[curr_date]["Total_Kitchen_Food"],
            "actual_stations": [daily_data[curr_date][s] for s in STATIONS],
        })

# 3. Chronological Train / Test Split (80% Train, 20% Test)
split = int(len(records) * 0.8)
train_set = records[:split]
test_set = records[split:]

X_train = np.array([r["features"] for r in train_set], dtype=float)
y_train = np.array([r["actual_total"] for r in train_set], dtype=float)
y_train_stations = np.array([r["actual_stations"] for r in train_set], dtype=float)

X_test = np.array([r["features"] for r in test_set], dtype=float)
y_test = np.array([r["actual_total"] for r in test_set], dtype=float)
y_test_stations = np.array([r["actual_stations"] for r in test_set], dtype=float)

X_all = np.array([r["features"] for r in records], dtype=float)
y_all = np.array([r["actual_total"] for r in records], dtype=float)

# 4. Train Primary XGBoost Regressor + Multi-Output Station XGBoost Regressor
xgb_params = dict(
    n_estimators=80,
    max_depth=2,
    learning_rate=0.05,
    subsample=0.8,
    colsample_bytree=0.8,
    reg_lambda=3.0,
    random_state=42,
)
xgb_model = XGBRegressor(**xgb_params)
xgb_model.fit(X_train, y_train)

multi_station_xgb = MultiOutputRegressor(XGBRegressor(**xgb_params))
multi_station_xgb.fit(X_train, y_train_stations)

# Baseline Random Forest Regressor for benchmark comparison
rf_baseline = RandomForestRegressor(n_estimators=100, max_depth=6, random_state=42)
rf_baseline.fit(X_train, y_train)


def evaluate_regression(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    mae_val = float(mean_absolute_error(y_true, y_pred))
    rmse_val = float(np.sqrt(mean_squared_error(y_true, y_pred)))
    denom = np.maximum(1.0, np.abs(y_true))
    mape_val = float(np.mean(np.abs((y_true - y_pred) / denom)) * 100.0)
    r2_val = float(r2_score(y_true, y_pred))
    return {
        "mae": round(mae_val, 2),
        "rmse": round(rmse_val, 2),
        "mape_pct": round(mape_val, 2),
        "r2_score": round(r2_val, 3),
    }


xgb_test_metrics = evaluate_regression(y_test, np.clip(xgb_model.predict(X_test), 0, None))
rf_test_metrics = evaluate_regression(y_test, np.clip(rf_baseline.predict(X_test), 0, None))

xgb_cv_mae = float(-cross_val_score(XGBRegressor(**xgb_params), X_all, y_all, cv=5, scoring="neg_mean_absolute_error").mean())
rf_cv_mae = float(-cross_val_score(RandomForestRegressor(n_estimators=100, max_depth=6, random_state=42), X_all, y_all, cv=5, scoring="neg_mean_absolute_error").mean())

station_preds_test = np.clip(multi_station_xgb.predict(X_test), 0, None)
station_maes = {
    st: round(float(mean_absolute_error(y_test_stations[:, idx], station_preds_test[:, idx])), 2)
    for idx, st in enumerate(STATIONS)
}

print("\n--- MODEL EVALUATION METRICS (TEST SET & 5-FOLD CV) ---")
print(f"XGBoost Regressor  | Test MAE: {xgb_test_metrics['mae']:.2f} | Test RMSE: {xgb_test_metrics['rmse']:.2f} | 5-Fold CV MAE: {xgb_cv_mae:.2f}")
print(f"RF Baseline        | Test MAE: {rf_test_metrics['mae']:.2f} | Test RMSE: {rf_test_metrics['rmse']:.2f} | 5-Fold CV MAE: {rf_cv_mae:.2f}")
print("Per-Station Multi-Output XGBoost Test MAE:", station_maes)
print("--------------------------------------------------------\n")

# 5. Persist trained XGBoost model bundle & metadata
bundle = {
    "model_name": "XGBoost Regressor (XGBRegressor)",
    "total_model": xgb_model,
    "station_multi_model": multi_station_xgb,
    "feature_names": FEATURE_NAMES,
    "stations": STATIONS,
    "xgb_params": xgb_params,
}
joblib.dump(bundle, model_bundle_path, compress=3)

feature_importances = {
    feat: round(float(imp), 4)
    for feat, imp in zip(FEATURE_NAMES, xgb_model.feature_importances_)
}

metadata = {
    "model_name": "XGBoost Regressor (XGBRegressor + Multi-Output Station Predictor)",
    "short_name": "XGBoost",
    "dataset_days_trained": len(sorted_dates),
    "engineered_samples": len(records),
    "train_samples": len(train_set),
    "test_samples": len(test_set),
    "features_used": FEATURE_NAMES,
    "hyperparameters": xgb_params,
    "mae": xgb_test_metrics["mae"],
    "rmse": xgb_test_metrics["rmse"],
    "mape": f"{xgb_test_metrics['mape_pct']:.1f}%",
    "r2_score": xgb_test_metrics["r2_score"],
    "cv_5fold_mae": round(xgb_cv_mae, 2),
    "station_test_mae": station_maes,
    "benchmark_comparison": {
        "xgboost_regressor": {**xgb_test_metrics, "cv_5fold_mae": round(xgb_cv_mae, 2)},
        "random_forest_baseline": {**rf_test_metrics, "cv_5fold_mae": round(rf_cv_mae, 2)},
    },
    "feature_importances": feature_importances,
    "trained_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
}

with open(metadata_path, "w", encoding="utf-8") as mf:
    json.dump(metadata, mf, indent=2)

# 6. Generate predictions with Multi-Output XGBRegressor & export CSVs
all_total_preds = np.clip(xgb_model.predict(X_all), 5.0, None)
all_station_preds = np.clip(multi_station_xgb.predict(X_all), 0.0, None)

export_rows = []
for r, tot_pred, st_preds in zip(records, all_total_preds, all_station_preds):
    export_rows.append({
        "Date": r["date"],
        "Actual_Total_Load": r["actual_total"],
        "Predicted_Total_Load": round(float(tot_pred), 1),
        "Hot_Kitchen_Est_Load": round(float(st_preds[0]), 1),
        "Grill_Est_Load": round(float(st_preds[1]), 1),
        "Cold_Salad_Est_Load": round(float(st_preds[2]), 1),
        "Pizza_Est_Load": round(float(st_preds[3]), 1),
        "Fryer_Est_Load": round(float(st_preds[4]), 1),
    })

for out_path in output_paths:
    if os.path.exists(os.path.dirname(out_path)):
        with open(out_path, mode="w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=export_rows[0].keys())
            writer.writeheader()
            writer.writerows(export_rows)
        print(f"Exported XGBoost predictions to '{out_path}' ({len(export_rows)} rows).")

print(f"Saved XGBRegressor model bundle to '{model_bundle_path}'.")
print(f"Saved model evaluation metadata to '{metadata_path}'.")

import os
import csv
import json
import math
import joblib
import numpy as np
from datetime import datetime
from collections import defaultdict
from sklearn.ensemble import IsolationForest

print("=== SPRINT 3: KITCHEN BOTTLENECK & SURGE ANOMALY DETECTION (IsolationForest) ===")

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
    os.path.join(BASE_DIR, "kitchen_bottlenecks_detected.csv"),
    os.path.join(DATA_DIR, "kitchen_bottlenecks_detected.csv"),
]
bundle_path = os.path.join(SAVED_MODELS_DIR, "kitchen_bottleneck_isoforest.joblib")
metadata_path = os.path.join(SAVED_MODELS_DIR, "kitchen_bottleneck_isoforest_metadata.json")

STATIONS = [
    "Hot Kitchen / Saute",
    "Grill Station",
    "Cold & Salad Station",
    "Pizza Station",
    "Fryer Station",
]
DEFAULT_COOKS_MAP = {
    "Hot Kitchen / Saute": 3,
    "Grill Station": 2,
    "Cold & Salad Station": 1,
    "Pizza Station": 3,
    "Fryer Station": 1,
}


def normalize_date_str(raw_date: str) -> str:
    date_str = raw_date.split(" ")[0] if " " in raw_date else raw_date
    if "2036" in date_str:
        date_str = date_str.replace("2036", "2026")
    return date_str


# 1. Read processed sales dataset & aggregate daily station loads
daily_station_load = defaultdict(lambda: defaultdict(int))
all_dates = set()

with open(input_file, mode="r", encoding="utf-8") as f:
    reader = csv.DictReader(f)
    for row in reader:
        date_str = normalize_date_str(row["Date"])
        station = row["Station"]
        qty = int(row["Quantity"])
        if station != "Bar & Beverage":
            daily_station_load[date_str][station] += qty
            all_dates.add(date_str)

sorted_dates = sorted(list(all_dates))

# 2. Compute statistical baseline (Mean + 1.5 * StdDev) for reference comparison
station_stats = {}
for st in STATIONS:
    values = [daily_station_load[d][st] for d in sorted_dates]
    mean = sum(values) / len(values)
    median = float(np.median(values))
    variance = sum((x - mean) ** 2 for x in values) / len(values)
    std_dev = math.sqrt(variance)
    stat_threshold = round(mean + 1.5 * std_dev, 1)
    station_stats[st] = {
        "mean": round(mean, 1),
        "median": round(median, 1),
        "std_dev": round(std_dev, 1),
        "stat_threshold": stat_threshold,
    }

# 3. Train Joint Multi-Station Daily IsolationForest (Unsupervised Anomaly Detection)
X_daily = np.array(
    [[daily_station_load[d][st] for st in STATIONS] for d in sorted_dates],
    dtype=float,
)
daily_multistation_iso = IsolationForest(
    n_estimators=150,
    contamination=0.12,
    random_state=42,
)
daily_multistation_iso.fit(X_daily)
daily_iso_preds = daily_multistation_iso.predict(X_daily)
daily_iso_scores = daily_multistation_iso.decision_function(X_daily)

# 4. Train Per-Station Daily IsolationForest & Per-Station KDS Concurrent Queue IsolationForest
daily_station_models = {}
kds_station_models = {}
kds_station_medians = {}
kds_learned_thresholds = {}

for st in STATIONS:
    cooks = DEFAULT_COOKS_MAP[st]
    # Per-station daily distribution model
    st_daily_vals = np.array([[daily_station_load[d][st]] for d in sorted_dates], dtype=float)
    st_daily_iso = IsolationForest(n_estimators=120, contamination=0.10, random_state=42)
    st_daily_iso.fit(st_daily_vals)
    daily_station_models[st] = st_daily_iso

    # Concurrent KDS prep-window samples derived from the 92 daily observations
    # Steady service (~1/14 daily share) & busy rush window (~1/8 daily share)
    X_kds = []
    for d in sorted_dates:
        dq = daily_station_load[d][st]
        q_norm = max(0, round(dq / 14.0))
        q_busy = max(0, round(dq / 8.0))
        X_kds.append([q_norm, cooks, round(q_norm / cooks, 2)])
        X_kds.append([q_busy, cooks, round(q_busy / cooks, 2)])

    X_kds_arr = np.array(X_kds, dtype=float)
    med_q = float(np.median(X_kds_arr[:, 0]))
    kds_iso = IsolationForest(n_estimators=120, contamination=0.06, random_state=42)
    kds_iso.fit(X_kds_arr)

    # Determine lowest upper-tail dish count flagged as anomaly (-1) by IsolationForest
    learned_min_surge = None
    for q_test in range(1, 30):
        pred = int(kds_iso.predict([[q_test, cooks, q_test / cooks]])[0])
        if pred == -1 and q_test > max(1.0, med_q):
            learned_min_surge = q_test
            break
    if learned_min_surge is None:
        learned_min_surge = int(max(3, round(med_q + 2)))

    kds_station_models[st] = kds_iso
    kds_station_medians[st] = med_q
    kds_learned_thresholds[st] = learned_min_surge

print("\n--- ISOLATION FOREST KDS LEARNED UPPER-TAIL THRESHOLDS ---")
for st in STATIONS:
    print(
        f" * {st:<22}: Cooks={DEFAULT_COOKS_MAP[st]} | Median Window={kds_station_medians[st]} "
        f"| IsolationForest Surge Cutoff >= {kds_learned_thresholds[st]} dishes "
        f"| Daily Stat Ref={station_stats[st]['stat_threshold']}"
    )

# 5. Detect Daily Bottlenecks using IsolationForest (upper-tail surge filter)
results = []
bottleneck_counts = defaultdict(int)
iso_daily_anomaly_days = 0

for idx, d in enumerate(sorted_dates):
    day_bottlenecks = []
    station_loads = {}
    joint_flag = int(daily_iso_preds[idx])
    joint_score = round(float(daily_iso_scores[idx]), 4)
    if joint_flag == -1:
        iso_daily_anomaly_days += 1

    for st in STATIONS:
        load = daily_station_load[d][st]
        station_loads[st] = load
        st_pred = int(daily_station_models[st].predict([[load]])[0])
        # Upper-tail overload: flagged by station IsolationForest AND above mean (avoids flagging 0-dish days)
        if (st_pred == -1 and load > station_stats[st]["mean"]) or (
            joint_flag == -1 and load > station_stats[st]["stat_threshold"]
        ):
            day_bottlenecks.append(st)
            bottleneck_counts[st] += 1

    is_severe = 1 if (len(day_bottlenecks) >= 2 or (joint_flag == -1 and len(day_bottlenecks) >= 1)) else 0
    primary_bottleneck = day_bottlenecks[0] if day_bottlenecks else "None"

    results.append({
        "Date": d,
        "Hot_Kitchen_Load": station_loads["Hot Kitchen / Saute"],
        "Grill_Load": station_loads["Grill Station"],
        "Cold_Salad_Load": station_loads["Cold & Salad Station"],
        "Pizza_Load": station_loads["Pizza Station"],
        "Fryer_Load": station_loads["Fryer Station"],
        "IsolationForest_Anomaly": 1 if joint_flag == -1 else 0,
        "IsolationForest_Score": joint_score,
        "Bottleneck_Stations": ", ".join(day_bottlenecks) if day_bottlenecks else "None",
        "Primary_Bottleneck": primary_bottleneck,
        "Is_Severe_Anomaly": is_severe,
    })

# 6. Save CSV outputs & persist IsolationForest bundle + metadata
for out_path in output_paths:
    if os.path.exists(os.path.dirname(out_path)):
        with open(out_path, mode="w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=results[0].keys())
            writer.writeheader()
            writer.writerows(results)
        print(f"Exported IsolationForest bottleneck analysis to '{out_path}' ({len(results)} days).")

bundle = {
    "model_name": "IsolationForest (Multi-Station & KDS Queue Anomaly Detector)",
    "stations": STATIONS,
    "default_cooks_map": DEFAULT_COOKS_MAP,
    "daily_multistation_iso": daily_multistation_iso,
    "daily_station_models": daily_station_models,
    "kds_station_models": kds_station_models,
    "kds_station_medians": kds_station_medians,
    "kds_learned_thresholds": kds_learned_thresholds,
    "station_stats": station_stats,
}
joblib.dump(bundle, bundle_path, compress=3)

metadata = {
    "model_name": "IsolationForest (Unsupervised Anomaly & Surge Detection)",
    "algorithm": "sklearn.ensemble.IsolationForest",
    "dataset_days_analyzed": len(sorted_dates),
    "joint_daily_anomaly_days": iso_daily_anomaly_days,
    "bottleneck_frequency_by_station": dict(bottleneck_counts),
    "kds_learned_thresholds": kds_learned_thresholds,
    "kds_station_medians": kds_station_medians,
    "station_daily_stats": station_stats,
    "hyperparameters": {
        "daily_n_estimators": 150,
        "daily_contamination": 0.12,
        "kds_n_estimators": 120,
        "kds_contamination": 0.06,
        "random_state": 42,
    },
    "trained_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
}
with open(metadata_path, "w", encoding="utf-8") as mf:
    json.dump(metadata, mf, indent=2)

print(f"Saved IsolationForest bundle to '{bundle_path}'.")
print(f"Saved IsolationForest metadata to '{metadata_path}'.")
print("\nBottleneck Frequency Breakdown (IsolationForest):")
for st, cnt in bottleneck_counts.items():
    print(f" - {st}: {cnt} overload anomaly days detected")

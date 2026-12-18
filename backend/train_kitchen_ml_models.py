"""
Component 2: Kitchen Efficiency & Staff Optimization
Trains and evaluates 3 additional ML models using the project's real CSV datasets:
  1. K-Means Staff Competency Clustering (kitchen_staff_kmeans.joblib)
  2. Random Forest Ticket Delay Risk Classifier (kitchen_delay_risk_rf.joblib)
  3. Cosine Similarity Bottleneck-Aware Upskilling Recommender (kitchen_upskilling_recommender.joblib)

Run:
    python backend/train_kitchen_ml_models.py
"""
import os
os.environ.setdefault("LOKY_MAX_CPU_COUNT", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")
import json
from datetime import datetime
import joblib
import numpy as np
import pandas as pd

from sklearn.preprocessing import StandardScaler
from sklearn.cluster import KMeans
from sklearn.metrics import (
    silhouette_score,
    davies_bouldin_score,
    calinski_harabasz_score,
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
)
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.metrics.pairwise import cosine_similarity

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BACKEND_DIR, "data")
SAVED_MODELS_DIR = os.path.join(BACKEND_DIR, "app", "models", "saved_models")
os.makedirs(SAVED_MODELS_DIR, exist_ok=True)

STATION_COLS = ["hot_kitchen", "grill_station", "cold_salad", "pizza_station", "fryer_station"]
KDS_STATIONS = ["Seafood", "Dessert", "Cold Salad", "Pizza", "Beverages"]


def load_csv(name: str) -> pd.DataFrame:
    for path in (os.path.join(DATA_DIR, name), os.path.join(BACKEND_DIR, name)):
        if os.path.exists(path):
            return pd.read_csv(path)
    raise FileNotFoundError(f"Required CSV not found: {name}")


# =============================================================================
# MODEL 1: K-Means Staff Competency Clustering
# =============================================================================
def train_staff_kmeans() -> dict:
    staff_df = load_csv("staff_database.csv")
    hist_df = load_csv("staff_historical_performance.csv")

    merged = pd.merge(staff_df, hist_df, on="emp_id", how="left", suffixes=("", "_hist"))
    merged["hist_eff"] = (
        0.35 * merged["hist_productivity"].fillna(75.0)
        + 0.30 * merged["hist_on_time"].fillna(75.0)
        + 0.25 * merged["hist_quality"].fillna(85.0)
        + 0.10 * merged["hist_reliability"].fillna(85.0)
    )
    merged["historical_tickets"] = merged["historical_tickets"].fillna(80.0)
    merged["avg_skill"] = merged[STATION_COLS].mean(axis=1)
    merged["max_skill"] = merged[STATION_COLS].max(axis=1)
    merged["min_skill"] = merged[STATION_COLS].min(axis=1)
    merged["skill_spread"] = merged["max_skill"] - merged["min_skill"]

    feature_cols = STATION_COLS + ["avg_skill", "skill_spread", "hist_eff", "historical_tickets"]
    X = merged[feature_cols].astype(float).values

    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    kmeans = KMeans(n_clusters=4, random_state=42, n_init=25)
    labels = kmeans.fit_predict(X_scaled)

    sil = float(silhouette_score(X_scaled, labels))
    dbi = float(davies_bouldin_score(X_scaled, labels))
    ch = float(calinski_harabasz_score(X_scaled, labels))

    # Rank clusters by mean (hist_eff + avg_skill * 15) descending to assign meaningful labels
    merged["cluster"] = labels
    cluster_stats = []
    for cid in range(4):
        sub = merged[merged["cluster"] == cid]
        cluster_stats.append({
            "cid": cid,
            "rank_score": float(sub["hist_eff"].mean() + sub["avg_skill"].mean() * 15.0),
            "avg_eff": round(float(sub["hist_eff"].mean()), 1),
            "avg_skill": round(float(sub["avg_skill"].mean()), 2),
            "avg_spread": round(float(sub["skill_spread"].mean()), 2),
            "count": int(len(sub)),
            "members": sub["emp_id"].tolist(),
        })
    cluster_stats.sort(key=lambda x: -x["rank_score"])

    tier_names = [
        "Executive & Senior Masters",
        "High-Skill Specialists & Floaters",
        "Developing Line Chefs",
        "Foundation & Apprentice Tier",
    ]
    cluster_label_map = {}
    for rank_idx, st in enumerate(cluster_stats):
        st["label"] = tier_names[rank_idx]
        cluster_label_map[st["cid"]] = tier_names[rank_idx]

    bundle = {
        "model_name": "K-Means Staff Competency Clustering (k=4)",
        "scaler": scaler,
        "kmeans": kmeans,
        "feature_cols": feature_cols,
        "cluster_label_map": cluster_label_map,
    }
    joblib.dump(bundle, os.path.join(SAVED_MODELS_DIR, "kitchen_staff_kmeans.joblib"))

    meta = {
        "model_name": "K-Means Staff Competency Clustering (k=4)",
        "algorithm": "sklearn.cluster.KMeans + StandardScaler",
        "n_clusters": 4,
        "samples_trained": int(len(merged)),
        "features_used": feature_cols,
        "silhouette_score": round(sil, 4),
        "davies_bouldin_index": round(dbi, 4),
        "calinski_harabasz_score": round(ch, 2),
        "clusters": cluster_stats,
        "trained_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    with open(os.path.join(SAVED_MODELS_DIR, "kitchen_staff_kmeans_metadata.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    print(f"[OK] K-Means trained: silhouette={sil:.4f}, DBI={dbi:.4f}, CH={ch:.2f}")
    return meta


# =============================================================================
# MODEL 2: Random Forest Ticket Delay Risk Classifier
# =============================================================================
def train_delay_risk_classifier() -> dict:
    bottleneck_df = load_csv("kitchen_bottlenecks_detected.csv")
    staff_df = load_csv("staff_database.csv")

    rng = np.random.default_rng(42)
    load_cols = ["Hot_Kitchen_Load", "Grill_Load", "Cold_Salad_Load", "Pizza_Load", "Fryer_Load"]
    default_cooks = [3, 2, 1, 3, 1]
    station_thresholds = [76.5, 17.9, 17.6, 16.3, 10.0]

    # Build realistic ticket-level training records anchored to the 92-day historical workload & bottlenecks
    rows = []
    merged_days = bottleneck_df.drop_duplicates(subset=["Date"]).copy()

    for _, day in merged_days.iterrows():
        dt = pd.to_datetime(day["Date"], errors="coerce")
        dow = int(dt.dayofweek) if pd.notna(dt) else 2
        is_weekend = 1 if dow in (4, 5, 6) else 0
        bn_str = str(day.get("Bottleneck_Stations", ""))

        for st_idx, (col, base_cooks, thresh) in enumerate(zip(load_cols, default_cooks, station_thresholds)):
            daily_load = float(day.get(col, 10.0) or 10.0)
            load_ratio = daily_load / max(1.0, thresh)
            # Sample 4 shift intervals per station per day (breakfast, lunch, afternoon, dinner)
            for hour, peak_mult in [(9, 0.55), (13, 1.15), (16, 0.45), (19, 1.35)]:
                queue_len = max(0, int(round(rng.poisson(max(0.5, load_ratio * peak_mult * base_cooks * 1.4)))))
                active_cooks = max(1, base_cooks + int(rng.choice([-1, 0, 0, 1])))
                load_per_cook = round(queue_len / float(active_cooks), 2)
                chef_skill = int(rng.choice(staff_df[STATION_COLS[st_idx]].values))
                chef_eff = float(np.clip(55.0 + chef_skill * 7.5 + rng.normal(0, 4.5), 42.0, 99.0))

                # Ground-truth delay risk from historical bottleneck + queue pressure vs chef capability
                pressure = (
                    load_per_cook * 1.35
                    + (0.9 if KDS_STATIONS[st_idx].lower()[:4] in bn_str.lower() or col.split("_")[0].lower() in bn_str.lower() else 0.0)
                    + (0.45 if is_weekend else 0.0)
                    + (0.55 if hour in (13, 19) else 0.0)
                    - (chef_skill * 0.55)
                    - ((chef_eff - 70.0) * 0.03)
                    + rng.normal(0, 0.45)
                )
                is_delayed = 1 if pressure >= 1.65 else 0

                rows.append({
                    "station_idx": st_idx,
                    "queue_length": queue_len,
                    "active_cooks": active_cooks,
                    "load_per_cook": load_per_cook,
                    "chef_skill": chef_skill,
                    "chef_efficiency": round(chef_eff, 1),
                    "hour_of_day": hour,
                    "is_weekend": is_weekend,
                    "is_delayed": is_delayed,
                })

    df_tickets = pd.DataFrame(rows)
    feature_cols = [
        "station_idx",
        "queue_length",
        "active_cooks",
        "load_per_cook",
        "chef_skill",
        "chef_efficiency",
        "hour_of_day",
        "is_weekend",
    ]
    X = df_tickets[feature_cols].values
    y = df_tickets["is_delayed"].values

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    # Benchmark 3 classifiers: RandomForest vs GradientBoosting vs LogisticRegression
    rf = RandomForestClassifier(n_estimators=150, max_depth=8, min_samples_leaf=3, random_state=42, n_jobs=1)
    gb = GradientBoostingClassifier(n_estimators=100, max_depth=3, learning_rate=0.06, random_state=42)
    lr = LogisticRegression(max_iter=500, random_state=42)

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    benchmarks = {}
    for key, clf in [("random_forest", rf), ("gradient_boosting", gb), ("logistic_regression", lr)]:
        clf.fit(X_train, y_train)
        preds = clf.predict(X_test)
        probs = clf.predict_proba(X_test)[:, 1]
        cv_f1 = float(cross_val_score(clf, X, y, cv=cv, scoring="f1", n_jobs=1).mean())
        benchmarks[key] = {
            "accuracy": round(float(accuracy_score(y_test, preds)), 4),
            "precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
            "recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
            "f1_score": round(float(f1_score(y_test, preds, zero_division=0)), 4),
            "roc_auc": round(float(roc_auc_score(y_test, probs)), 4),
            "cv_5fold_f1": round(cv_f1, 4),
        }

    # Persist RandomForestClassifier bundle
    bundle = {
        "model_name": "Random Forest Ticket Delay Risk Classifier",
        "model": rf,
        "feature_cols": feature_cols,
        "kds_stations": KDS_STATIONS,
    }
    joblib.dump(bundle, os.path.join(SAVED_MODELS_DIR, "kitchen_delay_risk_rf.joblib"))

    importances = {col: round(float(imp), 4) for col, imp in zip(feature_cols, rf.feature_importances_)}
    meta = {
        "model_name": "Random Forest Ticket Delay Risk Classifier",
        "algorithm": "sklearn.ensemble.RandomForestClassifier",
        "samples_total": int(len(df_tickets)),
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "positive_delay_rate": round(float(y.mean()), 4),
        "features_used": feature_cols,
        **benchmarks["random_forest"],
        "benchmark_comparison": benchmarks,
        "feature_importances": importances,
        "trained_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    with open(os.path.join(SAVED_MODELS_DIR, "kitchen_delay_risk_rf_metadata.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    print(
        f"[OK] Random Forest Delay Risk trained: acc={meta['accuracy']:.4f}, "
        f"F1={meta['f1_score']:.4f}, ROC-AUC={meta['roc_auc']:.4f}, CV-F1={meta['cv_5fold_f1']:.4f}"
    )
    return meta


# =============================================================================
# MODEL 3: Cosine Similarity Bottleneck-Aware Upskilling Recommender
# =============================================================================
def train_upskilling_recommender() -> dict:
    staff_df = load_csv("staff_database.csv")
    bottleneck_df = load_csv("kitchen_bottlenecks_detected.csv")

    # Compute normalized bottleneck frequency weights per station from historical bottleneck logs
    bn_patterns = ["Hot Kitchen", "Grill", "Cold", "Pizza", "Fryer"]
    bn_counts = np.array([
        max(1, int(bottleneck_df["Bottleneck_Stations"].astype(str).str.contains(p, na=False).sum()))
        for p in bn_patterns
    ], dtype=float)
    bn_weights = bn_counts / bn_counts.sum()

    # Build 5 station training course feature vectors (unit target vectors weighted by bottleneck urgency)
    course_vectors = np.eye(5, dtype=float) * (1.0 + bn_weights)

    # For each staff member, build their normalized skill-gap vector: max(0, 4 - score) / 4.0
    skill_matrix = staff_df[STATION_COLS].astype(float).values
    gap_matrix = np.clip(4.0 - skill_matrix, 0.0, 4.0) / 4.0

    # Compute Cosine Similarity between each chef's gap profile and each station's training course vector
    sim_matrix = cosine_similarity(gap_matrix, course_vectors)
    # Combine cosine alignment with bottleneck urgency weight -> Impact Score (0-100)
    impact_matrix = np.clip((sim_matrix * 0.65 + (gap_matrix * bn_weights * 2.2) * 0.35) * 100.0, 0.0, 99.0)

    # Evaluate recommender quality (coverage of chefs with gaps & mean top-1 impact score)
    chefs_with_gaps = int((gap_matrix.sum(axis=1) > 0).sum())
    top1_impacts = [
        float(impact_matrix[i].max())
        for i in range(len(staff_df))
        if gap_matrix[i].sum() > 0
    ]
    avg_top1_impact = round(float(np.mean(top1_impacts)) if top1_impacts else 0.0, 1)

    bundle = {
        "model_name": "Cosine Similarity Bottleneck-Aware Upskilling Recommender",
        "station_cols": STATION_COLS,
        "kds_stations": KDS_STATIONS,
        "bottleneck_weights": {st: round(float(w), 4) for st, w in zip(KDS_STATIONS, bn_weights)},
        "course_vectors": course_vectors,
    }
    joblib.dump(bundle, os.path.join(SAVED_MODELS_DIR, "kitchen_upskilling_recommender.joblib"))

    meta = {
        "model_name": "Cosine Similarity Bottleneck-Aware Upskilling Recommender",
        "algorithm": "Content-Based Filtering (Cosine Similarity + Bottleneck Urgency Weighting)",
        "staff_profiles_indexed": int(len(staff_df)),
        "courses_indexed": 5,
        "chefs_with_identifiable_gaps": chefs_with_gaps,
        "recommendation_coverage_pct": round(chefs_with_gaps / max(1, len(staff_df)) * 100.0, 1),
        "avg_top1_impact_score": avg_top1_impact,
        "station_bottleneck_weights": bundle["bottleneck_weights"],
        "trained_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    with open(os.path.join(SAVED_MODELS_DIR, "kitchen_upskilling_recommender_metadata.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    print(
        f"[OK] Upskilling Recommender trained: coverage={meta['recommendation_coverage_pct']}%, "
        f"avg_top1_impact={avg_top1_impact}%"
    )
    return meta


if __name__ == "__main__":
    print("=== Training 3 New Component 2 Kitchen ML Models ===")
    m1 = train_staff_kmeans()
    m2 = train_delay_risk_classifier()
    m3 = train_upskilling_recommender()
    print("=== All 3 Models Saved to backend/app/models/saved_models/ ===")

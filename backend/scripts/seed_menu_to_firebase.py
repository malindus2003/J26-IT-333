"""
Seed Option A Curated Menu Catalog (30 Dishes) into Firebase Realtime Database (/menu_items).

Includes:
- 8 Core Restaurant Dishes (menu-01 .. menu-08 from orders.py with full recipe BOM)
- Top 22 Empirical Trincomalee POS Dishes across Bar, Kitchen, Pizza, and Desserts
  (with prices, stations, prep times, and BOM ingredients)

Preserves any custom user-added dishes already stored in Firebase /menu_items.
Usage:
  backend/.venv/Scripts/python.exe backend/scripts/seed_menu_to_firebase.py
"""

import os
import re
import sys
from datetime import datetime
import pandas as pd

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BACKEND_DIR = os.path.join(PROJECT_ROOT, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.services.firebase_service import firebase_service
from app.routers.orders import MENU_ITEMS, classify_item


TRINCO_SUMMARY_CSV = os.path.join(BACKEND_DIR, "app", "data", "trinco_sales_summary_by_date.csv")

# Per-category quotas for a clean 22-dish Trinco empirical selection (+ 8 core dishes = 30 total)
CATEGORY_QUOTAS = {
    "Kitchen": 7,
    "Pizza": 5,
    "Desserts": 5,
    "Bar": 5,
}


def build_option_a_seed_items() -> list:
    """Builds the 30-dish Option A catalog ready for Firebase /menu_items."""
    seeded = []
    seen_names = set()

    # 1. Core 8 restaurant dishes (menu-01 .. menu-08)
    for item in MENU_ITEMS:
        entry = {
            **item,
            "status": item.get("status", "Available"),
            "branch_id": "branch-trincomalee",
            "seeded_source": "core_restaurant_menu",
            "updated_at": datetime.now().isoformat(),
        }
        seeded.append(entry)
        seen_names.add(re.sub(r"\s+", " ", item["name"]).strip().lower())

    # 2. Top 22 Trincomalee empirical dishes across Kitchen, Pizza, Desserts, Bar
    if os.path.exists(TRINCO_SUMMARY_CSV):
        df = pd.read_csv(TRINCO_SUMMARY_CSV)
        agg = (
            df.groupby(["Item", "POS_Category"], as_index=False)
            .agg(
                total_qty=("Total_Quantity", "sum"),
                days_ordered=("Date", "nunique"),
                unit_price=("Unit_Price", "median"),
            )
            .sort_values("total_qty", ascending=False)
        )

        idx_counter = 1
        for pos_cat, limit in CATEGORY_QUOTAS.items():
            subset = agg[agg["POS_Category"] == pos_cat]
            picked = 0
            for _, row in subset.iterrows():
                if picked >= limit:
                    break
                raw_name = str(row["Item"]).strip()
                clean_check = re.sub(r"^\d+\s*", "", raw_name).strip().lower()
                if raw_name.lower() in seen_names or clean_check in seen_names:
                    continue
                seen_names.add(raw_name.lower())
                seen_names.add(clean_check)

                cat, st_id, st_name, img, bom = classify_item(clean_check)
                # Refine category for Trinco empirical items
                if pos_cat == "Desserts":
                    cat = "Dessert"
                elif pos_cat == "Pizza":
                    cat = "Pizza"
                elif pos_cat == "Bar" and cat not in ["Beverage", "Alcoholic Beverage", "Non-Alcoholic Beverage"]:
                    cat = "Alcoholic Beverage" if any(k in clean_check for k in ["beer", "wine", "rum", "gin", "vodka", "cocktail", "arrack"]) else "Non-Alcoholic Beverage"

                avg_daily = max(6, int(round((float(row["total_qty"]) / 270.0) * 3.0)))
                seeded.append({
                    "id": f"trinco-{idx_counter:02d}",
                    "name": raw_name,
                    "category": cat,
                    "pos_category": pos_cat,
                    "price_lkr": float(row["unit_price"]),
                    "prep_time_mins": 12 if pos_cat == "Pizza" else (14 if pos_cat == "Kitchen" else 6),
                    "station_id": st_id,
                    "station_name": st_name,
                    "image_url": img,
                    "description": f"Empirical Trincomalee menu favorite ({int(row['total_qty']):,} portions sold across {int(row['days_ordered'])} days).",
                    "recipe_bom": bom,
                    "current_stock": max(8, int(avg_daily * 0.45)),
                    "historical_avg": avg_daily,
                    "status": "Available",
                    "branch_id": "branch-trincomalee",
                    "seeded_source": "trinco_empirical_top22",
                    "updated_at": datetime.now().isoformat(),
                })
                idx_counter += 1
                picked += 1

    return seeded


def main():
    print("=" * 65)
    print("  SEEDING OPTION A MENU CATALOG TO FIREBASE (/menu_items)")
    print("=" * 65)

    if not firebase_service.is_connected:
        print("[!] Firebase is not connected (check firebase_service_account.json / FIREBASE_DATABASE_URL).")
        return 1

    existing = firebase_service.get_menu_items() or {}
    print(f"[1] Existing records in Firebase /menu_items: {len(existing)}")

    seed_items = build_option_a_seed_items()
    print(f"[2] Prepared Option A catalog: {len(seed_items)} dishes")

    saved_count = 0
    for item in seed_items:
        item_id = item["id"]
        # Preserve any user-edited status if the item already exists in Firebase
        if item_id in existing and isinstance(existing[item_id], dict):
            if "status" in existing[item_id]:
                item["status"] = existing[item_id]["status"]
        ok = firebase_service.save_menu_item(item_id, item)
        if ok:
            saved_count += 1
            print(f"    [OK] {item_id:<10} | {item['category']:<22} | LKR {item['price_lkr']:>7.0f} | {item['name']}")
        else:
            print(f"    [FAIL] Failed to save {item_id}: {item['name']}")
            return 1

    after = firebase_service.get_menu_items() or {}
    print(f"\n[3] Seed complete: {saved_count}/{len(seed_items)} items saved.")
    print(f"    Total records now in Firebase /menu_items: {len(after)}")
    print("=" * 65)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

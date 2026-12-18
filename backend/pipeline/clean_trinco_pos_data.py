"""
Data Cleaning & Daily Aggregation Pipeline for Trincomalee POS Dataset
Reads raw Loyverse POS export (including 100-day synthetic gap-fill):
  backend/app/data/receipts-by-item-2026-03-13-2026-12-07.csv

Cleaning steps:
1. Parse timestamps with dayfirst=True (DD/MM/YYYY HH:MM) into ISO date + hour.
2. Filter to Receipt type == 'Sale' (excludes 214 Refund rows with negative qty).
3. Preserve repeated line items on receipts (do NOT drop exact duplicates, as POS logs
   repeated single-item taps as separate identical rows).
4. Normalize item names (HTML entity unescape, Unicode NFKC, whitespace normalization).
5. Compute clean unit_price = Gross sales / Quantity and drop empty POS metadata columns.
6. Tag synthetic vs real POS operating dates for transparent auditability.
7. Aggregate to daily item-level summary compatible with the demand forecasting pipeline.

Outputs:
- backend/app/data/trinco_sales_cleaned.csv
- backend/app/data/trinco_sales_summary_by_date.csv
"""

import html
import os
import re
import unicodedata
import pandas as pd


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(SCRIPT_DIR, "..", "app", "data")

RAW_CSV = os.path.join(DATA_DIR, "receipts-by-item-2026-03-13-2026-12-07.csv")
CLEANED_CSV = os.path.join(DATA_DIR, "trinco_sales_cleaned.csv")
SUMMARY_CSV = os.path.join(DATA_DIR, "trinco_sales_summary_by_date.csv")


def normalize_item_name(name: str) -> str:
    """Normalizes HTML entities, Unicode forms, and extra whitespace in menu item names."""
    text = html.unescape(str(name))
    text = unicodedata.normalize("NFKC", text)
    return re.sub(r"\s+", " ", text).strip()


def is_synthetic_date(date_str: str) -> int:
    """Marks the 100 gap-filled synthetic days vs the 170 real POS operating days."""
    if date_str < "2026-06-02":
        return 1
    if date_str == "2026-06-04":
        return 1
    if "2026-10-21" <= date_str <= "2026-11-07":
        return 1
    return 0


def clean_and_aggregate() -> None:
    print("=" * 65)
    print("  DATA CLEANING PIPELINE: TRINCO POS DATASET (270 DAYS)")
    print("=" * 65)

    if not os.path.exists(RAW_CSV):
        raise FileNotFoundError(f"Raw CSV not found: {RAW_CSV}")

    df = pd.read_csv(RAW_CSV, low_memory=False)
    raw_rows = len(df)
    print(f"[1] Loaded raw rows: {raw_rows:,}")

    # 1. Parse Date (DD/MM/YYYY HH:MM)
    df["dt"] = pd.to_datetime(df["Date"], dayfirst=True, format="mixed", errors="coerce")
    bad_dates = int(df["dt"].isna().sum())
    if bad_dates > 0:
        print(f"    [!] Dropping {bad_dates} rows with unparseable dates")
        df = df.dropna(subset=["dt"]).copy()

    df["Date_ISO"] = df["dt"].dt.strftime("%Y-%m-%d")
    df["Hour"] = df["dt"].dt.hour

    # 2. Separate Sales vs Refunds
    refund_rows = int((df["Receipt type"] != "Sale").sum())
    df = df[df["Receipt type"] == "Sale"].copy()
    print(f"[2] Excluded non-Sale (Refund) rows: {refund_rows:,} -> Remaining Sale rows: {len(df):,}")

    # 3. Validate numeric quantities & gross sales
    df["Quantity"] = pd.to_numeric(df["Quantity"], errors="coerce")
    df["Gross sales"] = pd.to_numeric(df["Gross sales"], errors="coerce")
    df["Discounts"] = pd.to_numeric(df["Discounts"], errors="coerce").fillna(0)
    df["Net sales"] = pd.to_numeric(df["Net sales"], errors="coerce").fillna(0)

    invalid_num = df["Quantity"].isna() | df["Gross sales"].isna() | (df["Quantity"] <= 0) | (df["Gross sales"] <= 0)
    if invalid_num.any():
        print(f"    [!] Dropping {int(invalid_num.sum())} rows with invalid/non-positive Quantity or Gross sales")
        df = df[~invalid_num].copy()

    # 4. Normalize Item names and Categories
    raw_unique_items = df["Item"].nunique()
    df["Item"] = df["Item"].map(normalize_item_name)
    df["Category"] = df["Category"].astype(str).str.strip()
    clean_unique_items = df["Item"].nunique()
    print(f"[3] Normalized Item names: {raw_unique_items} -> {clean_unique_items} unique items")

    # 5. Compute clean Unit Price from Gross sales / Quantity
    df["Unit_Price"] = (df["Gross sales"] / df["Quantity"]).round(2)
    df["Is_Synthetic_Day"] = df["Date_ISO"].map(is_synthetic_date)

    # 6. Save cleaned transaction-level dataset (dropping empty POS columns)
    cleaned_cols = [
        "Date_ISO", "Hour", "Receipt number", "Category", "SKU", "Item",
        "Quantity", "Unit_Price", "Gross sales", "Discounts", "Net sales",
        "POS", "Store", "Is_Synthetic_Day"
    ]
    cleaned_df = df[cleaned_cols].rename(columns={
        "Date_ISO": "Date",
        "Receipt number": "Receipt_Number",
        "Category": "POS_Category",
        "Gross sales": "Total_Price",
        "Net sales": "Net_Sales",
    }).sort_values(["Date", "Hour", "Item"]).reset_index(drop=True)

    cleaned_df.to_csv(CLEANED_CSV, index=False)
    print(f"[4] Saved cleaned line-item data -> {os.path.basename(CLEANED_CSV)} ({len(cleaned_df):,} rows)")

    # 7. Aggregate to daily item-level summary
    # Note: Using median Unit_Price per (Date, Item) to handle any price edits cleanly
    summary_df = (
        cleaned_df.groupby(["Date", "Item"], as_index=False)
        .agg(
            POS_Category=("POS_Category", "first"),
            Total_Quantity=("Quantity", "sum"),
            Unit_Price=("Unit_Price", "median"),
            Total_Sales=("Total_Price", "sum"),
            Is_Synthetic_Day=("Is_Synthetic_Day", "max"),
        )
        .sort_values(["Date", "Item"])
        .reset_index(drop=True)
    )
    summary_df["Total_Quantity"] = summary_df["Total_Quantity"].astype(int)
    summary_df.to_csv(SUMMARY_CSV, index=False)

    # 8. Print Cleaning & Quality Audit Summary
    real_days = summary_df[summary_df["Is_Synthetic_Day"] == 0]["Date"].nunique()
    syn_days = summary_df[summary_df["Is_Synthetic_Day"] == 1]["Date"].nunique()
    total_days = summary_df["Date"].nunique()

    item_freq = summary_df.groupby("Item").agg(
        days_ordered=("Date", "nunique"),
        total_qty=("Total_Quantity", "sum")
    )

    print(f"[5] Saved daily summary -> {os.path.basename(SUMMARY_CSV)} ({len(summary_df):,} daily item records)")
    print("\n--- CLEANING AUDIT REPORT ---")
    print(f"Date Range:          {summary_df['Date'].min()} to {summary_df['Date'].max()}")
    print(f"Operating Days:      {total_days} total ({real_days} real POS + {syn_days} synthetic)")
    print(f"Total Portions Sold: {summary_df['Total_Quantity'].sum():,}")
    print(f"Unique Menu Items:   {len(item_freq)}")
    print(f"  - Active >= 60 days: {(item_freq['days_ordered'] >= 60).sum()} items")
    print(f"  - Active >= 30 days: {(item_freq['days_ordered'] >= 30).sum()} items")
    print(f"  - Active <=  5 days: {(item_freq['days_ordered'] <= 5).sum()} items (sparse/rare items)")
    print("\nCategory Breakdown (Total Portions):")
    cat_sum = summary_df.groupby("POS_Category")["Total_Quantity"].sum().sort_values(ascending=False)
    for cat, qty in cat_sum.items():
        print(f"  - {cat:<12}: {qty:,}")
    print("=" * 65)


if __name__ == "__main__":
    clean_and_aggregate()

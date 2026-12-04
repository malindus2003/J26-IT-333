"""
Unified Preprocessing & Feature Engineering Pipeline for Trincomalee Dataset
Combines:
1. Trincomalee Open-Meteo weather (open-meteo-8.54N81.18E8m.csv) + Sri Lankan calendar/holidays
2. Cleaned POS daily summary (trinco_sales_summary_by_date.csv)
3. Full zero-filled (Date x Item) demand grid
4. Lag, rolling, category-level, and restaurant-footfall feature engineering

Outputs (in backend/app/data/):
- trinco_weather_and_calendar_context.csv
- trinco_sales_with_context_master.csv
- trinco_daily_item_demand_grid.csv
- trinco_engineered_features_master.csv
"""

import os
try:
    import holidays  # type: ignore
except ImportError:
    holidays = None
import numpy as np
import pandas as pd


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(SCRIPT_DIR, "..", "app", "data")

WEATHER_CSV = os.path.join(DATA_DIR, "open-meteo-8.54N81.18E8m.csv")
SUMMARY_CSV = os.path.join(DATA_DIR, "trinco_sales_summary_by_date.csv")

CONTEXT_OUT = os.path.join(DATA_DIR, "trinco_weather_and_calendar_context.csv")
MASTER_OUT = os.path.join(DATA_DIR, "trinco_sales_with_context_master.csv")
GRID_OUT = os.path.join(DATA_DIR, "trinco_daily_item_demand_grid.csv")
FEATURES_OUT = os.path.join(DATA_DIR, "trinco_engineered_features_master.csv")


LK_HOLIDAYS_EN = {
    "2026-01-03": "Duruthu Full Moon Poya Day",
    "2026-01-15": "Tamil Thai Pongal Day",
    "2026-02-01": "Navam Full Moon Poya Day",
    "2026-02-04": "National Independence Day",
    "2026-02-15": "Maha Sivarathri Day",
    "2026-03-02": "Medin Full Moon Poya Day",
    "2026-03-21": "Id-Ul-Fitr (Ramazan)",
    "2026-04-01": "Bak Full Moon Poya Day",
    "2026-04-03": "Good Friday",
    "2026-04-13": "Day prior to Sinhala and Tamil New Year Day",
    "2026-04-14": "Sinhala and Tamil New Year Day",
    "2026-05-01": "May Day / Vesak Full Moon Poya Day",
    "2026-05-02": "Day following Vesak Full Moon Poya Day",
    "2026-05-28": "Id-Ul-Alha (Hadji Festival Day)",
    "2026-05-30": "Adhi Poson Full Moon Poya Day",
    "2026-06-29": "Poson Full Moon Poya Day",
    "2026-07-29": "Esala Full Moon Poya Day",
    "2026-08-26": "Milad-Un-Nabi (Holy Prophet Birthday)",
    "2026-08-27": "Nikini Full Moon Poya Day",
    "2026-09-26": "Binara Full Moon Poya Day",
    "2026-10-25": "Vap Full Moon Poya Day",
    "2026-11-08": "Deepavali Festival Day",
    "2026-11-24": "Il Full Moon Poya Day",
    "2026-12-23": "Unduvap Full Moon Poya Day",
    "2026-12-25": "Christmas Day",
}


def load_weather(path: str) -> pd.DataFrame:
    """Finds the Open-Meteo data header row dynamically and standardizes weather columns."""
    header_idx = 0
    with open(path, "r", encoding="utf-8") as f:
        for i, line in enumerate(f):
            if line.lower().startswith("time,"):
                header_idx = i
                break

    df = pd.read_csv(path, skiprows=header_idx)
    df = df.dropna(how="all", axis=1)
    df.columns = [c.strip() for c in df.columns]

    col_map = {}
    for c in df.columns:
        cl = c.lower()
        if cl == "time":
            col_map[c] = "date"
        elif "weather_code" in cl:
            col_map[c] = "weather_code"
        elif "temperature" in cl:
            col_map[c] = "temperature_mean_c"
        elif "rain_sum" in cl:
            col_map[c] = "rain_sum_mm"
        elif "precipitation_sum" in cl:
            col_map[c] = "precipitation_sum_mm"

    df = df.rename(columns=col_map)
    df["date"] = pd.to_datetime(df["date"]).dt.strftime("%Y-%m-%d")

    for c in ["weather_code", "temperature_mean_c", "rain_sum_mm", "precipitation_sum_mm"]:
        df[c] = pd.to_numeric(df[c], errors="coerce")

    df["is_rainy"] = (df["rain_sum_mm"] > 1.0).astype(int)
    return df


def add_calendar_and_holidays(df: pd.DataFrame) -> pd.DataFrame:
    """Enriches daily weather rows with calendar, salary-period, and Sri Lankan holiday flags."""
    dates = pd.to_datetime(df["date"])
    df["year"] = dates.dt.year
    df["month"] = dates.dt.month
    df["day"] = dates.dt.day
    df["day_of_week"] = dates.dt.dayofweek
    df["day_name"] = dates.dt.day_name()
    df["is_weekend"] = df["day_of_week"].isin([5, 6]).astype(int)
    df["week_of_year"] = dates.dt.isocalendar().week.astype(int)
    df["is_month_start"] = dates.dt.is_month_start.astype(int)
    df["is_month_end"] = dates.dt.is_month_end.astype(int)
    df["is_salary_period"] = df["day"].apply(lambda d: 1 if (25 <= d <= 31 or 1 <= d <= 2) else 0)

    sl_holidays = holidays.country_holidays("LK", years=dates.dt.year.unique().tolist()) if holidays else {}

    def holiday_lookup(d_str: str):
        if d_str in LK_HOLIDAYS_EN:
            name_en = LK_HOLIDAYS_EN[d_str]
            return 1, name_en, int("Poya" in name_en)
        if sl_holidays:
            d_obj = pd.to_datetime(d_str).date()
            if d_obj in sl_holidays:
                raw_name = str(sl_holidays.get(d_obj))
                return 1, raw_name, int("poya" in raw_name.lower() or "පෝය" in raw_name)
        return 0, "None", 0

    res = [holiday_lookup(d) for d in df["date"]]
    df["is_holiday"] = [r[0] for r in res]
    df["holiday_name"] = [r[1] for r in res]
    df["is_poya"] = [r[2] for r in res]
    return df


def extract_category(item_name: str, pos_cat: str = "Other") -> str:
    """Maps menu item numbers/keywords to granular kitchen categories with POS fallback."""
    parts = item_name.strip().split(" ", 1)
    if parts[0].isdigit():
        code = int(parts[0])
        if code < 10:
            return "Appetizer / Starter"
        elif code < 20:
            return "Salad & Soup"
        elif code < 40:
            return "Soup & Asian Main"
        elif code < 60:
            return "Grill & Seafood"
        elif code < 100:
            return "Sides & Bites"
        elif code < 110:
            return "Dessert"
        elif code < 150:
            return "Pizza"
        else:
            return "Main Course"

    low = item_name.lower()
    if any(k in low for k in ["beer", "wine", "cocktail", "mojito", "colada", "gin", "vodka", "rum", "whisky", "shot", "arrack", "margarita"]):
        return "Alcoholic Beverage"
    if any(k in low for k in ["smoothie", "juice", "shake", "water", "coca", "cola", "soda", "tea", "coffee", "cappuccino", "latte", "espresso", "lassi"]):
        return "Non-Alcoholic Beverage"
    return pos_cat if pos_cat and pos_cat != "nan" else "Other"


def run_pipeline() -> None:
    print("=" * 65)
    print("  TRINCO CONTEXT MERGE & FEATURE ENGINEERING PIPELINE")
    print("=" * 65)

    # 1. Weather + Calendar + Holidays
    weather_df = load_weather(WEATHER_CSV)
    context_df = add_calendar_and_holidays(weather_df)
    context_df.to_csv(CONTEXT_OUT, index=False)
    print(f"[1] Saved weather & calendar context -> {os.path.basename(CONTEXT_OUT)} ({len(context_df)} days)")

    # 2. Load cleaned sales summary
    sales_df = pd.read_csv(SUMMARY_CSV)
    sales_df["date"] = pd.to_datetime(sales_df["Date"]).dt.strftime("%Y-%m-%d")
    sales_df = sales_df.rename(columns={
        "Item": "item",
        "POS_Category": "pos_category",
        "Total_Quantity": "total_quantity",
        "Unit_Price": "unit_price",
        "Total_Sales": "total_sales",
        "Is_Synthetic_Day": "is_synthetic_day",
    }).drop(columns=["Date"])

    master_df = pd.merge(sales_df, context_df, on="date", how="left")
    weather_nulls = int(master_df["temperature_mean_c"].isna().sum())
    print(f"[2] Merged sales + context -> {len(master_df):,} rows (weather nulls: {weather_nulls})")
    master_df.to_csv(MASTER_OUT, index=False)

    # 3. Full Zero-Filled Grid
    start_date = master_df["date"].min()
    end_date = master_df["date"].max()
    calendar_dates = pd.date_range(start_date, end_date).strftime("%Y-%m-%d").tolist()
    unique_items = sorted(master_df["item"].unique().tolist())

    item_price_map = master_df.groupby("item")["unit_price"].median().to_dict()
    item_pos_cat_map = master_df.groupby("item")["pos_category"].first().to_dict()
    date_syn_map = master_df.groupby("date")["is_synthetic_day"].max().to_dict()
    closed_dates = set(calendar_dates) - set(master_df["date"].unique())

    index = pd.MultiIndex.from_product([calendar_dates, unique_items], names=["date", "item"])
    grid_df = pd.DataFrame(index=index).reset_index()

    actual = master_df[["date", "item", "total_quantity", "total_sales"]]
    grid_df = pd.merge(grid_df, actual, on=["date", "item"], how="left")
    grid_df["quantity_demanded"] = grid_df["total_quantity"].fillna(0).astype(int)
    grid_df["total_sales"] = grid_df["total_sales"].fillna(0.0)
    grid_df = grid_df.drop(columns=["total_quantity"])

    grid_df["unit_price"] = grid_df["item"].map(item_price_map)
    grid_df["is_closed"] = grid_df["date"].apply(lambda d: 1 if d in closed_dates else 0)
    grid_df["is_synthetic_day"] = grid_df["date"].map(date_syn_map).fillna(0).astype(int)
    grid_df = pd.merge(grid_df, context_df, on="date", how="left")
    grid_df["item_category"] = grid_df["item"].apply(lambda x: extract_category(x, item_pos_cat_map.get(x, "Other")))

    grid_df = grid_df.sort_values(["item", "date"]).reset_index(drop=True)
    grid_df.to_csv(GRID_OUT, index=False)
    print(f"[3] Built zero-filled grid -> {os.path.basename(GRID_OUT)} ({len(grid_df):,} rows = {len(calendar_dates)} days x {len(unique_items)} items)")

    # 4. Feature Engineering (Strictly Shifted to Prevent Leakage)
    df = grid_df.copy()
    df["dt_tmp"] = pd.to_datetime(df["date"])
    df = df.sort_values(["item", "dt_tmp"]).reset_index(drop=True)

    for k in [1, 2, 3, 7, 14]:
        df[f"lag_{k}"] = df.groupby("item")["quantity_demanded"].shift(k)

    shifted = df.groupby("item")["quantity_demanded"].shift(1)
    df["rolling_mean_7"] = shifted.groupby(df["item"]).transform(lambda x: x.rolling(7, min_periods=1).mean())
    df["rolling_std_7"] = shifted.groupby(df["item"]).transform(lambda x: x.rolling(7, min_periods=1).std()).fillna(0.0)
    df["rolling_max_7"] = shifted.groupby(df["item"]).transform(lambda x: x.rolling(7, min_periods=1).max())
    df["rolling_mean_14"] = shifted.groupby(df["item"]).transform(lambda x: x.rolling(14, min_periods=1).mean())

    cat_daily = df.groupby(["item_category", "date"], as_index=False)["quantity_demanded"].sum()
    cat_daily = cat_daily.sort_values(["item_category", "date"]).reset_index(drop=True)
    cat_daily["cat_demand_lag_1"] = cat_daily.groupby("item_category")["quantity_demanded"].shift(1)
    cat_daily["cat_demand_lag_7"] = cat_daily.groupby("item_category")["quantity_demanded"].shift(7)
    df = pd.merge(df, cat_daily.drop(columns=["quantity_demanded"]), on=["item_category", "date"], how="left")

    rest_daily = df.groupby("date", as_index=False)["quantity_demanded"].sum()
    rest_daily = rest_daily.sort_values("date").reset_index(drop=True)
    rest_daily["rest_total_lag_1"] = rest_daily["quantity_demanded"].shift(1)
    rest_daily["rest_total_lag_7"] = rest_daily["quantity_demanded"].shift(7)
    df = pd.merge(df, rest_daily.drop(columns=["quantity_demanded"]), on="date", how="left")

    df["item_id"] = df["item"].astype("category").cat.codes
    df["category_id"] = df["item_category"].astype("category").cat.codes

    # Filter 14-day warm-up period
    df_clean = df.dropna(subset=["lag_14"]).drop(columns=["dt_tmp"]).reset_index(drop=True)
    df_clean.to_csv(FEATURES_OUT, index=False)

    print(f"[4] Engineered features -> {os.path.basename(FEATURES_OUT)}")
    print(f"    Clean rows (after 14-day warm-up): {len(df_clean):,}")
    print(f"    Operational date range: {df_clean['date'].min()} to {df_clean['date'].max()} ({df_clean['date'].nunique()} days)")
    print(f"    Real POS test window check (last 14 days >= 2026-11-24): synthetic rows = {int(df_clean[df_clean['date'] >= '2026-11-24']['is_synthetic_day'].sum())}")
    print("=" * 65)


if __name__ == "__main__":
    run_pipeline()

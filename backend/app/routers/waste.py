import os
import smtplib
import json
import re
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from email.message import EmailMessage
from email.utils import getaddresses, parseaddr
from pathlib import Path
from threading import Lock
from typing import Any, Dict, List, Literal, Optional
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field, field_validator, model_validator


load_dotenv()

router = APIRouter(prefix="/api/waste", tags=["Component 4: Three-Bin Waste Monitoring"])


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)))
    except ValueError:
        return default


FULL_BIN_THRESHOLD_PERCENT = min(
    100.0,
    max(1.0, _env_float("WASTE_FULL_BIN_THRESHOLD_PERCENT", 90.0)),
)
ALMOST_FULL_THRESHOLD_PERCENT = max(0.0, FULL_BIN_THRESHOLD_PERCENT - 15.0)
EMPTY_BIN_RESET_THRESHOLD_PERCENT = min(
    FULL_BIN_THRESHOLD_PERCENT,
    max(0.0, _env_float("WASTE_BIN_EMPTY_THRESHOLD_PERCENT", 10.0)),
)


def _bin_status(fill_level_percent: float) -> str:
    if fill_level_percent >= FULL_BIN_THRESHOLD_PERCENT:
        return "Full"
    if fill_level_percent >= ALMOST_FULL_THRESHOLD_PERCENT:
        return "Almost Full"
    return "Normal"


def _sensor_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


SMART_BIN_COMPARTMENTS: List[Dict[str, Any]] = [
    {
        "id": "food",
        "name": "Food Waste Bin",
        "waste_type": "Food",
        "fill_level_percent": None,
        "current_weight_kg": None,
        "cumulative_waste_today_kg": None,
        "capacity_kg": 25.0,
        "ultrasonic_distance_cm": None,
        "status": "Not connected",
        "connection_status": "Awaiting ESP32 connection...",
        "hardware_source": "ESP32 Ultrasonic (HC-SR04)",
        "sensor_status": "unknown",
        "last_sensor_update": None,
    },
    {
        "id": "plastic",
        "name": "Plastic Waste Bin",
        "waste_type": "Plastic",
        "fill_level_percent": 42.0,
        "current_weight_kg": 4.1,
        "cumulative_waste_today_kg": None,
        "capacity_kg": 12.0,
        "status": _bin_status(42.0),
        "connection_status": "Demo data - hardware connection not verified",
        "hardware_source": "Simulated Load Cell + Ultrasonic (Demo Feed)",
        "last_sensor_update": _sensor_timestamp(),
    },
    {
        "id": "paper",
        "name": "Paper Waste Bin",
        "waste_type": "Paper",
        "fill_level_percent": 35.0,
        "current_weight_kg": 3.8,
        "cumulative_waste_today_kg": None,
        "capacity_kg": 15.0,
        "status": _bin_status(35.0),
        "connection_status": "Demo data - hardware connection not verified",
        "hardware_source": "Simulated Load Cell + Ultrasonic (Demo Feed)",
        "last_sensor_update": _sensor_timestamp(),
    },
    {
        "id": "general",
        "name": "General Waste Bin",
        "waste_type": "General Waste",
        "fill_level_percent": None,
        "current_weight_kg": None,
        "cumulative_waste_today_kg": None,
        "capacity_kg": 20.0,
        "status": "Not connected",
        "connection_status": "Not connected",
        "hardware_source": "Unconfigured / Not connected",
        "last_sensor_update": None,
    },
]

FoodCategory = Literal[
    "Fruit", "Vegetables", "Rice & Grains", "Poultry", "Meat", "Seafood",
    "Egg & Dairy", "Prepared / Mixed Food", "Sauces / Liquids",
    "Bakery / Dessert", "Other Food",
]

# Placeholder unit prices (LKR per kg) for cost-loss estimates.
# Replace with the restaurant's own purchase prices before reporting results.
FOOD_COST_LKR_PER_KG: Dict[str, float] = {
    "Fruit": 440.0,
    "Vegetables": 355.0,
    "Rice & Grains": 380.0,
    "Poultry": 840.0,
    "Meat": 840.0,
    "Seafood": 840.0,
    "Egg & Dairy": 500.0,
    "Prepared / Mixed Food": 380.0,
    "Sauces / Liquids": 300.0,
    "Bakery / Dessert": 365.0,
    "Other Food": 380.0,
}

COMPOSITION_COLORS = ["#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#ec4899", "#0ea5e9"]

BIN_ID_BY_CATEGORY = {"Food": "food", "Plastic": "plastic", "Paper": "paper", "General Waste": "general"}

WASTE_RECORDS_FILE = Path(
    os.getenv(
        "WASTE_RECORDS_FILE",
        str(Path(__file__).resolve().parents[2] / ".waste_records.json"),
    )
)
WASTE_RECORDS_LOCK = Lock()


class WasteRecordCreate(BaseModel):
    main_category: Literal["Food", "Plastic", "Paper", "General Waste"]
    weight: float = Field(gt=0, allow_inf_nan=False)
    weight_unit: Literal["grams", "kilograms"]
    food_category: Optional[FoodCategory] = None
    item: str = Field(default="", max_length=80)
    part: str = Field(default="", max_length=80)
    waste_stage: str = Field(default="", max_length=80)
    edibility: str = Field(default="", max_length=80)
    condition: str = Field(default="", max_length=80)
    reason: str = Field(default="", max_length=80)
    quantity: Optional[int] = Field(default=None, ge=1)
    location: str = Field(default="", max_length=80)
    notes: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def check_category_and_weight(self):
        if self.main_category == "Food" and self.food_category is None:
            raise ValueError("food_category is required for food waste")
        weight_kg = self.weight / 1000 if self.weight_unit == "grams" else self.weight
        if weight_kg > 1000:
            raise ValueError("A single entry cannot exceed 1000 kg")
        return self


def _read_waste_records() -> List[Dict[str, Any]]:
    try:
        records = json.loads(WASTE_RECORDS_FILE.read_text(encoding="utf-8"))
        if not isinstance(records, list):
            raise ValueError("Waste records file must contain a list")
    except FileNotFoundError:
        return []
    except (OSError, ValueError) as exc:
        # Fail loudly so a damaged file is never silently overwritten.
        raise HTTPException(status_code=500, detail="Unable to read saved waste records") from exc
    return records


def _record_date(record: Dict[str, Any]) -> date:
    """Calendar day of a record in the server's local time zone."""
    return datetime.fromisoformat(record["recorded_at"]).astimezone().date()


def _total(records: List[Dict[str, Any]], key: str) -> float:
    return round(sum(record.get(key) or 0 for record in records), 3)


def get_daily_trends(records: List[Dict[str, Any]], days: int, today: date) -> List[Dict[str, Any]]:
    """Food waste weight and estimated cost for each of the last `days` days."""
    trends = []
    for offset in range(days - 1, -1, -1):
        target_date = today - timedelta(days=offset)
        day_records = [r for r in records if _record_date(r) == target_date]
        trends.append({
            "date": target_date.isoformat(),
            "day": target_date.strftime("%b %d") + (" (Today)" if offset == 0 else ""),
            "total_food_waste_kg": _total(day_records, "weight_kg"),
            "cost_loss_rs": round(_total(day_records, "cost_rs")),
            "is_today": offset == 0,
        })
    return trends


def get_waste_composition(records: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Food waste split by category, heaviest first."""
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    for record in records:
        grouped.setdefault(record["food_category"], []).append(record)
    total_weight = _total(records, "weight_kg")
    rows = sorted(grouped.items(), key=lambda row: _total(row[1], "weight_kg"), reverse=True)
    return [
        {
            "category": category,
            "weight_kg": _total(items, "weight_kg"),
            "percentage": round(_total(items, "weight_kg") / total_weight * 100, 1),
            "cost_rs": round(_total(items, "cost_rs")),
            "color": COMPOSITION_COLORS[index % len(COMPOSITION_COLORS)],
            "source": f"{len(items)} logged {'entry' if len(items) == 1 else 'entries'}",
        }
        for index, (category, items) in enumerate(rows)
    ]


class BinTelemetryUpdate(BaseModel):
    fill_level_percent: Optional[float] = Field(default=None, ge=0, le=100)
    current_weight_kg: Optional[float] = Field(default=None, ge=0, allow_inf_nan=False)
    weight_status: Optional[Literal["valid", "negative_drift", "negative", "not_tared", "unavailable", "invalid"]] = None
    weight_tared: Optional[bool] = None
    weight_raw_grams: Optional[float] = Field(default=None, allow_inf_nan=False)
    distance_cm: Optional[float] = Field(default=None, ge=0, le=500)
    sensor_status: Optional[str] = Field(default="valid")
    source: Optional[str] = Field(default="ESP32 Ultrasonic (HC-SR04)")
    device_id: Optional[str] = Field(default="esp32-waste-01")


class RecyclingCompanyRegistration(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=254)
    contact_number: str = Field(min_length=1, max_length=40)
    address: str = Field(min_length=1, max_length=500)
    accepted_waste_types: Literal["Plastic", "Paper", "Both"]

    @field_validator("name", "contact_number", "address")
    @classmethod
    def validate_required_text(cls, value: str) -> str:
        stripped_value = value.strip()
        if not stripped_value:
            raise ValueError("This field is required")
        return stripped_value

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        email = parseaddr(value.strip())[1]
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            raise ValueError("A valid recycling company email is required")
        return email.lower()


def _configured_recycling_companies() -> List[Dict[str, Any]]:
    raw_recipients = os.getenv("RECYCLING_COMPANY_EMAILS", "")
    companies = []
    for index, (name, email) in enumerate(getaddresses([raw_recipients.replace(";", ",")])):
        if email:
            companies.append({
                "id": f"env-{index + 1}",
                "name": name or email.split("@", 1)[0],
                "email": email.lower(),
                "contact_number": "",
                "address": "Configured through environment",
                "accepted_waste_types": "Both",
                "created_at": None,
                "source": "environment",
            })
    return companies


RECYCLING_COMPANY_FILE = Path(
    os.getenv(
        "RECYCLING_COMPANY_FILE",
        str(Path(__file__).resolve().parents[2] / ".recycling_companies.json"),
    )
)


def _load_registered_recycling_companies() -> List[Dict[str, Any]]:
    try:
        saved_companies = json.loads(RECYCLING_COMPANY_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError, TypeError):
        return []
    return saved_companies if isinstance(saved_companies, list) else []


def _merge_recycling_companies() -> List[Dict[str, Any]]:
    companies = []
    known_emails = set()
    for company in _configured_recycling_companies() + _load_registered_recycling_companies():
        email = str(company.get("email", "")).lower()
        if email and email not in known_emails:
            companies.append(company)
            known_emails.add(email)
    return companies


RECYCLING_COMPANIES = _merge_recycling_companies()
RECYCLING_COMPANY_LOCK = Lock()


def _save_registered_recycling_companies() -> None:
    registered_companies = [
        company for company in RECYCLING_COMPANIES
        if company.get("source") != "environment"
    ]
    RECYCLING_COMPANY_FILE.parent.mkdir(parents=True, exist_ok=True)
    temporary_file = RECYCLING_COMPANY_FILE.with_suffix(".tmp")
    temporary_file.write_text(
        json.dumps(registered_companies, indent=2),
        encoding="utf-8",
    )
    temporary_file.replace(RECYCLING_COMPANY_FILE)
NOTIFICATION_STATE_FILE = Path(
    os.getenv(
        "WASTE_NOTIFICATION_STATE_FILE",
        str(Path(__file__).resolve().parents[2] / ".waste_notification_state.json"),
    )
)


def _load_notification_state() -> Dict[str, bool]:
    default_state = {"plastic": False, "paper": False}
    try:
        saved_state = json.loads(NOTIFICATION_STATE_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError, TypeError):
        return default_state
    return {
        bin_id: bool(saved_state.get(bin_id, False))
        for bin_id in default_state
    }


QUOTATION_EMAIL_SENT = _load_notification_state()
QUOTATION_EMAIL_LOCK = Lock()


def _save_notification_state() -> None:
    try:
        NOTIFICATION_STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
        temporary_file = NOTIFICATION_STATE_FILE.with_suffix(".tmp")
        temporary_file.write_text(json.dumps(QUOTATION_EMAIL_SENT), encoding="utf-8")
        temporary_file.replace(NOTIFICATION_STATE_FILE)
    except OSError:
        # In-memory deduplication still protects the running API if storage is read-only.
        pass


def _find_bin(bin_id: str) -> Dict[str, Any]:
    normalized_id = bin_id.strip().lower()
    for bin_data in SMART_BIN_COMPARTMENTS:
        if bin_data["id"] == normalized_id:
            return bin_data
    raise HTTPException(status_code=404, detail="Waste bin not found")


def _send_quotation_email(bin_data: Dict[str, Any]) -> Dict[str, Any]:
    waste_type = bin_data["waste_type"]
    recipients = [
        company["email"]
        for company in RECYCLING_COMPANIES
        if company.get("accepted_waste_types", "Both") in {waste_type, "Both"}
    ]
    if not recipients:
        return {
            "sent": False,
            "reason": f"No recycling companies accept {waste_type} waste",
        }

    smtp_host = os.getenv("SMTP_HOST", "").strip()
    smtp_from_email = os.getenv("SMTP_FROM_EMAIL", "").strip()
    if not smtp_host or not smtp_from_email:
        return {"sent": False, "reason": "SMTP_HOST and SMTP_FROM_EMAIL are required"}

    try:
        smtp_port = int(os.getenv("SMTP_PORT", "587"))
    except ValueError:
        return {"sent": False, "reason": "SMTP_PORT must be a valid integer"}
    smtp_username = os.getenv("SMTP_USERNAME", "").strip()
    smtp_password = os.getenv("SMTP_PASSWORD", "")
    smtp_use_ssl = _env_bool("SMTP_USE_SSL", False)
    smtp_use_tls = _env_bool("SMTP_USE_TLS", not smtp_use_ssl)
    smtp_timeout = _env_float("SMTP_TIMEOUT_SECONDS", 10.0)

    message = EmailMessage()
    message["Subject"] = f"Recycling collection quotation request: {bin_data['waste_type']} waste"
    message["From"] = smtp_from_email
    message["To"] = ", ".join(recipients)
    message.set_content(
        "A recyclable waste bin has reached its configured full-bin threshold.\n\n"
        f"Waste type: {bin_data['waste_type']}\n"
        f"Current waste weight: {bin_data['current_weight_kg']:.2f} kg\n"
        f"Fill-level percentage: {bin_data['fill_level_percent']:.1f}%\n\n"
        "Please provide a quotation and available time for recycling collection."
    )

    smtp_class = smtplib.SMTP_SSL if smtp_use_ssl else smtplib.SMTP
    try:
        with smtp_class(smtp_host, smtp_port, timeout=smtp_timeout) as smtp:
            if smtp_use_tls and not smtp_use_ssl:
                smtp.starttls()
            if smtp_username:
                smtp.login(smtp_username, smtp_password)
            refused = smtp.send_message(message)
    except (OSError, smtplib.SMTPException) as exc:
        return {"sent": False, "reason": f"Email delivery failed: {exc}"}

    if refused:
        return {
            "sent": False,
            "reason": "Email was refused for one or more recycling companies",
            "refused_recipients": list(refused),
        }
    return {"sent": True, "recipient_count": len(recipients)}


def _handle_full_bin_event(bin_data: Dict[str, Any]) -> Dict[str, Any]:
    bin_id = bin_data["id"]
    if bin_id not in QUOTATION_EMAIL_SENT:
        return {"sent": False, "reason": "Quotation emails apply only to Plastic and Paper bins"}

    if bin_data.get("fill_level_percent") is None:
        return {"sent": False, "reason": "Fill level percentage is unavailable"}

    with QUOTATION_EMAIL_LOCK:
        if bin_data["fill_level_percent"] <= EMPTY_BIN_RESET_THRESHOLD_PERCENT:
            QUOTATION_EMAIL_SENT[bin_id] = False
            _save_notification_state()
            return {"sent": False, "reason": "Bin is empty; quotation email event has been reset"}
        if bin_data["fill_level_percent"] < FULL_BIN_THRESHOLD_PERCENT:
            return {"sent": False, "reason": "Bin is below the full-bin threshold"}
        if QUOTATION_EMAIL_SENT[bin_id]:
            return {"sent": False, "reason": "Quotation email already sent for this full-bin event"}

        delivery = _send_quotation_email(bin_data)
        if delivery["sent"]:
            QUOTATION_EMAIL_SENT[bin_id] = True
            _save_notification_state()
        return delivery


@router.get("/metrics")
def get_waste_metrics(days: int = 7):
    """Retrieve telemetry for four bins and detailed analytics for food waste."""
    period_days = days if days in {7, 14, 30} else 7
    now_utc = datetime.now(timezone.utc)
    today = now_utc.astimezone().date()
    records = _read_waste_records()
    food_records = [r for r in records if r["main_category"] == "Food"]
    today_records = [r for r in records if _record_date(r) == today]
    today_food = [r for r in today_records if r["main_category"] == "Food"]
    period_food = [r for r in food_records if 0 <= (today - _record_date(r)).days < period_days]
    today_cost = f"LKR {_total(today_food, 'cost_rs'):,.2f}"

    # Dynamically verify food bin hardware telemetry & staleness
    food_bin = next((b for b in SMART_BIN_COMPARTMENTS if b["id"] == "food"), None)
    is_food_live = False
    food_is_stale = False

    if food_bin and food_bin.get("last_sensor_update"):
        try:
            last_dt = datetime.fromisoformat(food_bin["last_sensor_update"])
            age_sec = (now_utc - last_dt).total_seconds()
            if age_sec > 15.0:
                food_is_stale = True
                food_bin["connection_status"] = "Telemetry Stale (>15s)"
            else:
                is_food_live = True
        except Exception:
            pass

    mcu_name = "ESP32 Controller (Demo Telemetry)"
    mcu_status = "Demo data - hardware connection not verified"
    telemetry_source = "Demo data - hardware connection not verified"
    connection_verified = False

    if is_food_live:
        mcu_name = "ESP32 Controller (Live HC-SR04 Stream)"
        mcu_status = "Food Bin: Live Hardware Connected"
        telemetry_source = "Live ESP32 Stream (Food Bin) | Simulated (Plastic/Paper)"
        connection_verified = True
    elif food_is_stale:
        mcu_name = "ESP32 Controller (Stale >15s)"
        mcu_status = "Telemetry Stale (>15s without update)"
        telemetry_source = "Stale Hardware Telemetry (Food Bin)"
        connection_verified = False

    compartments = []
    for bin_data in SMART_BIN_COMPARTMENTS:
        bin_records = [r for r in today_records if BIN_ID_BY_CATEGORY[r["main_category"]] == bin_data["id"]]
        compartment = {**bin_data, "cumulative_waste_today_kg": _total(bin_records, "weight_kg")}
        if bin_data["id"] == "food":
            compartment["cost_loss_today"] = f"{today_cost} (Est.)"
            names = Counter(r["item"] or r["food_category"] for r in period_food)
            compartment["frequent_items"] = [f"{name} ({count} logged)" for name, count in names.most_common(4)]
        compartments.append(compartment)

    return {
        "researcher": "Pathirana P.R.T (IT23324060)",
        "module": "Component 4: Smart Waste Management",
        "description": "Four-bin IoT telemetry, YOLO AI optical recognition, and circular recycling logistics.",
        "hardware_status": {
            "mcu": mcu_name,
            "bin_array": "4 Bins (Food: ESP32 Ultrasonic; Plastic/Paper: Demo; General: Unconfigured)",
            "telemetry_source": telemetry_source,
            "status": mcu_status,
            "connection_verified": connection_verified,
            "food_bin_live": is_food_live,
            "food_bin_stale": food_is_stale,
        },
        "full_bin_threshold_percent": FULL_BIN_THRESHOLD_PERCENT,
        "empty_bin_reset_threshold_percent": EMPTY_BIN_RESET_THRESHOLD_PERCENT,
        "registered_recycling_company_count": len(RECYCLING_COMPANIES),
        "total_food_waste_today_kg": _total(today_food, "weight_kg"),
        "total_cost_loss_today": today_cost,
        "logged_entries_today": len(today_records),
        "is_demo_data": not is_food_live,
        "estimated_monthly_saving_potential": "LKR 84,500.00",
        "compartments": compartments,
        "waste_composition": get_waste_composition(period_food),
        "daily_trend": get_daily_trends(food_records, period_days, today),
        "days_selected": days,
        "waste_reduction_recommendations": [
            "Rice Portioning Notice (Demo Scenario): Cooked rice accounts for 34.5% of recorded food waste. Evaluate reducing default portion by 15% with free refills on request.",
            "Vegetable Trim Optimization (Demo Scenario): 5.2 kg vegetable cuttings recorded. Consider repurposing clean carrot and onion scraps into vegetable stock simmering.",
            "Closed Feedback to Component 1 (Simulation): Observed elevated Seafood Rice waste on Thursdays (recommended -8% kitchen prep adjustment for next cycle).",
        ],
    }


@router.post("/records", status_code=status.HTTP_201_CREATED)
def create_waste_record(entry: WasteRecordCreate):
    """Save one manually logged waste entry."""
    weight_kg = entry.weight / 1000 if entry.weight_unit == "grams" else entry.weight
    cost_rs = None
    if entry.main_category == "Food":
        cost_rs = round(weight_kg * FOOD_COST_LKR_PER_KG[entry.food_category], 2)
    record = {
        **entry.model_dump(),
        "id": str(uuid4()),
        "weight_kg": round(weight_kg, 6),
        "cost_rs": cost_rs,
        "recorded_at": _sensor_timestamp(),
        "source": "manual",
    }
    with WASTE_RECORDS_LOCK:
        records = _read_waste_records()
        records.append(record)
        try:
            WASTE_RECORDS_FILE.parent.mkdir(parents=True, exist_ok=True)
            temporary_file = WASTE_RECORDS_FILE.with_suffix(".tmp")
            temporary_file.write_text(json.dumps(records, indent=2), encoding="utf-8")
            temporary_file.replace(WASTE_RECORDS_FILE)
        except OSError as exc:
            raise HTTPException(status_code=500, detail="Unable to save the waste record") from exc
    return record


@router.get("/records")
def list_waste_records():
    records = _read_waste_records()
    return {"records": records, "count": len(records)}


@router.post("/bins/{bin_id}/telemetry")
def update_bin_telemetry(bin_id: str, telemetry: BinTelemetryUpdate):
    """Update a bin from IoT hardware or simulated telemetry."""
    bin_data = _find_bin(bin_id)
    now_iso = _sensor_timestamp()

    bin_data["last_sensor_update"] = now_iso
    bin_data["hardware_source"] = telemetry.source or "ESP32 Ultrasonic (HC-SR04)"
    bin_data["device_id"] = telemetry.device_id or "esp32-waste"

    sensor_st = (telemetry.sensor_status or "valid").lower()
    bin_data["sensor_status"] = sensor_st

    if sensor_st == "no_echo" or telemetry.fill_level_percent is None:
        bin_data["fill_level_percent"] = None
        bin_data["ultrasonic_distance_cm"] = None
        bin_data["status"] = "Sensor Unavailable"
        bin_data["connection_status"] = "ESP32 Online (Sensor: No Echo)"
    else:
        fill_val = round(float(telemetry.fill_level_percent), 1)
        bin_data["fill_level_percent"] = fill_val
        bin_data["status"] = _bin_status(fill_val)
        bin_data["connection_status"] = "Live Hardware Connected (ESP32)"
        if telemetry.distance_cm is not None:
            bin_data["ultrasonic_distance_cm"] = round(float(telemetry.distance_cm), 1)

    # Weight is optional: do not overwrite absent weight with zero or retain demo weight as live
    weight_valid = telemetry.weight_tared is not False and telemetry.weight_status in (None, "valid", "negative_drift")
    if telemetry.current_weight_kg is not None and weight_valid:
        bin_data["current_weight_kg"] = round(float(telemetry.current_weight_kg), 6)
    else:
        bin_data["current_weight_kg"] = None

    # Snapshot only: telemetry never creates waste records or increments totals.
    bin_data["weight_status"] = telemetry.weight_status
    bin_data["weight_tared"] = telemetry.weight_tared
    bin_data["weight_raw_grams"] = telemetry.weight_raw_grams

    email_delivery = _handle_full_bin_event(bin_data)
    return {"bin": bin_data, "quotation_email": email_delivery}


@router.post("/bins/{bin_id}/reset")
def reset_bin(bin_id: str):
    """Mark a bin as emptied and permit a future full-bin quotation email."""
    bin_data = _find_bin(bin_id)
    bin_data["fill_level_percent"] = 0.0
    if bin_data["id"] != "food":
        bin_data["current_weight_kg"] = 0.0
    else:
        bin_data["current_weight_kg"] = None
    bin_data["status"] = "Normal"
    bin_data["last_sensor_update"] = _sensor_timestamp()
    if bin_data["id"] in QUOTATION_EMAIL_SENT:
        with QUOTATION_EMAIL_LOCK:
            QUOTATION_EMAIL_SENT[bin_data["id"]] = False
            _save_notification_state()
    return {"bin": bin_data, "quotation_email_reset": True}


@router.get("/recycling-companies")
def get_recycling_companies():
    return {"companies": RECYCLING_COMPANIES, "count": len(RECYCLING_COMPANIES)}


@router.post("/recycling-companies", status_code=status.HTTP_201_CREATED)
def register_recycling_company(company: RecyclingCompanyRegistration):
    with RECYCLING_COMPANY_LOCK:
        if any(entry["email"].lower() == company.email for entry in RECYCLING_COMPANIES):
            raise HTTPException(status_code=409, detail="Recycling company email is already registered")

        registered_company = {
            "id": str(uuid4()),
            "name": company.name,
            "email": company.email,
            "contact_number": company.contact_number,
            "address": company.address,
            "accepted_waste_types": company.accepted_waste_types,
            "created_at": _sensor_timestamp(),
            "source": "registration",
        }
        RECYCLING_COMPANIES.append(registered_company)
        try:
            _save_registered_recycling_companies()
        except OSError as exc:
            RECYCLING_COMPANIES.pop()
            raise HTTPException(
                status_code=500,
                detail="Unable to save the recycling company registration",
            ) from exc
    return registered_company

import os
import re
import json
import hmac
import time
import base64
import secrets
import hashlib
from datetime import datetime
from typing import Optional, List, Dict, Any

from fastapi import APIRouter, HTTPException, Header, status
from pydantic import BaseModel

router = APIRouter(prefix="/api/auth", tags=["Authentication & Access Control"])

ROUTER_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(ROUTER_DIR, "..", ".."))
CREDENTIALS_FILE_PATH = os.path.join(BACKEND_DIR, "data", "staff_credentials.json")

# Signing key (persisted via env var or deterministic server secret)
AUTH_SECRET = os.getenv("AUTH_TOKEN_SECRET", "srms-j26-it333-hmac-sha256-secret-2026").encode("utf-8")
TOKEN_TTL_SECONDS = 60 * 60 * 12  # 12-hour session


# ---------------------------------------------------------------------------
# Cryptographic Password Hashing (PBKDF2-SHA256) & Signed Token Utilities
# ---------------------------------------------------------------------------
def hash_password(plain_password: str, salt_hex: Optional[str] = None) -> str:
    """Returns salted PBKDF2-SHA256 hash string: pbkdf2_sha256$<iterations>$<salt_hex>$<hash_hex>."""
    iterations = 120_000
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt, iterations)
    return f"pbkdf2_sha256${iterations}${salt.hex()}${dk.hex()}"


def verify_password(plain_password: str, stored_hash: str) -> bool:
    """Constant-time verification against a stored PBKDF2-SHA256 hash."""
    try:
        scheme, iter_str, salt_hex, expected_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            plain_password.encode("utf-8"),
            bytes.fromhex(salt_hex),
            int(iter_str),
        )
        return hmac.compare_digest(dk.hex(), expected_hex)
    except Exception:
        return False


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    pad = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode((encoded + pad).encode("ascii"))


def create_signed_token(payload: Dict[str, Any]) -> str:
    """Creates an HMAC-SHA256 signed JWT-compatible Bearer token."""
    header = {"alg": "HS256", "typ": "JWT"}
    body = {
        **payload,
        "iat": int(time.time()),
        "exp": int(time.time()) + TOKEN_TTL_SECONDS,
    }
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url_encode(json.dumps(body, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig = hmac.new(AUTH_SECRET, signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{p_b64}.{_b64url_encode(sig)}"


def decode_and_verify_token(token: str) -> Dict[str, Any]:
    """Verifies HMAC-SHA256 signature and expiration; raises 401 on any tampering or expiry."""
    if not token or token.count(".") != 2:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing authentication token.",
        )
    try:
        h_b64, p_b64, s_b64 = token.split(".")
        signing_input = f"{h_b64}.{p_b64}".encode("ascii")
        expected_sig = hmac.new(AUTH_SECRET, signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(s_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication token signature verification failed.",
            )
        payload = json.loads(_b64url_decode(p_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session expired. Please sign in again.",
            )
        return payload
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication token.",
        )


def extract_bearer_payload(authorization: Optional[str]) -> Dict[str, Any]:
    """Extracts and verifies Bearer token from Authorization header."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization Bearer token required.",
        )
    token = authorization.split(" ", 1)[1].strip()
    return decode_and_verify_token(token)


# ---------------------------------------------------------------------------
# Staff Unique Credential Store (backend/data/staff_credentials.json)
# ---------------------------------------------------------------------------
def _make_staff_email(name: str, emp_id: str, existing_emails: set) -> str:
    clean = re.sub(r"\(.*?\)", "", name or "").strip()
    clean = re.sub(r"^(Chef|Trainee)\s+", "", clean, flags=re.IGNORECASE).strip()
    slug = re.sub(r"[^a-z0-9]+", ".", clean.lower()).strip(".")
    if not slug:
        slug = emp_id.lower()
    candidate = f"{slug}@kitchen.lk"
    if candidate in existing_emails:
        candidate = f"{slug}.{emp_id.lower()}@kitchen.lk"
    return candidate


def _generate_random_temp_password() -> str:
    """Generates a unique, non-predictable temporary password (e.g. Kds@7492!)."""
    digits = "".join(secrets.choice("0123456789") for _ in range(4))
    letters = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ") for _ in range(2))
    return f"Kds@{letters}{digits}"


def load_staff_credentials() -> Dict[str, Dict[str, Any]]:
    """Loads hashed staff credentials keyed by emp_id; seeds unique hashed credentials for CSV staff on first run."""
    creds: Dict[str, Dict[str, Any]] = {}
    if os.path.exists(CREDENTIALS_FILE_PATH):
        try:
            with open(CREDENTIALS_FILE_PATH, "r", encoding="utf-8") as f:
                loaded = json.load(f)
                if isinstance(loaded, dict):
                    creds = loaded
        except Exception:
            creds = {}

    # Seed any missing staff from staff_database.csv with unique personal email + unique hashed password
    try:
        from .kitchen import get_staff_data
        staff_list = get_staff_data()
    except Exception:
        staff_list = []

    existing_emails = {c.get("email", "").lower() for c in creds.values()}
    changed = False
    for s in staff_list:
        eid = str(s.get("emp_id") or s.get("id") or "").upper()
        if not eid or eid in creds:
            continue
        email = _make_staff_email(s.get("name", eid), eid, existing_emails)
        existing_emails.add(email.lower())
        # Unique per-employee initial password (never shared across staff!)
        # Deterministic only for demo accounts EMP01 & EMP26 so the researcher can demo easily;
        # all other 28 accounts get cryptographically random passwords until reset by Admin.
        if eid == "EMP01":
            init_pw = "Kamal#2026"
        elif eid == "EMP26":
            init_pw = "Oshada#2026"
        else:
            init_pw = _generate_random_temp_password()

        creds[eid] = {
            "emp_id": eid,
            "email": email,
            "name": s.get("name", eid),
            "password_hash": hash_password(init_pw),
            "must_change_password": eid not in {"EMP01", "EMP26"},
            "updated_at": datetime.utcnow().isoformat(),
        }
        changed = True

    if changed:
        save_staff_credentials(creds)
    return creds


def save_staff_credentials(creds: Dict[str, Dict[str, Any]]) -> None:
    os.makedirs(os.path.dirname(CREDENTIALS_FILE_PATH), exist_ok=True)
    with open(CREDENTIALS_FILE_PATH, "w", encoding="utf-8") as f:
        json.dump(creds, f, indent=2)


def provision_staff_credentials(emp_id: str, name: str, email: Optional[str] = None) -> Dict[str, str]:
    """
    Creates unique email + cryptographically random temporary password for a newly onboarded
    or password-reset staff member. Stores ONLY the PBKDF2-SHA256 hash.
    Returns plaintext temp_password ONCE so Admin can hand it securely to the employee.
    """
    eid = emp_id.strip().upper()
    creds = load_staff_credentials()
    existing_emails = {
        c.get("email", "").lower() for k, c in creds.items() if k != eid
    }
    staff_email = (email or "").strip().lower() or _make_staff_email(name, eid, existing_emails)
    temp_pw = _generate_random_temp_password()
    creds[eid] = {
        "emp_id": eid,
        "email": staff_email,
        "name": name,
        "password_hash": hash_password(temp_pw),
        "must_change_password": True,
        "updated_at": datetime.utcnow().isoformat(),
    }
    save_staff_credentials(creds)
    return {"emp_id": eid, "email": staff_email, "temp_password": temp_pw}


# Pre-configured executive & POS credentials (hashed in memory)
USERS_DATABASE = {
    "admin@gmail.com": {
        "email": "admin@gmail.com",
        "password_hash": hash_password("admin@123"),
        "role": "admin",
        "emp_id": None,
        "name": "System Administrator",
        "title": "Restaurant Operations Director & Admin",
        "default_module": "executive",
        "permissions": [
            "all",
            "executive_hub",
            "order_management",
            "inventory_valuation",
            "food_spoilage_ml",
            "kitchen_efficiency",
            "demand_prediction",
            "waste_monitoring",
            "iot_telemetry",
            "system_settings",
        ],
        "avatar_badge": "crown",
    },
    "kitchen@gmail.com": {
        "email": "kitchen@gmail.com",
        "password_hash": hash_password("kitchen@123"),
        "role": "staff",
        "emp_id": "EMP01",
        "name": "Chef Kamal (Head Chef)",
        "title": "Executive Chef & KDS Lead",
        "default_module": "kds",
        "permissions": [
            "kds_tickets",
            "daily_prep_guide",
            "kitchen_stations",
            "perishable_inventory",
            "food_spoilage_quality",
            "smart_waste_bin",
            "my_profile_training",
        ],
        "avatar_badge": "chef",
    },
    "cashier@gmail.com": {
        "email": "cashier@gmail.com",
        "password_hash": hash_password("cashier@123"),
        "role": "cashier",
        "emp_id": None,
        "name": "Front Counter Cashier",
        "title": "Front-of-House POS Cashier",
        "default_module": "pos_menu",
        "permissions": [
            "pos_menu_ordering",
            "restaurant_table_map",
            "orders_sales_ledger",
        ],
        "avatar_badge": "card",
    },
}


class LoginRequest(BaseModel):
    email: str
    password: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class UserProfileResponse(BaseModel):
    email: str
    name: str
    title: str
    role: str
    emp_id: Optional[str] = None
    must_change_password: bool = False
    default_module: str
    permissions: List[str]
    avatar_badge: str
    authenticated_at: datetime
    token: str


@router.post("/login", response_model=UserProfileResponse)
def login(credentials: LoginRequest):
    email_clean = credentials.email.strip().lower()
    pass_clean = credentials.password.strip()

    # 1. Check Executive / POS / KDS Lead accounts
    user = USERS_DATABASE.get(email_clean)
    if user and verify_password(pass_clean, user["password_hash"]):
        signed_token = create_signed_token({
            "sub": user["email"],
            "email": user["email"],
            "role": user["role"],
            "emp_id": user.get("emp_id"),
            "name": user["name"],
        })
        return UserProfileResponse(
            email=user["email"],
            name=user["name"],
            title=user["title"],
            role=user["role"],
            emp_id=user.get("emp_id"),
            must_change_password=False,
            default_module=user["default_module"],
            permissions=user["permissions"],
            avatar_badge=user["avatar_badge"],
            authenticated_at=datetime.utcnow(),
            token=signed_token,
        )

    # 2. Check Individual Staff Unique Email + PBKDF2-SHA256 Hashed Password
    staff_creds = load_staff_credentials()
    matched_cred = next(
        (c for c in staff_creds.values() if c.get("email", "").lower() == email_clean),
        None,
    )
    if matched_cred and verify_password(pass_clean, matched_cred.get("password_hash", "")):
        emp_id = matched_cred["emp_id"]
        staff_name = matched_cred.get("name", emp_id)
        staff_title = "Kitchen Staff"
        try:
            from .kitchen import get_staff_data
            staff_obj = next(
                (s for s in get_staff_data() if str(s.get("emp_id") or s.get("id") or "").upper() == emp_id),
                None,
            )
            if staff_obj:
                staff_name = staff_obj.get("name", staff_name)
                staff_title = f"{staff_obj.get('assigned_station', 'Kitchen')} · {staff_obj.get('skill_level', 'Kitchen Staff')}"
        except Exception:
            pass

        signed_token = create_signed_token({
            "sub": matched_cred["email"],
            "email": matched_cred["email"],
            "role": "staff",
            "emp_id": emp_id,
            "name": staff_name,
        })
        return UserProfileResponse(
            email=matched_cred["email"],
            name=staff_name,
            title=staff_title,
            role="staff",
            emp_id=emp_id,
            must_change_password=bool(matched_cred.get("must_change_password", False)),
            default_module="kitchen",
            permissions=[
                "kds_tickets",
                "daily_prep_guide",
                "kitchen_stations",
                "my_profile_training",
            ],
            avatar_badge="chef",
            authenticated_at=datetime.utcnow(),
            token=signed_token,
        )

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid email or password. Please check your credentials.",
    )


@router.post("/change-password")
def change_own_password(
    payload: ChangePasswordRequest,
    authorization: Optional[str] = Header(default=None),
):
    """Allows an authenticated staff member to update their own password (stored as PBKDF2-SHA256 hash)."""
    claims = extract_bearer_payload(authorization)
    emp_id = claims.get("emp_id")
    if not emp_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Self-service password change is available for individual staff accounts.",
        )

    if len(payload.new_password.strip()) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be at least 6 characters long.",
        )

    creds = load_staff_credentials()
    rec = creds.get(str(emp_id).upper())
    if not rec or not verify_password(payload.current_password.strip(), rec.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect.",
        )

    rec["password_hash"] = hash_password(payload.new_password.strip())
    rec["must_change_password"] = False
    rec["updated_at"] = datetime.utcnow().isoformat()
    creds[str(emp_id).upper()] = rec
    save_staff_credentials(creds)
    return {"status": "password_updated", "emp_id": emp_id, "must_change_password": False}


@router.post("/admin/reset-password/{emp_id}")
def admin_reset_staff_password(
    emp_id: str,
    authorization: Optional[str] = Header(default=None),
):
    """Admin-only: generates a new random temporary password for a staff member (hash stored on disk)."""
    claims = extract_bearer_payload(authorization)
    if claims.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only administrators can reset staff passwords.",
        )

    eid = emp_id.strip().upper()
    creds = load_staff_credentials()
    existing = creds.get(eid)
    name = existing.get("name", eid) if existing else eid
    email = existing.get("email") if existing else None
    provisioned = provision_staff_credentials(eid, name, email)
    return {
        "status": "reset",
        "emp_id": provisioned["emp_id"],
        "email": provisioned["email"],
        "temp_password": provisioned["temp_password"],
        "note": "Share this one-time temporary password securely with the employee. They can change it immediately after sign-in.",
    }


@router.get("/users")
def get_available_roles_info():
    """Returns configured system roles (no passwords exposed)."""
    return [
        {
            "role": u["role"],
            "name": u["name"],
            "email": u["email"],
            "title": u["title"],
            "default_module": u["default_module"],
            "badge": u["avatar_badge"],
        }
        for u in USERS_DATABASE.values()
    ]

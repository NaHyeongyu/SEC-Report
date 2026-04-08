from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time

from app.core.config import settings


def _urlsafe_b64encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("utf-8").rstrip("=")


def _urlsafe_b64decode(raw: str) -> bytes:
    padding = "=" * (-len(raw) % 4)
    return base64.urlsafe_b64decode(raw + padding)


def _session_secret() -> str:
    configured = settings.admin_session_secret.strip()
    if configured:
        return configured
    return settings.sync_admin_token.strip()


def admin_login_configured() -> bool:
    return bool(
        settings.admin_username.strip()
        and settings.admin_password.strip()
        and _session_secret()
    )


def verify_admin_credentials(username: str, password: str) -> bool:
    expected_username = settings.admin_username.strip()
    expected_password = settings.admin_password.strip()
    if not expected_username or not expected_password:
        return False
    return secrets.compare_digest(username, expected_username) and secrets.compare_digest(password, expected_password)


def create_admin_access_token(username: str) -> str:
    issued_at = int(time.time())
    expires_at = issued_at + max(60, settings.admin_session_ttl_seconds)
    payload = {
        "username": username,
        "iat": issued_at,
        "exp": expires_at,
    }
    payload_raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    payload_b64 = _urlsafe_b64encode(payload_raw)

    signature = hmac.new(_session_secret().encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
    signature_b64 = _urlsafe_b64encode(signature)
    return f"{payload_b64}.{signature_b64}"


def verify_admin_access_token(token: str) -> str | None:
    if "." not in token:
        return None
    payload_b64, signature_b64 = token.split(".", 1)

    secret = _session_secret()
    if not secret:
        return None

    expected_signature = hmac.new(secret.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
    try:
        provided_signature = _urlsafe_b64decode(signature_b64)
    except Exception:
        return None
    if not secrets.compare_digest(provided_signature, expected_signature):
        return None

    try:
        payload_raw = _urlsafe_b64decode(payload_b64)
        payload = json.loads(payload_raw)
    except Exception:
        return None

    if not isinstance(payload, dict):
        return None

    username = str(payload.get("username", "")).strip()
    exp = int(payload.get("exp", 0))
    if not username or exp <= int(time.time()):
        return None

    if username != settings.admin_username.strip():
        return None

    return username

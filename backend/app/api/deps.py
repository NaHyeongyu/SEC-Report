from __future__ import annotations

import secrets

from fastapi import Header, HTTPException, status

from app.core.admin_auth import admin_login_configured, verify_admin_access_token
from app.core.config import settings
from app.core.db import get_db


def _parse_bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return None
    return token.strip()


def require_sync_admin(
    authorization: str | None = Header(default=None),
    x_sync_token: str | None = Header(default=None, alias="X-Sync-Token"),
) -> None:
    bearer = _parse_bearer_token(authorization)
    if bearer:
        username = verify_admin_access_token(bearer)
        if username:
            return

    # Backward-compatible fallback for direct API/scripts.
    expected = settings.sync_admin_token.strip()
    if expected and x_sync_token and secrets.compare_digest(x_sync_token, expected):
        return

    if not admin_login_configured() and not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="admin login is not configured",
        )

    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="forbidden")


__all__ = ["get_db", "require_sync_admin"]

from __future__ import annotations

from fastapi import APIRouter, Depends, Header, HTTPException, status

from app.core.admin_auth import (
    admin_login_configured,
    create_admin_access_token,
    verify_admin_access_token,
    verify_admin_credentials,
)
from app.core.config import settings
from app.schemas.admin import AdminLoginRequest, AdminLoginResponse, AdminMeResponse

router = APIRouter(prefix="/admin", tags=["admin"])


def _require_admin_user(authorization: str | None = Header(default=None)) -> str:
    if not admin_login_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="admin login is not configured",
        )
    if not authorization:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="unauthorized")

    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="unauthorized")

    username = verify_admin_access_token(token.strip())
    if not username:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="unauthorized")
    return username


@router.post("/login", response_model=AdminLoginResponse)
def admin_login(payload: AdminLoginRequest) -> AdminLoginResponse:
    if not admin_login_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="admin login is not configured",
        )

    if not verify_admin_credentials(payload.username.strip(), payload.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid credentials")

    access_token = create_admin_access_token(payload.username.strip())
    return AdminLoginResponse(
        username=payload.username.strip(),
        access_token=access_token,
        expires_in_seconds=max(60, settings.admin_session_ttl_seconds),
    )


@router.get("/me", response_model=AdminMeResponse)
def admin_me(username: str = Depends(_require_admin_user)) -> AdminMeResponse:
    return AdminMeResponse(username=username)

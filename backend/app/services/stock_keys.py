from __future__ import annotations

import base64


def to_stock_identity(*, cusip: str | None, issuer: str) -> tuple[str, str]:
    normalized_cusip = (cusip or "").strip().upper()
    if normalized_cusip:
        return ("cusip", normalized_cusip)
    return ("issuer", issuer.strip())


def encode_stock_key(*, kind: str, value: str) -> str:
    payload = f"{kind}:{value}".encode("utf-8")
    return base64.urlsafe_b64encode(payload).decode("utf-8").rstrip("=")


def decode_stock_key(stock_key: str) -> tuple[str, str]:
    padded = stock_key + ("=" * ((4 - len(stock_key) % 4) % 4))
    raw = base64.urlsafe_b64decode(padded.encode("utf-8")).decode("utf-8")
    kind, value = raw.split(":", 1)
    if kind not in {"cusip", "issuer"}:
        raise ValueError("unsupported stock key")
    return kind, value


def stock_key_from_holding(*, cusip: str | None, issuer: str) -> str:
    kind, value = to_stock_identity(cusip=cusip, issuer=issuer)
    return encode_stock_key(kind=kind, value=value)

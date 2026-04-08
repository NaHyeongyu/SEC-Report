from __future__ import annotations

import io
import re
import zipfile
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from lxml import etree

def parse_decimal(value: Any) -> Decimal | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text or text in {"-", "--", "N/A"}:
        return None
    normalized = text.replace(",", "").replace("%", "")
    normalized = normalized.replace("＋", "").replace("+", "")
    try:
        return Decimal(normalized)
    except InvalidOperation:
        return None


def parse_date_compact(value: Any) -> date | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    for fmt in ("%Y%m%d", "%Y-%m-%d", "%Y.%m.%d"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None


def _extract_edinet_from_xbrl(raw_xml: bytes) -> dict[str, Any]:
    parser = etree.XMLParser(recover=True, huge_tree=True)
    root = etree.fromstring(raw_xml, parser=parser)

    shares: Decimal | None = None
    pct: Decimal | None = None
    issuer_name: str | None = None
    reporting_name: str | None = None

    for elem in root.iter():
        if not isinstance(elem.tag, str):
            continue
        local = etree.QName(elem).localname.lower()
        text = (elem.text or "").strip()
        if not text:
            continue

        value = parse_decimal(text)
        if value is not None:
            if any(token in local for token in ["ratio", "rate", "percentage"]) and Decimal("0") <= value <= Decimal("100"):
                pct = value if pct is None else max(pct, value)
            if any(token in local for token in ["share", "stock", "holdingamount", "number"]) and value > 0:
                shares = value if shares is None else max(shares, value)

        if issuer_name is None and any(token in local for token in ["issuername", "companyname", "securityname"]):
            issuer_name = text
        if reporting_name is None and any(token in local for token in ["filername", "holdername", "shareholdername", "submittername"]):
            reporting_name = text

    return {
        "shares": shares,
        "pct": pct,
        "issuer_name": issuer_name,
        "reporting_name": reporting_name,
    }


def extract_edinet_position_from_zip(zip_bytes: bytes) -> dict[str, Any] | None:
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zf:
        xbrl_files = [name for name in zf.namelist() if name.lower().endswith(".xbrl")]
        for name in xbrl_files:
            try:
                parsed = _extract_edinet_from_xbrl(zf.read(name))
            except Exception:
                continue
            if parsed.get("shares") is not None or parsed.get("pct") is not None:
                return parsed
    return None


def sanitize_accession(value: str) -> str:
    normalized = re.sub(r"[^0-9A-Za-z_-]", "", value.strip())
    return normalized or value.strip()

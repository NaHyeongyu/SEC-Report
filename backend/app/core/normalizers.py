from __future__ import annotations

from datetime import date

VALUE_UNIT_CHANGE_DATE = date(2023, 1, 3)


def normalize_cik(raw: str) -> str:
    digits = "".join(ch for ch in str(raw).strip() if ch.isdigit())
    if not digits or len(digits) > 10:
        raise ValueError("CIK must contain 1 to 10 digits")
    return digits.zfill(10)


def normalize_accession(raw: str) -> str:
    accession = str(raw).strip()
    if not accession:
        raise ValueError("accession number cannot be empty")
    return accession


def accession_to_nodash(accession: str) -> str:
    return accession.replace("-", "")


def filing_value_usd(value_raw: int | float | str, filing_date: date) -> float:
    raw = float(value_raw)
    if filing_date < VALUE_UNIT_CHANGE_DATE:
        return raw * 1000.0
    return raw

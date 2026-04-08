from datetime import date

import pytest

from app.core.normalizers import accession_to_nodash, filing_value_usd, normalize_cik


def test_normalize_cik_pads_to_ten_digits() -> None:
    assert normalize_cik("1067983") == "0001067983"


def test_normalize_cik_rejects_invalid() -> None:
    with pytest.raises(ValueError):
        normalize_cik("abc")


def test_accession_to_nodash() -> None:
    assert accession_to_nodash("0001067983-24-000001") == "000106798324000001"


def test_filing_value_usd_unit_change() -> None:
    assert filing_value_usd(100, date(2022, 12, 31)) == 100000
    assert filing_value_usd(100, date(2023, 1, 3)) == 100

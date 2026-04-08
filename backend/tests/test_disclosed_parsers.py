import io
import zipfile
from decimal import Decimal

from app.services.disclosed_parsers import (
    extract_edinet_position_from_zip,
    parse_date_compact,
)


def test_parse_date_compact() -> None:
    assert str(parse_date_compact("20260219")) == "2026-02-19"
    assert str(parse_date_compact("2026-02-19")) == "2026-02-19"


def test_extract_edinet_position_from_zip() -> None:
    xml = b"""
    <xbrl xmlns:jpdei_cor="http://example.com/jpdei" xmlns:jppfs_cor="http://example.com/jppfs">
      <jpdei_cor:IssuerNameDEI>Test Issuer</jpdei_cor:IssuerNameDEI>
      <jpdei_cor:FilerNameInJapaneseDEI>Test Filer</jpdei_cor:FilerNameInJapaneseDEI>
      <jppfs_cor:NumberOfSharesHeld>2500000</jppfs_cor:NumberOfSharesHeld>
      <jppfs_cor:ShareholdingRatio>7.25</jppfs_cor:ShareholdingRatio>
    </xbrl>
    """
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("sample.xbrl", xml)
    parsed = extract_edinet_position_from_zip(buf.getvalue())
    assert parsed is not None
    assert parsed["shares"] == Decimal("2500000")
    assert parsed["pct"] == Decimal("7.25")

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Any

from lxml import etree

from app.core.normalizers import filing_value_usd


def _read_text(node: etree._Element, path: str) -> str | None:
    values = node.xpath(path)
    if not values:
        return None
    raw = values[0]
    if isinstance(raw, etree._Element):
        text = raw.text
    else:
        text = str(raw)
    if text is None:
        return None
    value = text.strip()
    return value or None


def _to_int(value: str | None) -> int | None:
    if value is None:
        return None
    digits = value.replace(",", "").strip()
    if not digits:
        return None
    try:
        return int(float(digits))
    except ValueError:
        return None


def _to_decimal(value: str | None) -> Decimal | None:
    if value is None:
        return None
    raw = value.replace(",", "").strip()
    if not raw:
        return None
    try:
        return Decimal(raw)
    except Exception:
        return None


def _to_date(value: str | None) -> date | None:
    if not value:
        return None
    cleaned = value.strip()[:10]
    try:
        return date.fromisoformat(cleaned)
    except ValueError:
        return None


def parse_13f_information_table(xml_text: str, report_period: date, filing_date: date) -> list[dict[str, Any]]:
    root = etree.fromstring(xml_text.encode("utf-8"))
    nodes = root.xpath("//*[local-name()='infoTable']")

    holdings: list[dict[str, Any]] = []
    for node in nodes:
        value_raw = _to_int(_read_text(node, "./*[local-name()='value']/text()"))
        if value_raw is None:
            continue

        holdings.append(
            {
                "issuer": _read_text(node, "./*[local-name()='nameOfIssuer']/text()") or "UNKNOWN",
                "title_of_class": _read_text(node, "./*[local-name()='titleOfClass']/text()"),
                "cusip": _read_text(node, "./*[local-name()='cusip']/text()"),
                "value_raw": value_raw,
                "value_usd": Decimal(str(filing_value_usd(value_raw, filing_date))),
                "shares": _to_int(
                    _read_text(
                        node,
                        "./*[local-name()='shrsOrPrnAmt']/*[local-name()='sshPrnamt']/text()",
                    )
                ),
                "share_type": _read_text(
                    node,
                    "./*[local-name()='shrsOrPrnAmt']/*[local-name()='sshPrnamtType']/text()",
                ),
                "put_call": _read_text(node, "./*[local-name()='putCall']/text()"),
                "investment_discretion": _read_text(node, "./*[local-name()='investmentDiscretion']/text()"),
                "voting_sole": _to_int(
                    _read_text(
                        node,
                        "./*[local-name()='votingAuthority']/*[local-name()='Sole']/text()",
                    )
                ),
                "voting_shared": _to_int(
                    _read_text(
                        node,
                        "./*[local-name()='votingAuthority']/*[local-name()='Shared']/text()",
                    )
                ),
                "voting_none": _to_int(
                    _read_text(
                        node,
                        "./*[local-name()='votingAuthority']/*[local-name()='None']/text()",
                    )
                ),
                "report_period": report_period,
            }
        )
    return holdings


def parse_form4_transactions(xml_text: str) -> list[dict[str, Any]]:
    root = etree.fromstring(xml_text.encode("utf-8"))

    issuer_name = _read_text(root, "//*[local-name()='issuerName']/text()")
    issuer_ticker = _read_text(root, "//*[local-name()='issuerTradingSymbol']/text()")
    insider_name = _read_text(root, "//*[local-name()='rptOwnerName']/text()")

    entries: list[dict[str, Any]] = []
    for tx in root.xpath("//*[local-name()='nonDerivativeTransaction']"):
        entries.append(
            {
                "transaction_date": _to_date(
                    _read_text(tx, "./*[local-name()='transactionDate']/*[local-name()='value']/text()")
                ),
                "issuer_name": issuer_name,
                "issuer_ticker": issuer_ticker,
                "insider_name": insider_name,
                "transaction_code": _read_text(
                    tx,
                    "./*[local-name()='transactionCoding']/*[local-name()='transactionCode']/text()",
                ),
                "transaction_shares": _to_decimal(
                    _read_text(
                        tx,
                        "./*[local-name()='transactionAmounts']/*[local-name()='transactionShares']/*[local-name()='value']/text()",
                    )
                ),
                "transaction_price": _to_decimal(
                    _read_text(
                        tx,
                        "./*[local-name()='transactionAmounts']/*[local-name()='transactionPricePerShare']/*[local-name()='value']/text()",
                    )
                ),
                "acquired_disposed_code": _read_text(
                    tx,
                    "./*[local-name()='transactionAmounts']/*[local-name()='transactionAcquiredDisposedCode']/*[local-name()='value']/text()",
                ),
                "direct_or_indirect": _read_text(
                    tx,
                    "./*[local-name()='ownershipNature']/*[local-name()='directOrIndirectOwnership']/*[local-name()='value']/text()",
                ),
            }
        )
    return entries

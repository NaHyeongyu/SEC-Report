from datetime import date

from app.services.parsers import parse_13f_information_table, parse_form4_transactions


def test_parse_13f_information_table() -> None:
    xml = """
    <informationTable>
      <infoTable>
        <nameOfIssuer>APPLE INC</nameOfIssuer>
        <titleOfClass>COM</titleOfClass>
        <cusip>037833100</cusip>
        <value>12345</value>
        <shrsOrPrnAmt>
          <sshPrnamt>1000</sshPrnamt>
          <sshPrnamtType>SH</sshPrnamtType>
        </shrsOrPrnAmt>
      </infoTable>
    </informationTable>
    """
    rows = parse_13f_information_table(xml, report_period=date(2024, 12, 31), filing_date=date(2024, 12, 31))
    assert len(rows) == 1
    assert rows[0]["issuer"] == "APPLE INC"
    assert rows[0]["value_raw"] == 12345
    assert float(rows[0]["value_usd"]) == 12345


def test_parse_form4_transactions() -> None:
    xml = """
    <ownershipDocument>
      <issuer>
        <issuerName>APPLE INC</issuerName>
        <issuerTradingSymbol>AAPL</issuerTradingSymbol>
      </issuer>
      <reportingOwner>
        <reportingOwnerId>
          <rptOwnerName>JOHN DOE</rptOwnerName>
        </reportingOwnerId>
      </reportingOwner>
      <nonDerivativeTable>
        <nonDerivativeTransaction>
          <transactionDate><value>2025-01-01</value></transactionDate>
          <transactionCoding><transactionCode>P</transactionCode></transactionCoding>
          <transactionAmounts>
            <transactionShares><value>100</value></transactionShares>
            <transactionPricePerShare><value>10.5</value></transactionPricePerShare>
            <transactionAcquiredDisposedCode><value>A</value></transactionAcquiredDisposedCode>
          </transactionAmounts>
          <ownershipNature>
            <directOrIndirectOwnership><value>D</value></directOrIndirectOwnership>
          </ownershipNature>
        </nonDerivativeTransaction>
      </nonDerivativeTable>
    </ownershipDocument>
    """
    rows = parse_form4_transactions(xml)
    assert len(rows) == 1
    assert rows[0]["issuer_ticker"] == "AAPL"
    assert rows[0]["transaction_code"] == "P"

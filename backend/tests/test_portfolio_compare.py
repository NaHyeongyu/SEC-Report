from datetime import date

from sqlalchemy.orm import Session

from app.models import Filing, Holding13F, Manager


def _seed_position(
    db_session: Session,
    *,
    manager_cik: str,
    manager_name: str,
    report_period: date,
    issuer: str,
    cusip: str,
    value_raw: int,
    filing_seq: int,
) -> None:
    manager = db_session.get(Manager, manager_cik)
    if manager is None:
        manager = Manager(cik=manager_cik, name=manager_name, entity_type="institution", last_13f_period=report_period)
        db_session.add(manager)
        db_session.flush()
    else:
        manager.last_13f_period = report_period

    accession = f"{manager_cik}-{report_period.year % 100:02d}-{filing_seq:06d}"
    filing = Filing(
        manager_cik=manager_cik,
        jurisdiction="US",
        source="SEC",
        form_type="13F-HR",
        filing_date=report_period,
        report_period=report_period,
        accession_number=accession,
        accession_number_nodash=accession.replace("-", ""),
        title="13F-HR",
        edgar_url=f"https://example.com/{accession}",
        source_url=f"https://example.com/{accession}",
    )
    db_session.add(filing)
    db_session.flush()

    db_session.add(
        Holding13F(
            manager_cik=manager_cik,
            filing_id=filing.id,
            report_period=report_period,
            issuer=issuer,
            title_of_class="COM",
            cusip=cusip,
            value_raw=value_raw,
            value_usd=value_raw * 1000,
            shares=100,
        )
    )


def test_portfolio_compare_ranks_best_match(client, db_session: Session) -> None:
    report_period = date(2025, 12, 31)
    _seed_position(
        db_session,
        manager_cik="0000000001",
        manager_name="Manager One",
        report_period=report_period,
        issuer="APPLE INC",
        cusip="037833100",
        value_raw=700,
        filing_seq=1,
    )
    _seed_position(
        db_session,
        manager_cik="0000000001",
        manager_name="Manager One",
        report_period=report_period,
        issuer="MICROSOFT CORP",
        cusip="594918104",
        value_raw=300,
        filing_seq=2,
    )
    _seed_position(
        db_session,
        manager_cik="0000000002",
        manager_name="Manager Two",
        report_period=report_period,
        issuer="APPLE INC",
        cusip="037833100",
        value_raw=200,
        filing_seq=3,
    )
    _seed_position(
        db_session,
        manager_cik="0000000002",
        manager_name="Manager Two",
        report_period=report_period,
        issuer="TESLA INC",
        cusip="88160R101",
        value_raw=800,
        filing_seq=4,
    )
    db_session.commit()

    response = client.post(
        "/api/market/portfolio-compare",
        json={
            "report_period": "2025-12-31",
            "scope": "all",
            "holdings": [
                {"issuer": "Apple", "weight_pct": 50},
                {"issuer": "Microsoft", "weight_pct": 50},
            ],
        },
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["resolved_holdings_count"] == 2
    assert payload["items"][0]["cik"] == "0000000001"
    assert payload["items"][0]["similarity_pct"] > payload["items"][1]["similarity_pct"]


def test_portfolio_compare_target_filter(client, db_session: Session) -> None:
    report_period = date(2025, 12, 31)
    _seed_position(
        db_session,
        manager_cik="0000000001",
        manager_name="Manager One",
        report_period=report_period,
        issuer="ALPHABET INC",
        cusip="02079K305",
        value_raw=500,
        filing_seq=1,
    )
    _seed_position(
        db_session,
        manager_cik="0000000002",
        manager_name="Manager Two",
        report_period=report_period,
        issuer="ALPHABET INC",
        cusip="02079K305",
        value_raw=500,
        filing_seq=2,
    )
    db_session.commit()

    response = client.post(
        "/api/market/portfolio-compare",
        json={
            "report_period": "2025-12-31",
            "target_ciks": ["1"],
            "holdings": [{"issuer": "Alphabet", "weight_pct": 100}],
        },
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["total_candidates"] == 1
    assert len(payload["items"]) == 1
    assert payload["items"][0]["cik"] == "0000000001"

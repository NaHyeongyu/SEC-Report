from datetime import date
from types import SimpleNamespace

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Filing, Holding13F, Manager


def _admin_headers(client, *, username: str, password: str) -> dict[str, str]:
    login_response = client.post(
        "/api/admin/login",
        json={
            "username": username,
            "password": password,
        },
    )
    assert login_response.status_code == 200
    token = login_response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_healthz(client) -> None:
    response = client.get("/api/healthz")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_list_managers_smoke(client, db_session: Session) -> None:
    db_session.add(
        Manager(
            cik="0001067983",
            name="Berkshire Hathaway",
            entity_type="institution",
            last_13f_period=date(2025, 12, 31),
        )
    )
    db_session.commit()

    response = client.get("/api/managers")
    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1
    assert payload["items"][0]["cik"] == "0001067983"


def test_list_managers_has_13f_filter(client, db_session: Session) -> None:
    db_session.add_all(
        [
            Manager(cik="0000000001", name="With 13F", entity_type="institution", last_13f_period=date(2025, 12, 31)),
            Manager(cik="0000000002", name="Without 13F", entity_type="institution", last_13f_period=None),
        ]
    )
    db_session.commit()

    response = client.get("/api/managers?has_13f=true")
    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1
    assert payload["items"][0]["cik"] == "0000000001"


def test_invalid_cik_validation(client) -> None:
    response = client.get("/api/managers/not-a-cik")
    assert response.status_code == 422


def test_list_super_investors_smoke(client, db_session: Session) -> None:
    original = settings.super_investor_ciks
    settings.super_investor_ciks = ["0001067983", "0001350694"]
    try:
        db_session.add(Manager(cik="0001067983", name="Berkshire Hathaway", entity_type="institution"))
        db_session.commit()

        response = client.get("/api/managers/super-investors")
        assert response.status_code == 200
        payload = response.json()
        assert payload["configured_ciks"] == ["0001067983", "0001350694"]
        assert len(payload["items"]) == 2
        assert payload["items"][0]["cik"] == "0001067983"
        assert payload["items"][0]["name"] == "Berkshire Hathaway"
        assert payload["items"][1]["cik"] == "0001350694"
    finally:
        settings.super_investor_ciks = original


def test_sync_super_investors_enqueues_jobs(client, monkeypatch) -> None:
    original = settings.super_investor_ciks
    original_token = settings.sync_admin_token
    original_admin_username = settings.admin_username
    original_admin_password = settings.admin_password
    original_admin_secret = settings.admin_session_secret
    settings.super_investor_ciks = ["0001067983", "0001350694"]
    settings.sync_admin_token = ""
    settings.admin_username = "nahyeongyu"
    settings.admin_password = "strong-password"
    settings.admin_session_secret = "strong-secret"
    monkeypatch.setattr(
        "app.api.managers.sync_manager_task.delay",
        lambda cik: SimpleNamespace(id=f"job-{cik}"),
    )
    try:
        headers = _admin_headers(client, username="nahyeongyu", password="strong-password")
        response = client.post("/api/managers/super-investors/sync", headers=headers)
        assert response.status_code == 200
        payload = response.json()
        assert payload["status"] == "queued"
        assert payload["enqueued"] == 2
        assert payload["requested_ciks"] == ["0001067983", "0001350694"]
        assert payload["job_ids"] == ["job-0001067983", "job-0001350694"]
    finally:
        settings.super_investor_ciks = original
        settings.sync_admin_token = original_token
        settings.admin_username = original_admin_username
        settings.admin_password = original_admin_password
        settings.admin_session_secret = original_admin_secret


def test_sync_super_investors_requires_admin_token(client) -> None:
    original = settings.sync_admin_token
    original_admin_username = settings.admin_username
    original_admin_password = settings.admin_password
    original_admin_secret = settings.admin_session_secret
    settings.sync_admin_token = ""
    settings.admin_username = "nahyeongyu"
    settings.admin_password = "strong-password"
    settings.admin_session_secret = "strong-secret"
    try:
        response = client.post("/api/managers/super-investors/sync")
        assert response.status_code == 403
    finally:
        settings.sync_admin_token = original
        settings.admin_username = original_admin_username
        settings.admin_password = original_admin_password
        settings.admin_session_secret = original_admin_secret


def test_admin_login_and_me(client) -> None:
    original_admin_username = settings.admin_username
    original_admin_password = settings.admin_password
    original_admin_secret = settings.admin_session_secret
    settings.admin_username = "nahyeongyu"
    settings.admin_password = "strong-password"
    settings.admin_session_secret = "strong-secret"
    try:
        login = client.post(
            "/api/admin/login",
            json={
                "username": "nahyeongyu",
                "password": "strong-password",
            },
        )
        assert login.status_code == 200
        token = login.json()["access_token"]

        me = client.get("/api/admin/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["username"] == "nahyeongyu"
    finally:
        settings.admin_username = original_admin_username
        settings.admin_password = original_admin_password
        settings.admin_session_secret = original_admin_secret


def test_admin_login_invalid_credentials(client) -> None:
    original_admin_username = settings.admin_username
    original_admin_password = settings.admin_password
    original_admin_secret = settings.admin_session_secret
    settings.admin_username = "nahyeongyu"
    settings.admin_password = "strong-password"
    settings.admin_session_secret = "strong-secret"
    try:
        login = client.post(
            "/api/admin/login",
            json={
                "username": "nahyeongyu",
                "password": "wrong-password",
            },
        )
        assert login.status_code == 401
    finally:
        settings.admin_username = original_admin_username
        settings.admin_password = original_admin_password
        settings.admin_session_secret = original_admin_secret


def _seed_holding(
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


def test_market_and_stocks_api_smoke(client, db_session: Session) -> None:
    current = date(2025, 12, 31)
    previous = date(2025, 9, 30)

    _seed_holding(
        db_session,
        manager_cik="0000000001",
        manager_name="Manager A",
        report_period=previous,
        issuer="APPLE INC",
        cusip="037833100",
        value_raw=1000,
        filing_seq=1,
    )
    _seed_holding(
        db_session,
        manager_cik="0000000001",
        manager_name="Manager A",
        report_period=current,
        issuer="APPLE INC",
        cusip="037833100",
        value_raw=2000,
        filing_seq=2,
    )
    _seed_holding(
        db_session,
        manager_cik="0000000002",
        manager_name="Manager B",
        report_period=current,
        issuer="APPLE INC",
        cusip="037833100",
        value_raw=500,
        filing_seq=3,
    )
    db_session.commit()

    overview = client.get("/api/market/overview")
    assert overview.status_code == 200
    overview_payload = overview.json()
    assert overview_payload["total_managers"] == 2
    assert overview_payload["avg_holdings_count"] == 1
    assert overview_payload["top_stock"] is not None

    crowded = client.get("/api/market/crowded-trades")
    assert crowded.status_code == 200
    crowded_payload = crowded.json()
    assert crowded_payload["total"] >= 1
    assert crowded_payload["items"][0]["new_manager_count"] >= 0

    stock_key = crowded_payload["items"][0]["stock_key"]
    summary = client.get(f"/api/stocks/{stock_key}")
    assert summary.status_code == 200
    summary_payload = summary.json()
    assert summary_payload["holder_count"] == 2

    search = client.get("/api/stocks/search?q=apple")
    assert search.status_code == 200
    search_payload = search.json()
    assert len(search_payload["items"]) >= 1
    assert search_payload["items"][0]["issuer"] == "APPLE INC"

    holders = client.get(f"/api/stocks/{stock_key}/holders")
    assert holders.status_code == 200
    assert holders.json()["total"] == 2

    trend = client.get(f"/api/stocks/{stock_key}/trend")
    assert trend.status_code == 200
    assert len(trend.json()["points"]) == 2

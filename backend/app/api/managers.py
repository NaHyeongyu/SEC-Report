from __future__ import annotations

from datetime import date
from typing import TypeVar

from celery.exceptions import CeleryError
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ValidationError
from sqlalchemy import asc, desc, func, literal, select
from sqlalchemy.orm import Session

from app.api.deps import get_db, require_sync_admin
from app.core.cache import cache_key, cache_read_json, cache_write_json, get_dataset_version
from app.core.config import settings
from app.core.normalizers import normalize_cik
from app.models import Filing, Form4Transaction, Holding13F, Manager, Signal13DG
from app.schemas.manager import (
    BulkSyncResponse,
    ChangesResponse,
    FilingItem,
    FilingsResponse,
    HoldingChangeItem,
    HoldingItem,
    HoldingWeightItem,
    ManagerListItem,
    ManagerListResponse,
    ManagerSummaryResponse,
    PortfolioHistoryPoint,
    PortfolioResponse,
    SignalItem,
    SignalsResponse,
    SuperInvestorListResponse,
    SyncJobResponse,
)
from app.workers.tasks import sync_manager_task

router = APIRouter(prefix="/managers", tags=["managers"])
ResponseModelT = TypeVar("ResponseModelT", bound=BaseModel)


def _normalize_or_422(cik: str) -> str:
    try:
        return normalize_cik(cik)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc


def _manager_or_404(db: Session, cik: str) -> Manager:
    manager = db.get(Manager, cik)
    if manager is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="manager not found")
    return manager


def _cache_key(prefix: str, payload: dict) -> str:
    return cache_key("manager", prefix, payload, dataset_version=get_dataset_version())


def _cache_read(key: str, schema: type[ResponseModelT]) -> ResponseModelT | None:
    payload = cache_read_json(key)
    if payload is None:
        return None
    try:
        return schema.model_validate(payload)
    except ValidationError:
        return None


def _cache_write(key: str, payload: BaseModel) -> None:
    cache_write_json(key, payload.model_dump(mode="json"), settings.manager_cache_ttl_seconds)


@router.get("", response_model=ManagerListResponse)
def list_managers(
    q: str | None = Query(default=None, description="Name or CIK search"),
    has_13f: bool = Query(default=False, description="Only include managers with a 13F period"),
    limit: int = Query(default=30, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> ManagerListResponse:
    query_text = (q or "").strip()
    cache_key_value = _cache_key(
        "list",
        {
            "q": query_text,
            "has_13f": has_13f,
            "limit": limit,
            "offset": offset,
        },
    )
    cached = _cache_read(cache_key_value, ManagerListResponse)
    if cached:
        return cached

    stmt = select(Manager)
    count_stmt = select(func.count()).select_from(Manager)

    if has_13f:
        stmt = stmt.where(Manager.last_13f_period.is_not(None))
        count_stmt = count_stmt.where(Manager.last_13f_period.is_not(None))

    if query_text:
        q_like = f"%{query_text}%"
        stmt = stmt.where((Manager.name.ilike(q_like)) | (Manager.cik.like(q_like)))
        count_stmt = count_stmt.where((Manager.name.ilike(q_like)) | (Manager.cik.like(q_like)))

    stmt = stmt.order_by(desc(Manager.last_synced_at), Manager.name).limit(limit).offset(offset)
    managers = db.execute(stmt).scalars().all()
    total = db.execute(count_stmt).scalar_one()

    response = ManagerListResponse(items=[ManagerListItem.model_validate(manager) for manager in managers], total=total)
    _cache_write(cache_key_value, response)
    return response


@router.get("/super-investors", response_model=SuperInvestorListResponse)
def list_super_investors(db: Session = Depends(get_db)) -> SuperInvestorListResponse:
    configured_ciks = settings.super_investor_ciks
    cache_key_value = _cache_key(
        "super_investors",
        {
            "configured_ciks": configured_ciks,
        },
    )
    cached = _cache_read(cache_key_value, SuperInvestorListResponse)
    if cached:
        return cached

    if not configured_ciks:
        response = SuperInvestorListResponse(configured_ciks=[], items=[])
        _cache_write(cache_key_value, response)
        return response

    rows = db.execute(select(Manager).where(Manager.cik.in_(configured_ciks))).scalars().all()
    by_cik = {manager.cik: manager for manager in rows}

    items: list[ManagerListItem] = []
    for cik in configured_ciks:
        manager = by_cik.get(cik)
        if manager is None:
            items.append(
                ManagerListItem(
                    cik=cik,
                    name=f"CIK {cik}",
                    last_synced_at=None,
                    last_13f_period=None,
                )
            )
        else:
            items.append(ManagerListItem.model_validate(manager))
    response = SuperInvestorListResponse(configured_ciks=configured_ciks, items=items)
    _cache_write(cache_key_value, response)
    return response


@router.post("/super-investors/sync", response_model=BulkSyncResponse)
def sync_super_investors(
    ciks: str | None = Query(default=None, description="Optional comma-separated CIK list"),
    _: None = Depends(require_sync_admin),
) -> BulkSyncResponse:
    if ciks:
        try:
            requested_ciks = [normalize_cik(item) for item in ciks.split(",") if item.strip()]
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    else:
        requested_ciks = settings.super_investor_ciks

    # Preserve order and remove duplicates.
    deduped_ciks: list[str] = []
    seen: set[str] = set()
    for cik in requested_ciks:
        if cik not in seen:
            deduped_ciks.append(cik)
            seen.add(cik)

    if not deduped_ciks:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="no super investor CIKs configured")

    job_ids: list[str] = []
    for cik in deduped_ciks:
        try:
            task = sync_manager_task.delay(cik)
        except CeleryError as exc:
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
        job_ids.append(task.id)

    return BulkSyncResponse(
        status="queued",
        requested_ciks=deduped_ciks,
        enqueued=len(job_ids),
        job_ids=job_ids,
    )


@router.get("/{cik}", response_model=ManagerSummaryResponse)
def get_manager_summary(cik: str, db: Session = Depends(get_db)) -> ManagerSummaryResponse:
    normalized_cik = _normalize_or_422(cik)
    cache_key_value = _cache_key("summary", {"cik": normalized_cik})
    cached = _cache_read(cache_key_value, ManagerSummaryResponse)
    if cached:
        return cached

    manager = _manager_or_404(db, normalized_cik)
    latest_period = manager.last_13f_period
    holdings_count = 0
    total_value = 0.0
    top1_weight = 0.0
    top5_weight = 0.0
    qoq_delta_value = 0.0
    qoq_delta_pct: float | None = None
    if latest_period:
        holdings = db.execute(
            select(Holding13F).where(
                Holding13F.manager_cik == normalized_cik,
                Holding13F.report_period == latest_period,
            )
        ).scalars().all()
        holdings_count = len(holdings)
        total_value = float(sum(float(holding.value_usd) for holding in holdings))
        ordered_values = sorted((float(holding.value_usd) for holding in holdings), reverse=True)
        top1 = ordered_values[0] if ordered_values else 0.0
        top5 = sum(ordered_values[:5])
        if total_value > 0:
            top1_weight = (top1 / total_value) * 100.0
            top5_weight = (top5 / total_value) * 100.0

        previous_period = db.execute(
            select(func.max(Holding13F.report_period)).where(
                Holding13F.manager_cik == normalized_cik,
                Holding13F.report_period < latest_period,
            )
        ).scalar_one_or_none()
        if previous_period is not None:
            previous_total = db.execute(
                select(func.sum(Holding13F.value_usd)).where(
                    Holding13F.manager_cik == normalized_cik,
                    Holding13F.report_period == previous_period,
                )
            ).scalar_one_or_none()
            previous_total_value = float(previous_total or 0.0)
            qoq_delta_value = total_value - previous_total_value
            qoq_delta_pct = (qoq_delta_value / previous_total_value * 100.0) if previous_total_value else None

    form4_count = db.execute(
        select(func.count()).select_from(Form4Transaction).where(Form4Transaction.manager_cik == normalized_cik)
    ).scalar_one()
    signal_count = db.execute(
        select(func.count()).select_from(Signal13DG).where(Signal13DG.manager_cik == normalized_cik)
    ).scalar_one()

    response = ManagerSummaryResponse(
        cik=manager.cik,
        name=manager.name,
        last_synced_at=manager.last_synced_at,
        last_13f_period=manager.last_13f_period,
        holdings_count=holdings_count,
        total_value_usd=total_value,
        top1_weight_pct=top1_weight,
        top5_weight_pct=top5_weight,
        qoq_delta_value_usd=qoq_delta_value,
        qoq_delta_pct=qoq_delta_pct,
        recent_form4_count=form4_count,
        recent_13dg_count=signal_count,
    )
    _cache_write(cache_key_value, response)
    return response


@router.get("/{cik}/portfolio", response_model=PortfolioResponse)
def get_manager_portfolio(
    cik: str,
    report_period: date | None = Query(default=None),
    sort: str = Query(default="value_desc"),
    limit: int | None = Query(default=None, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> PortfolioResponse:
    normalized_cik = _normalize_or_422(cik)
    manager = _manager_or_404(db, normalized_cik)

    target_period = report_period or manager.last_13f_period
    cache_key_value = _cache_key(
        "portfolio",
        {
            "cik": normalized_cik,
            "report_period": target_period,
            "sort": sort,
            "limit": limit,
            "offset": offset,
        },
    )
    cached = _cache_read(cache_key_value, PortfolioResponse)
    if cached:
        return cached

    if target_period is None:
        response = PortfolioResponse(
            manager_cik=normalized_cik,
            report_period=None,
            total_value_usd=0,
            holdings_count=0,
            holdings=[],
            top_weights=[],
            history=[],
        )
        _cache_write(cache_key_value, response)
        return response

    total_value = float(
        db.execute(
            select(func.sum(Holding13F.value_usd)).where(
                Holding13F.manager_cik == normalized_cik,
                Holding13F.report_period == target_period,
            )
        ).scalar_one_or_none()
        or 0.0
    )
    total_count = int(
        db.execute(
            select(func.count()).select_from(Holding13F).where(
                Holding13F.manager_cik == normalized_cik,
                Holding13F.report_period == target_period,
            )
        ).scalar_one()
    )

    order_clause = desc(Holding13F.value_usd)
    if sort == "issuer_asc":
        order_clause = asc(Holding13F.issuer)
    elif sort == "issuer_desc":
        order_clause = desc(Holding13F.issuer)
    elif sort == "weight_asc" or sort == "value_asc":
        order_clause = asc(Holding13F.value_usd)

    holdings_stmt = (
        select(Holding13F)
        .where(Holding13F.manager_cik == normalized_cik, Holding13F.report_period == target_period)
        .order_by(order_clause)
    )
    if limit is not None:
        holdings_stmt = holdings_stmt.limit(limit).offset(offset)
    holdings = db.execute(holdings_stmt).scalars().all()

    items: list[HoldingItem] = []
    for holding in holdings:
        value_usd = float(holding.value_usd)
        items.append(
            HoldingItem(
                issuer=holding.issuer,
                title_of_class=holding.title_of_class,
                cusip=holding.cusip,
                ticker=holding.cusip,
                shares=holding.shares,
                value_usd=value_usd,
                value_raw=holding.value_raw,
                pct_of_portfolio=(value_usd / total_value * 100.0) if total_value else 0.0,
            )
        )

    top_holdings = db.execute(
        select(Holding13F)
        .where(Holding13F.manager_cik == normalized_cik, Holding13F.report_period == target_period)
        .order_by(desc(Holding13F.value_usd))
        .limit(10)
    ).scalars().all()
    top_weights = [
        HoldingWeightItem(
            issuer=holding.issuer,
            value_usd=float(holding.value_usd),
            pct=(float(holding.value_usd) / total_value * 100.0) if total_value else 0.0,
        )
        for holding in top_holdings
    ]

    history_rows = db.execute(
        select(Holding13F.report_period, func.sum(Holding13F.value_usd))
        .where(Holding13F.manager_cik == normalized_cik)
        .group_by(Holding13F.report_period)
        .order_by(Holding13F.report_period)
    ).all()
    history = [
        PortfolioHistoryPoint(report_period=row[0], total_value_usd=float(row[1] or 0))
        for row in history_rows
        if row[0] is not None
    ]

    response = PortfolioResponse(
        manager_cik=normalized_cik,
        report_period=target_period,
        total_value_usd=total_value,
        holdings_count=total_count,
        holdings=items,
        top_weights=top_weights,
        history=history,
    )
    _cache_write(cache_key_value, response)
    return response


@router.get("/{cik}/changes", response_model=ChangesResponse)
def get_manager_changes(
    cik: str,
    current_period: date | None = Query(default=None),
    db: Session = Depends(get_db),
) -> ChangesResponse:
    normalized_cik = _normalize_or_422(cik)
    cache_key_value = _cache_key(
        "changes",
        {
            "cik": normalized_cik,
            "current_period": current_period,
        },
    )
    cached = _cache_read(cache_key_value, ChangesResponse)
    if cached:
        return cached

    manager = _manager_or_404(db, normalized_cik)

    periods = db.execute(
        select(Holding13F.report_period)
        .where(Holding13F.manager_cik == normalized_cik)
        .distinct()
        .order_by(desc(Holding13F.report_period))
    ).scalars().all()

    if not periods:
        response = ChangesResponse(manager_cik=normalized_cik, current_period=None, previous_period=None, items=[])
        _cache_write(cache_key_value, response)
        return response

    current = current_period or manager.last_13f_period or periods[0]
    previous = next((period for period in periods if period < current), None)
    if previous is None:
        response = ChangesResponse(manager_cik=normalized_cik, current_period=current, previous_period=None, items=[])
        _cache_write(cache_key_value, response)
        return response

    key_expr = func.coalesce(Holding13F.cusip, Holding13F.issuer + ":" + func.coalesce(Holding13F.title_of_class, ""))

    def period_holdings_subquery(period: date, alias_name: str):
        return (
            select(
                key_expr.label("key"),
                func.max(Holding13F.issuer).label("issuer"),
                func.max(Holding13F.cusip).label("cusip"),
                func.sum(Holding13F.value_usd).label("value_usd"),
            )
            .where(
                Holding13F.manager_cik == normalized_cik,
                Holding13F.report_period == period,
            )
            .group_by(key_expr)
            .subquery(alias_name)
        )

    current_holdings = period_holdings_subquery(current, "current_holdings")
    previous_holdings = period_holdings_subquery(previous, "previous_holdings")

    current_rows = db.execute(
        select(
            current_holdings.c.key,
            current_holdings.c.issuer,
            current_holdings.c.cusip,
            current_holdings.c.value_usd.label("current_value"),
            previous_holdings.c.value_usd.label("previous_value"),
        ).select_from(
            current_holdings.outerjoin(previous_holdings, current_holdings.c.key == previous_holdings.c.key)
        )
    ).all()

    closed_rows = db.execute(
        select(
            previous_holdings.c.key,
            previous_holdings.c.issuer,
            previous_holdings.c.cusip,
            literal(0.0).label("current_value"),
            previous_holdings.c.value_usd.label("previous_value"),
        )
        .select_from(previous_holdings.outerjoin(current_holdings, previous_holdings.c.key == current_holdings.c.key))
        .where(current_holdings.c.key.is_(None))
    ).all()

    rows: list[HoldingChangeItem] = []

    for row in current_rows:
        previous_value = float(row.previous_value or 0.0)
        current_value = float(row.current_value or 0.0)
        delta = current_value - previous_value
        if row.previous_value is None:
            change_type = "NEW"
        elif delta > 0:
            change_type = "INCREASED"
        elif delta < 0:
            change_type = "REDUCED"
        else:
            change_type = "UNCHANGED"

        rows.append(
            HoldingChangeItem(
                key=row.key,
                issuer=row.issuer,
                cusip=row.cusip,
                change_type=change_type,
                previous_value_usd=previous_value,
                current_value_usd=current_value,
                delta_value_usd=delta,
                delta_pct=(delta / previous_value * 100.0) if previous_value else None,
            )
        )

    for row in closed_rows:
        previous_value = float(row.previous_value or 0.0)
        rows.append(
            HoldingChangeItem(
                key=row.key,
                issuer=row.issuer,
                cusip=row.cusip,
                change_type="CLOSED",
                previous_value_usd=previous_value,
                current_value_usd=0.0,
                delta_value_usd=-previous_value,
                delta_pct=-100.0 if previous_value else None,
            )
        )

    rows.sort(key=lambda item: abs(item.delta_value_usd), reverse=True)
    response = ChangesResponse(manager_cik=normalized_cik, current_period=current, previous_period=previous, items=rows)
    _cache_write(cache_key_value, response)
    return response


@router.get("/{cik}/signals", response_model=SignalsResponse)
def get_manager_signals(
    cik: str,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> SignalsResponse:
    normalized_cik = _normalize_or_422(cik)
    cache_key_value = _cache_key(
        "signals",
        {
            "cik": normalized_cik,
            "limit": limit,
        },
    )
    cached = _cache_read(cache_key_value, SignalsResponse)
    if cached:
        return cached

    _manager_or_404(db, normalized_cik)

    form4_rows = db.execute(
        select(Form4Transaction, Filing)
        .join(Filing, Filing.id == Form4Transaction.filing_id)
        .where(Form4Transaction.manager_cik == normalized_cik)
        .order_by(desc(Form4Transaction.transaction_date), desc(Form4Transaction.id))
        .limit(limit)
    ).all()

    thirteen_rows = db.execute(
        select(Signal13DG, Filing)
        .join(Filing, Filing.id == Signal13DG.filing_id)
        .where(Signal13DG.manager_cik == normalized_cik)
        .order_by(desc(Signal13DG.event_date), desc(Signal13DG.id))
        .limit(limit)
    ).all()

    items: list[SignalItem] = []
    for tx, filing in form4_rows:
        description = tx.transaction_code or "Form 4 transaction"
        if tx.transaction_shares is not None:
            description = f"{description} {tx.transaction_shares} shares"
        items.append(
            SignalItem(
                signal_type="FORM4",
                form_type=filing.form_type,
                event_date=tx.transaction_date,
                issuer=tx.issuer_name,
                actor=tx.insider_name,
                description=description,
                edgar_url=filing.edgar_url,
            )
        )

    for signal, filing in thirteen_rows:
        items.append(
            SignalItem(
                signal_type="13DG",
                form_type=signal.form_type,
                event_date=signal.event_date,
                issuer=signal.subject_name,
                actor=None,
                description="Schedule 13D/G event",
                edgar_url=filing.edgar_url,
            )
        )

    items.sort(key=lambda item: item.event_date or date.min, reverse=True)
    response = SignalsResponse(manager_cik=normalized_cik, items=items[:limit])
    _cache_write(cache_key_value, response)
    return response


@router.get("/{cik}/filings", response_model=FilingsResponse)
def get_manager_filings(
    cik: str,
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
) -> FilingsResponse:
    normalized_cik = _normalize_or_422(cik)
    cache_key_value = _cache_key(
        "filings",
        {
            "cik": normalized_cik,
            "limit": limit,
        },
    )
    cached = _cache_read(cache_key_value, FilingsResponse)
    if cached:
        return cached

    _manager_or_404(db, normalized_cik)

    filings = db.execute(
        select(Filing)
        .where(Filing.manager_cik == normalized_cik)
        .order_by(desc(Filing.filing_date), desc(Filing.id))
        .limit(limit)
    ).scalars().all()

    response = FilingsResponse(
        manager_cik=normalized_cik,
        items=[
            FilingItem(
                form_type=filing.form_type,
                filing_date=filing.filing_date,
                report_period=filing.report_period,
                accession_number=filing.accession_number,
                edgar_url=filing.edgar_url,
            )
            for filing in filings
        ],
    )
    _cache_write(cache_key_value, response)
    return response


@router.post("/{cik}/sync", response_model=SyncJobResponse)
def sync_manager(cik: str, _: None = Depends(require_sync_admin)) -> SyncJobResponse:
    normalized_cik = _normalize_or_422(cik)
    try:
        task = sync_manager_task.delay(normalized_cik)
    except CeleryError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc

    return SyncJobResponse(job_id=task.id, status="queued")

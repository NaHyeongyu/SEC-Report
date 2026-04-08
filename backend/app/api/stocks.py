from __future__ import annotations

from collections import defaultdict
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, asc, case, desc, func, literal, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.models import Holding13F, Manager
from app.schemas.analytics import (
    StockSearchItem,
    StockSearchResponse,
    StockEventItem,
    StockEventsResponse,
    StockHolderItem,
    StockHoldersResponse,
    StockSummaryResponse,
    StockTrendPoint,
    StockTrendResponse,
)
from app.services.stock_keys import decode_stock_key, encode_stock_key

router = APIRouter(prefix="/stocks", tags=["stocks"])


def _resolve_report_period(db: Session, report_period: date | None) -> date | None:
    if report_period is not None:
        return report_period
    return db.execute(select(func.max(Holding13F.report_period))).scalar_one_or_none()


def _resolve_previous_period(db: Session, current: date | None) -> date | None:
    if current is None:
        return None
    return db.execute(select(func.max(Holding13F.report_period)).where(Holding13F.report_period < current)).scalar_one_or_none()


def _stock_filter(kind: str, value: str):
    if kind == "cusip":
        return Holding13F.cusip == value
    return and_(Holding13F.issuer == value, or_(Holding13F.cusip.is_(None), Holding13F.cusip == ""))


def _stock_identity_expressions():
    has_cusip = and_(Holding13F.cusip.is_not(None), Holding13F.cusip != "")
    stock_kind = case((has_cusip, literal("cusip")), else_=literal("issuer"))
    stock_value = case((has_cusip, Holding13F.cusip), else_=Holding13F.issuer)
    return stock_kind, stock_value


def _decode_or_422(stock_key: str) -> tuple[str, str]:
    try:
        return decode_stock_key(stock_key)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="invalid stock key") from exc


def _manager_totals(db: Session, report_period: date | None) -> dict[str, float]:
    if report_period is None:
        return {}
    rows = db.execute(
        select(Holding13F.manager_cik, func.sum(Holding13F.value_usd))
        .where(Holding13F.report_period == report_period)
        .group_by(Holding13F.manager_cik)
    ).all()
    return {row[0]: float(row[1] or 0.0) for row in rows}


def _stock_manager_values(db: Session, *, report_period: date | None, kind: str, value: str) -> dict[str, float]:
    if report_period is None:
        return {}
    rows = db.execute(
        select(Holding13F.manager_cik, func.sum(Holding13F.value_usd))
        .where(Holding13F.report_period == report_period, _stock_filter(kind, value))
        .group_by(Holding13F.manager_cik)
    ).all()
    return {row[0]: float(row[1] or 0.0) for row in rows}


def _manager_name_map(db: Session) -> dict[str, str]:
    rows = db.execute(select(Manager.cik, Manager.name)).all()
    return {row[0]: row[1] for row in rows}


@router.get("/search", response_model=StockSearchResponse)
def search_stocks(
    q: str = Query(..., min_length=1),
    report_period: date | None = Query(default=None),
    limit: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
) -> StockSearchResponse:
    current = _resolve_report_period(db, report_period)
    if current is None:
        return StockSearchResponse(report_period=None, items=[])

    needle = q.strip()
    if not needle:
        return StockSearchResponse(report_period=current, items=[])

    q_like = f"%{needle}%"
    stock_kind, stock_value = _stock_identity_expressions()
    holder_count_expr = func.count(func.distinct(Holding13F.manager_cik))
    total_value_expr = func.sum(Holding13F.value_usd)
    issuer_expr = func.max(Holding13F.issuer)

    rows = db.execute(
        select(
            stock_kind.label("stock_kind"),
            stock_value.label("stock_value"),
            issuer_expr.label("issuer"),
            holder_count_expr.label("holder_count"),
            total_value_expr.label("total_value_usd"),
        )
        .where(
            Holding13F.report_period == current,
            or_(
                Holding13F.issuer.ilike(q_like),
                Holding13F.cusip.ilike(q_like),
            ),
        )
        .group_by(stock_kind, stock_value)
        .order_by(desc(holder_count_expr), desc(total_value_expr), asc(issuer_expr))
        .limit(limit)
    ).all()

    items: list[StockSearchItem] = []
    for row in rows:
        kind = str(row.stock_kind)
        value = str(row.stock_value or "")
        normalized_value = value.strip().upper() if kind == "cusip" else value.strip()
        if not normalized_value:
            continue
        items.append(
            StockSearchItem(
                stock_key=encode_stock_key(kind=kind, value=normalized_value),
                ticker=normalized_value if kind == "cusip" else None,
                issuer=str(row.issuer or normalized_value),
                holder_count=int(row.holder_count or 0),
                total_value_usd=float(row.total_value_usd or 0.0),
            )
        )
    return StockSearchResponse(report_period=current, items=items)


@router.get("/{stock_key}", response_model=StockSummaryResponse)
def get_stock_summary(
    stock_key: str,
    report_period: date | None = Query(default=None),
    db: Session = Depends(get_db),
) -> StockSummaryResponse:
    kind, value = _decode_or_422(stock_key)
    current = _resolve_report_period(db, report_period)
    previous = _resolve_previous_period(db, current)

    current_values = _stock_manager_values(db, report_period=current, kind=kind, value=value)
    previous_values = _stock_manager_values(db, report_period=previous, kind=kind, value=value)

    if not current_values and not previous_values:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="stock not found")

    manager_totals = _manager_totals(db, current)
    holder_count = len(current_values)
    total_value = sum(current_values.values())
    avg_weight = 0.0
    if holder_count > 0:
        weight_sum = 0.0
        for manager_cik, value_usd in current_values.items():
            manager_total = manager_totals.get(manager_cik, 0.0)
            if manager_total > 0:
                weight_sum += (value_usd / manager_total) * 100.0
        avg_weight = weight_sum / holder_count

    current_set = set(current_values.keys())
    previous_set = set(previous_values.keys())
    issuer = value
    if kind == "cusip":
        issuer_row = db.execute(
            select(Holding13F.issuer)
            .where(Holding13F.report_period == current, Holding13F.cusip == value)
            .limit(1)
        ).scalar_one_or_none()
        if issuer_row:
            issuer = issuer_row

    return StockSummaryResponse(
        stock_key=encode_stock_key(kind=kind, value=value),
        ticker=value if kind == "cusip" else None,
        issuer=issuer,
        report_period=current,
        previous_period=previous,
        holder_count=holder_count,
        total_value_usd=total_value,
        avg_weight_pct=avg_weight,
        new_entries_count=len(current_set - previous_set),
        closed_count=len(previous_set - current_set),
    )


@router.get("/{stock_key}/holders", response_model=StockHoldersResponse)
def get_stock_holders(
    stock_key: str,
    report_period: date | None = Query(default=None),
    sort: str = Query(default="weight_desc"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> StockHoldersResponse:
    kind, value = _decode_or_422(stock_key)
    current = _resolve_report_period(db, report_period)
    previous = _resolve_previous_period(db, current)

    current_values = _stock_manager_values(db, report_period=current, kind=kind, value=value)
    previous_values = _stock_manager_values(db, report_period=previous, kind=kind, value=value)
    if not current_values and not previous_values:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="stock not found")

    manager_totals = _manager_totals(db, current)
    previous_set = set(previous_values.keys())
    names = _manager_name_map(db)

    items: list[StockHolderItem] = []
    for manager_cik, value_usd in current_values.items():
        manager_total = manager_totals.get(manager_cik, 0.0)
        items.append(
            StockHolderItem(
                manager_cik=manager_cik,
                manager_name=names.get(manager_cik, manager_cik),
                value_usd=value_usd,
                weight_pct=(value_usd / manager_total * 100.0) if manager_total else 0.0,
                is_new=manager_cik not in previous_set,
                is_closed=False,
            )
        )

    if sort == "value_desc":
        items.sort(key=lambda item: item.value_usd, reverse=True)
    else:
        items.sort(key=lambda item: item.weight_pct, reverse=True)

    total = len(items)
    paged = items[offset : offset + limit]
    return StockHoldersResponse(stock_key=encode_stock_key(kind=kind, value=value), report_period=current, items=paged, total=total)


@router.get("/{stock_key}/events", response_model=StockEventsResponse)
def get_stock_events(
    stock_key: str,
    report_period: date | None = Query(default=None),
    limit: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
) -> StockEventsResponse:
    kind, value = _decode_or_422(stock_key)
    current = _resolve_report_period(db, report_period)
    previous = _resolve_previous_period(db, current)

    current_values = _stock_manager_values(db, report_period=current, kind=kind, value=value)
    previous_values = _stock_manager_values(db, report_period=previous, kind=kind, value=value)
    if not current_values and not previous_values:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="stock not found")

    current_totals = _manager_totals(db, current)
    previous_totals = _manager_totals(db, previous)
    names = _manager_name_map(db)

    current_set = set(current_values.keys())
    previous_set = set(previous_values.keys())

    new_entries = sorted(current_set - previous_set)
    closed = sorted(previous_set - current_set)

    new_items = [
        StockEventItem(
            event_type="NEW",
            manager_cik=manager_cik,
            manager_name=names.get(manager_cik, manager_cik),
            value_usd=current_values.get(manager_cik, 0.0),
            weight_pct=(
                current_values.get(manager_cik, 0.0) / current_totals.get(manager_cik, 1.0) * 100.0
                if current_totals.get(manager_cik, 0.0)
                else 0.0
            ),
        )
        for manager_cik in new_entries[:limit]
    ]
    closed_items = [
        StockEventItem(
            event_type="CLOSED",
            manager_cik=manager_cik,
            manager_name=names.get(manager_cik, manager_cik),
            value_usd=previous_values.get(manager_cik, 0.0),
            weight_pct=(
                previous_values.get(manager_cik, 0.0) / previous_totals.get(manager_cik, 1.0) * 100.0
                if previous_totals.get(manager_cik, 0.0)
                else 0.0
            ),
        )
        for manager_cik in closed[:limit]
    ]

    return StockEventsResponse(
        stock_key=encode_stock_key(kind=kind, value=value),
        report_period=current,
        previous_period=previous,
        new_entries=new_items,
        closed=closed_items,
    )


@router.get("/{stock_key}/trend", response_model=StockTrendResponse)
def get_stock_trend(
    stock_key: str,
    db: Session = Depends(get_db),
) -> StockTrendResponse:
    kind, value = _decode_or_422(stock_key)

    rows = db.execute(
        select(
            Holding13F.report_period,
            func.count(func.distinct(Holding13F.manager_cik)),
            func.sum(Holding13F.value_usd),
            func.max(Holding13F.issuer),
        )
        .where(_stock_filter(kind, value))
        .group_by(Holding13F.report_period)
        .order_by(Holding13F.report_period)
    ).all()

    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="stock not found")

    points = [
        StockTrendPoint(
            report_period=row[0],
            holder_count=int(row[1] or 0),
            total_value_usd=float(row[2] or 0.0),
        )
        for row in rows
    ]
    issuer = rows[-1][3] if rows[-1][3] else value
    return StockTrendResponse(
        stock_key=encode_stock_key(kind=kind, value=value),
        ticker=value if kind == "cusip" else None,
        issuer=issuer,
        points=points,
    )

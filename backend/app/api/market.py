from __future__ import annotations

from collections import defaultdict
from datetime import date
import math
from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy import and_, asc, case, desc, func, literal, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.cache import cache_key, cache_read_json, cache_write_json, get_dataset_version
from app.core.config import settings
from app.core.normalizers import normalize_cik
from app.models import Holding13F, Manager
from app.schemas.analytics import (
    CrowdedTradeItem,
    CrowdedTradesResponse,
    ManagerCardItem,
    ManagerCardTopHolding,
    ManagerCardsResponse,
    MarketOverviewResponse,
    MarketOverviewTopStock,
    MarketPeriodsResponse,
    PortfolioCompareItem,
    PortfolioCompareMatchedHolding,
    PortfolioCompareRequest,
    PortfolioCompareResolvedHolding,
    PortfolioCompareResponse,
)
from app.services.stock_keys import decode_stock_key, encode_stock_key

router = APIRouter(prefix="/market", tags=["market"])


def _cache_key(prefix: str, payload: dict[str, Any]) -> str:
    return cache_key("market", prefix, payload, dataset_version=get_dataset_version())


def _cache_read(key: str) -> dict[str, Any] | None:
    return cache_read_json(key)


def _cache_write(key: str, payload: dict[str, Any]) -> None:
    cache_write_json(key, payload, settings.market_cache_ttl_seconds)


def _resolve_report_period(db: Session, report_period: date | None) -> date | None:
    if report_period is not None:
        return report_period
    return db.execute(select(func.max(Holding13F.report_period))).scalar_one_or_none()


def _resolve_previous_period(db: Session, current_period: date | None) -> date | None:
    if current_period is None:
        return None
    return db.execute(
        select(func.max(Holding13F.report_period)).where(Holding13F.report_period < current_period)
    ).scalar_one_or_none()


def _stock_identity_expressions():
    has_cusip = and_(Holding13F.cusip.is_not(None), Holding13F.cusip != "")
    stock_kind = case((has_cusip, literal("cusip")), else_=literal("issuer"))
    stock_value = case((has_cusip, Holding13F.cusip), else_=Holding13F.issuer)
    return stock_kind, stock_value


def _manager_totals_subquery(report_period: date):
    return (
        select(
            Holding13F.manager_cik.label("manager_cik"),
            func.sum(Holding13F.value_usd).label("manager_total_value"),
        )
        .where(Holding13F.report_period == report_period)
        .group_by(Holding13F.manager_cik)
        .subquery("manager_totals")
    )


def _stock_manager_values_subquery(report_period: date):
    stock_kind, stock_value = _stock_identity_expressions()
    return (
        select(
            Holding13F.manager_cik.label("manager_cik"),
            stock_kind.label("stock_kind"),
            stock_value.label("stock_value"),
            func.max(Holding13F.issuer).label("issuer"),
            func.sum(Holding13F.value_usd).label("value_usd"),
        )
        .where(Holding13F.report_period == report_period)
        .group_by(Holding13F.manager_cik, stock_kind, stock_value)
        .subquery("stock_manager_values")
    )


def _stock_pairs_subquery(report_period: date, alias_name: str):
    stock_manager_values = _stock_manager_values_subquery(report_period)
    return select(
        stock_manager_values.c.manager_cik.label("manager_cik"),
        stock_manager_values.c.stock_kind.label("stock_kind"),
        stock_manager_values.c.stock_value.label("stock_value"),
    ).subquery(alias_name)


def _stock_aggregates_subquery(report_period: date):
    manager_totals = _manager_totals_subquery(report_period)
    stock_manager_values = _stock_manager_values_subquery(report_period)
    weight_expr = case(
        (manager_totals.c.manager_total_value > 0, stock_manager_values.c.value_usd / manager_totals.c.manager_total_value * 100.0),
        else_=0.0,
    )
    return (
        select(
            stock_manager_values.c.stock_kind,
            stock_manager_values.c.stock_value,
            func.max(stock_manager_values.c.issuer).label("issuer"),
            func.count().label("holder_count"),
            func.sum(stock_manager_values.c.value_usd).label("total_value_usd"),
            func.avg(weight_expr).label("avg_weight_pct"),
        )
        .join(manager_totals, manager_totals.c.manager_cik == stock_manager_values.c.manager_cik)
        .group_by(stock_manager_values.c.stock_kind, stock_manager_values.c.stock_value)
        .subquery("stock_aggregates")
    )


def _encode_stock(*, stock_kind: str, stock_value: str) -> tuple[str, str | None]:
    normalized_value = stock_value.strip().upper() if stock_kind == "cusip" else stock_value
    stock_key = encode_stock_key(kind=stock_kind, value=normalized_value)
    ticker = normalized_value if stock_kind == "cusip" else None
    return stock_key, ticker


def _canonical_stock_value(stock_kind: str, stock_value: str) -> str:
    if stock_kind == "cusip":
        return stock_value.strip().upper()
    return stock_value.strip()


def _resolve_input_portfolio(
    db: Session,
    *,
    report_period: date,
    request: PortfolioCompareRequest,
) -> tuple[
    dict[tuple[str, str], float],
    dict[tuple[str, str], str],
    list[str],
    list[PortfolioCompareResolvedHolding],
]:
    stock_kind, stock_value = _stock_identity_expressions()
    rows = db.execute(
        select(
            stock_kind.label("stock_kind"),
            stock_value.label("stock_value"),
            func.max(Holding13F.issuer).label("issuer"),
            func.count(func.distinct(Holding13F.manager_cik)).label("holder_count"),
            func.sum(Holding13F.value_usd).label("total_value_usd"),
        )
        .where(Holding13F.report_period == report_period)
        .group_by(stock_kind, stock_value)
    ).all()

    universe: dict[tuple[str, str], dict[str, float | str]] = {}
    issuer_exact: dict[str, tuple[str, str]] = {}
    issuer_exact_score: dict[str, tuple[float, float]] = {}
    issuer_candidates: list[tuple[str, tuple[str, str], float, float]] = []

    for row in rows:
        kind = str(row.stock_kind)
        value = _canonical_stock_value(kind, str(row.stock_value or ""))
        issuer = str(row.issuer or value).strip()
        if not value:
            continue

        key = (kind, value)
        holder_count = float(row.holder_count or 0.0)
        total_value_usd = float(row.total_value_usd or 0.0)
        universe[key] = {
            "issuer": issuer,
            "holder_count": holder_count,
            "total_value_usd": total_value_usd,
        }

        issuer_lower = issuer.lower()
        score = (holder_count, total_value_usd)
        previous = issuer_exact_score.get(issuer_lower)
        if previous is None or score > previous:
            issuer_exact[issuer_lower] = key
            issuer_exact_score[issuer_lower] = score
        issuer_candidates.append((issuer_lower, key, holder_count, total_value_usd))

    unresolved_inputs: list[str] = []
    raw_weights: dict[tuple[str, str], float] = defaultdict(float)

    for item in request.holdings:
        label = item.stock_key or item.cusip or item.issuer or "unknown"
        if item.weight_pct is not None and item.weight_pct > 0:
            amount = float(item.weight_pct)
        elif item.value_usd is not None and item.value_usd > 0:
            amount = float(item.value_usd)
        else:
            unresolved_inputs.append(label)
            continue

        resolved_key: tuple[str, str] | None = None

        if item.stock_key:
            try:
                decoded_kind, decoded_value = decode_stock_key(item.stock_key)
                candidate_key = (decoded_kind, _canonical_stock_value(decoded_kind, decoded_value))
                if candidate_key in universe:
                    resolved_key = candidate_key
            except Exception:
                unresolved_inputs.append(label)
                continue
        elif item.cusip:
            candidate_key = ("cusip", item.cusip.strip().upper())
            if candidate_key in universe:
                resolved_key = candidate_key
        elif item.issuer:
            query = item.issuer.strip().lower()
            if query:
                resolved_key = issuer_exact.get(query)
                if resolved_key is None:
                    matched = [
                        candidate
                        for candidate in issuer_candidates
                        if query in candidate[0] or candidate[0] in query
                    ]
                    if matched:
                        matched.sort(key=lambda candidate: (-candidate[2], -candidate[3], len(candidate[0])))
                        resolved_key = matched[0][1]

        if resolved_key is None:
            unresolved_inputs.append(label)
            continue

        raw_weights[resolved_key] += amount

    if not raw_weights:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="no resolvable holdings in request",
        )

    total_amount = sum(raw_weights.values())
    normalized_weights: dict[tuple[str, str], float] = {}
    normalized_holdings: list[PortfolioCompareResolvedHolding] = []

    for key, amount in sorted(raw_weights.items(), key=lambda item: item[1], reverse=True):
        weight = amount / total_amount if total_amount > 0 else 0.0
        normalized_weights[key] = weight
        issuer = str(universe.get(key, {}).get("issuer") or key[1])
        normalized_holdings.append(
            PortfolioCompareResolvedHolding(
                stock_key=encode_stock_key(kind=key[0], value=key[1]),
                issuer=issuer,
                weight_pct=weight * 100.0,
            )
        )

    issuer_lookup = {key: str(info.get("issuer") or key[1]) for key, info in universe.items()}
    deduped_unresolved = list(dict.fromkeys(unresolved_inputs))
    return normalized_weights, issuer_lookup, deduped_unresolved, normalized_holdings


def _build_manager_weight_map(
    db: Session,
    *,
    report_period: date,
    candidate_ciks: list[str],
) -> tuple[dict[str, dict[tuple[str, str], float]], dict[str, int], dict[tuple[str, str], str]]:
    if not candidate_ciks:
        return {}, {}, {}

    stock_kind, stock_value = _stock_identity_expressions()
    rows = db.execute(
        select(
            Holding13F.manager_cik.label("manager_cik"),
            stock_kind.label("stock_kind"),
            stock_value.label("stock_value"),
            func.max(Holding13F.issuer).label("issuer"),
            func.sum(Holding13F.value_usd).label("value_usd"),
        )
        .where(Holding13F.report_period == report_period, Holding13F.manager_cik.in_(candidate_ciks))
        .group_by(Holding13F.manager_cik, stock_kind, stock_value)
    ).all()

    manager_raw_values: dict[str, dict[tuple[str, str], float]] = defaultdict(dict)
    manager_totals: dict[str, float] = defaultdict(float)
    issuer_lookup: dict[tuple[str, str], str] = {}

    for row in rows:
        kind = str(row.stock_kind)
        value = _canonical_stock_value(kind, str(row.stock_value or ""))
        if not value:
            continue
        key = (kind, value)
        value_usd = float(row.value_usd or 0.0)
        manager_raw_values[row.manager_cik][key] = value_usd
        manager_totals[row.manager_cik] += value_usd
        if key not in issuer_lookup and row.issuer:
            issuer_lookup[key] = str(row.issuer)

    manager_weights: dict[str, dict[tuple[str, str], float]] = {}
    manager_holdings_count: dict[str, int] = {}
    for cik, raw_values in manager_raw_values.items():
        total_value = manager_totals.get(cik, 0.0)
        if total_value <= 0:
            continue
        normalized = {key: value / total_value for key, value in raw_values.items() if value > 0}
        manager_weights[cik] = normalized
        manager_holdings_count[cik] = len(normalized)

    return manager_weights, manager_holdings_count, issuer_lookup


def _cosine_similarity(
    left: dict[tuple[str, str], float],
    right: dict[tuple[str, str], float],
) -> float:
    dot = sum(left.get(key, 0.0) * right.get(key, 0.0) for key in left)
    left_norm = math.sqrt(sum(value * value for value in left.values()))
    right_norm = math.sqrt(sum(value * value for value in right.values()))
    if left_norm == 0 or right_norm == 0:
        return 0.0
    return dot / (left_norm * right_norm)


def _manager_cards_base_subquery(report_period: date, previous_period: date | None, q: str | None):
    current_totals = (
        select(
            Holding13F.manager_cik.label("manager_cik"),
            func.sum(Holding13F.value_usd).label("total_value_usd"),
            func.count().label("holdings_count"),
        )
        .where(Holding13F.report_period == report_period)
        .group_by(Holding13F.manager_cik)
        .subquery("current_totals")
    )

    ranked_current = (
        select(
            Holding13F.manager_cik.label("manager_cik"),
            Holding13F.value_usd.label("value_usd"),
            func.row_number()
            .over(partition_by=Holding13F.manager_cik, order_by=Holding13F.value_usd.desc())
            .label("rank"),
        )
        .where(Holding13F.report_period == report_period)
        .subquery("ranked_current")
    )
    top5_totals = (
        select(
            ranked_current.c.manager_cik.label("manager_cik"),
            func.sum(ranked_current.c.value_usd).label("top5_value_usd"),
        )
        .where(ranked_current.c.rank <= 5)
        .group_by(ranked_current.c.manager_cik)
        .subquery("top5_totals")
    )

    top5_concentration = case(
        (
            current_totals.c.total_value_usd > 0,
            func.coalesce(top5_totals.c.top5_value_usd, 0.0) / current_totals.c.total_value_usd * 100.0,
        ),
        else_=0.0,
    )

    stmt = (
        select(
            Manager.cik.label("cik"),
            Manager.name.label("name"),
            Manager.last_synced_at.label("last_synced_at"),
            current_totals.c.total_value_usd.label("total_value_usd"),
            current_totals.c.holdings_count.label("holdings_count"),
            top5_concentration.label("top5_concentration_pct"),
        )
        .join(current_totals, current_totals.c.manager_cik == Manager.cik)
        .outerjoin(top5_totals, top5_totals.c.manager_cik == Manager.cik)
    )

    if previous_period is not None:
        previous_totals = (
            select(
                Holding13F.manager_cik.label("manager_cik"),
                func.sum(Holding13F.value_usd).label("total_value_usd"),
            )
            .where(Holding13F.report_period == previous_period)
            .group_by(Holding13F.manager_cik)
            .subquery("previous_totals")
        )
        previous_total_value = func.coalesce(previous_totals.c.total_value_usd, 0.0)
        qoq_delta_value = current_totals.c.total_value_usd - previous_total_value
        qoq_delta_pct = case(
            (previous_total_value > 0, qoq_delta_value / previous_total_value * 100.0),
            else_=None,
        )
        stmt = stmt.add_columns(
            qoq_delta_value.label("qoq_delta_value_usd"),
            qoq_delta_pct.label("qoq_delta_pct"),
        ).outerjoin(previous_totals, previous_totals.c.manager_cik == Manager.cik)
    else:
        stmt = stmt.add_columns(
            literal(0.0).label("qoq_delta_value_usd"),
            literal(None).label("qoq_delta_pct"),
        )

    if q:
        q_like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Manager.name.ilike(q_like), Manager.cik.like(q_like)))

    return stmt.subquery("manager_cards_base")


def _top_holdings_map(
    db: Session,
    *,
    report_period: date,
    manager_ciks: list[str],
    manager_total_values: dict[str, float],
) -> dict[str, list[ManagerCardTopHolding]]:
    if not manager_ciks:
        return {}

    stock_kind, stock_value = _stock_identity_expressions()
    manager_stock_totals = (
        select(
            Holding13F.manager_cik.label("manager_cik"),
            stock_kind.label("stock_kind"),
            stock_value.label("stock_value"),
            func.max(Holding13F.issuer).label("issuer"),
            func.sum(Holding13F.value_usd).label("value_usd"),
        )
        .where(Holding13F.report_period == report_period, Holding13F.manager_cik.in_(manager_ciks))
        .group_by(Holding13F.manager_cik, stock_kind, stock_value)
        .subquery("manager_stock_totals")
    )
    ranked = (
        select(
            manager_stock_totals.c.manager_cik,
            manager_stock_totals.c.stock_kind,
            manager_stock_totals.c.stock_value,
            manager_stock_totals.c.issuer,
            manager_stock_totals.c.value_usd,
            func.row_number()
            .over(partition_by=manager_stock_totals.c.manager_cik, order_by=manager_stock_totals.c.value_usd.desc())
            .label("rank"),
        )
        .subquery("ranked_manager_stocks")
    )
    rows = db.execute(
        select(
            ranked.c.manager_cik,
            ranked.c.stock_kind,
            ranked.c.stock_value,
            ranked.c.issuer,
            ranked.c.value_usd,
        )
        .where(ranked.c.rank <= 3)
        .order_by(ranked.c.manager_cik, ranked.c.rank)
    ).all()

    top_holdings: dict[str, list[ManagerCardTopHolding]] = defaultdict(list)
    for row in rows:
        manager_total = manager_total_values.get(row.manager_cik, 0.0)
        stock_value_text = str(row.stock_value or "")
        stock_key, ticker = _encode_stock(stock_kind=row.stock_kind, stock_value=stock_value_text)
        value_usd = float(row.value_usd or 0.0)
        top_holdings[row.manager_cik].append(
            ManagerCardTopHolding(
                stock_key=stock_key,
                ticker=ticker,
                issuer=row.issuer,
                weight_pct=(value_usd / manager_total * 100.0) if manager_total else 0.0,
            )
        )
    return dict(top_holdings)


@router.get("/periods", response_model=MarketPeriodsResponse)
def get_market_periods(
    limit: int = Query(default=8, ge=1, le=40),
    db: Session = Depends(get_db),
) -> MarketPeriodsResponse:
    rows = db.execute(
        select(Holding13F.report_period)
        .where(Holding13F.report_period.is_not(None))
        .distinct()
        .order_by(desc(Holding13F.report_period))
        .limit(limit)
    ).all()
    periods = [row[0] for row in rows if row[0] is not None]
    return MarketPeriodsResponse(periods=periods)


@router.get("/overview", response_model=MarketOverviewResponse)
def get_market_overview(
    report_period: date | None = Query(default=None),
    db: Session = Depends(get_db),
) -> MarketOverviewResponse:
    current_period = _resolve_report_period(db, report_period)
    previous_period = _resolve_previous_period(db, current_period)

    if current_period is None:
        return MarketOverviewResponse(
            report_period=None,
            previous_period=None,
            total_managers=0,
            total_value_usd=0.0,
            avg_holdings_count=0.0,
            top_stock=None,
            new_entries_count=0,
        )

    cache_key = _cache_key(
        "overview",
        {
            "current_period": current_period,
            "previous_period": previous_period,
        },
    )
    cached = _cache_read(cache_key)
    if cached:
        return MarketOverviewResponse.model_validate(cached)

    total_managers = int(
        db.execute(
            select(func.count(func.distinct(Holding13F.manager_cik))).where(Holding13F.report_period == current_period)
        ).scalar_one()
        or 0
    )
    total_value_usd = float(
        db.execute(select(func.sum(Holding13F.value_usd)).where(Holding13F.report_period == current_period)).scalar_one_or_none()
        or 0.0
    )
    holdings_count_by_manager = (
        select(
            Holding13F.manager_cik.label("manager_cik"),
            func.count().label("holdings_count"),
        )
        .where(Holding13F.report_period == current_period)
        .group_by(Holding13F.manager_cik)
        .subquery("holdings_count_by_manager")
    )
    avg_holdings_count = float(
        db.execute(select(func.avg(holdings_count_by_manager.c.holdings_count))).scalar_one_or_none() or 0.0
    )

    stock_aggregates = _stock_aggregates_subquery(current_period)
    top_row = db.execute(
        select(
            stock_aggregates.c.stock_kind,
            stock_aggregates.c.stock_value,
            stock_aggregates.c.issuer,
            stock_aggregates.c.holder_count,
            stock_aggregates.c.avg_weight_pct,
            stock_aggregates.c.total_value_usd,
        )
        .order_by(
            desc(stock_aggregates.c.holder_count),
            desc(stock_aggregates.c.avg_weight_pct),
            desc(stock_aggregates.c.total_value_usd),
        )
        .limit(1)
    ).one_or_none()

    top_stock: MarketOverviewTopStock | None = None
    if top_row is not None:
        stock_value = str(top_row.stock_value or "")
        stock_key, ticker = _encode_stock(stock_kind=top_row.stock_kind, stock_value=stock_value)
        top_stock = MarketOverviewTopStock(
            stock_key=stock_key,
            ticker=ticker,
            issuer=top_row.issuer,
            holder_count=int(top_row.holder_count or 0),
            avg_weight_pct=float(top_row.avg_weight_pct or 0.0),
        )

    current_pairs = _stock_pairs_subquery(current_period, "current_pairs")
    if previous_period is None:
        new_entries_count = int(db.execute(select(func.count()).select_from(current_pairs)).scalar_one() or 0)
    else:
        previous_pairs = _stock_pairs_subquery(previous_period, "previous_pairs")
        new_entries_count = int(
            db.execute(
                select(func.count())
                .select_from(
                    current_pairs.outerjoin(
                        previous_pairs,
                        and_(
                            current_pairs.c.manager_cik == previous_pairs.c.manager_cik,
                            current_pairs.c.stock_kind == previous_pairs.c.stock_kind,
                            current_pairs.c.stock_value == previous_pairs.c.stock_value,
                        ),
                    )
                )
                .where(previous_pairs.c.manager_cik.is_(None))
            ).scalar_one()
            or 0
        )

    response = MarketOverviewResponse(
        report_period=current_period,
        previous_period=previous_period,
        total_managers=total_managers,
        total_value_usd=total_value_usd,
        avg_holdings_count=avg_holdings_count,
        top_stock=top_stock,
        new_entries_count=new_entries_count,
    )
    _cache_write(cache_key, response.model_dump(mode="json"))
    return response


@router.get("/crowded-trades", response_model=CrowdedTradesResponse)
def get_crowded_trades(
    report_period: date | None = Query(default=None),
    sort: str = Query(default="holders_desc"),
    limit: int = Query(default=15, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    include_total: bool = Query(default=True),
    db: Session = Depends(get_db),
) -> CrowdedTradesResponse:
    current_period = _resolve_report_period(db, report_period)
    previous_period = _resolve_previous_period(db, current_period)

    if current_period is None:
        return CrowdedTradesResponse(report_period=None, previous_period=None, items=[], total=0)

    cache_key = _cache_key(
        "crowded",
        {
            "current_period": current_period,
            "previous_period": previous_period,
            "sort": sort,
            "limit": limit,
            "offset": offset,
            "include_total": include_total,
        },
    )
    cached = _cache_read(cache_key)
    if cached:
        return CrowdedTradesResponse.model_validate(cached)

    stock_aggregates = _stock_aggregates_subquery(current_period)
    if previous_period is not None:
        current_pairs = _stock_pairs_subquery(current_period, "current_pairs")
        previous_pairs = _stock_pairs_subquery(previous_period, "previous_pairs")
        previous_counts = (
            select(
                previous_pairs.c.stock_kind.label("stock_kind"),
                previous_pairs.c.stock_value.label("stock_value"),
                func.count().label("previous_holder_count"),
            )
            .group_by(previous_pairs.c.stock_kind, previous_pairs.c.stock_value)
            .subquery("previous_counts")
        )
        new_entry_counts = (
            select(
                current_pairs.c.stock_kind.label("stock_kind"),
                current_pairs.c.stock_value.label("stock_value"),
                func.count().label("new_manager_count"),
            )
            .select_from(
                current_pairs.outerjoin(
                    previous_pairs,
                    and_(
                        current_pairs.c.manager_cik == previous_pairs.c.manager_cik,
                        current_pairs.c.stock_kind == previous_pairs.c.stock_kind,
                        current_pairs.c.stock_value == previous_pairs.c.stock_value,
                    ),
                )
            )
            .where(previous_pairs.c.manager_cik.is_(None))
            .group_by(current_pairs.c.stock_kind, current_pairs.c.stock_value)
            .subquery("new_entry_counts")
        )
        closed_entry_counts = (
            select(
                previous_pairs.c.stock_kind.label("stock_kind"),
                previous_pairs.c.stock_value.label("stock_value"),
                func.count().label("closed_manager_count"),
            )
            .select_from(
                previous_pairs.outerjoin(
                    current_pairs,
                    and_(
                        previous_pairs.c.manager_cik == current_pairs.c.manager_cik,
                        previous_pairs.c.stock_kind == current_pairs.c.stock_kind,
                        previous_pairs.c.stock_value == current_pairs.c.stock_value,
                    ),
                )
            )
            .where(current_pairs.c.manager_cik.is_(None))
            .group_by(previous_pairs.c.stock_kind, previous_pairs.c.stock_value)
            .subquery("closed_entry_counts")
        )
        crowded_stmt = (
            select(
                stock_aggregates.c.stock_kind,
                stock_aggregates.c.stock_value,
                stock_aggregates.c.issuer,
                stock_aggregates.c.holder_count,
                stock_aggregates.c.avg_weight_pct,
                stock_aggregates.c.total_value_usd,
                (stock_aggregates.c.holder_count - func.coalesce(previous_counts.c.previous_holder_count, 0)).label(
                    "holders_delta"
                ),
                func.coalesce(new_entry_counts.c.new_manager_count, 0).label("new_manager_count"),
                func.coalesce(closed_entry_counts.c.closed_manager_count, 0).label("closed_manager_count"),
            )
            .select_from(
                stock_aggregates.outerjoin(
                    previous_counts,
                    and_(
                        stock_aggregates.c.stock_kind == previous_counts.c.stock_kind,
                        stock_aggregates.c.stock_value == previous_counts.c.stock_value,
                    ),
                )
                .outerjoin(
                    new_entry_counts,
                    and_(
                        stock_aggregates.c.stock_kind == new_entry_counts.c.stock_kind,
                        stock_aggregates.c.stock_value == new_entry_counts.c.stock_value,
                    ),
                )
                .outerjoin(
                    closed_entry_counts,
                    and_(
                        stock_aggregates.c.stock_kind == closed_entry_counts.c.stock_kind,
                        stock_aggregates.c.stock_value == closed_entry_counts.c.stock_value,
                    ),
                )
            )
            .subquery("crowded_base")
        )
    else:
        crowded_stmt = (
            select(
                stock_aggregates.c.stock_kind,
                stock_aggregates.c.stock_value,
                stock_aggregates.c.issuer,
                stock_aggregates.c.holder_count,
                stock_aggregates.c.avg_weight_pct,
                stock_aggregates.c.total_value_usd,
                literal(None).label("holders_delta"),
                literal(None).label("new_manager_count"),
                literal(None).label("closed_manager_count"),
            )
            .subquery("crowded_base")
        )

    total = int(db.execute(select(func.count()).select_from(crowded_stmt)).scalar_one() or 0) if include_total else 0

    if sort == "avg_weight_desc":
        order_by = [desc(crowded_stmt.c.avg_weight_pct), desc(crowded_stmt.c.holder_count), asc(crowded_stmt.c.issuer)]
    elif sort == "value_desc":
        order_by = [desc(crowded_stmt.c.total_value_usd), desc(crowded_stmt.c.holder_count), asc(crowded_stmt.c.issuer)]
    elif sort == "holders_delta_desc":
        order_by = [
            desc(func.coalesce(crowded_stmt.c.holders_delta, -999_999)),
            desc(crowded_stmt.c.holder_count),
            asc(crowded_stmt.c.issuer),
        ]
    elif sort == "new_entries_desc":
        order_by = [
            desc(func.coalesce(crowded_stmt.c.new_manager_count, -999_999)),
            desc(crowded_stmt.c.holder_count),
            asc(crowded_stmt.c.issuer),
        ]
    elif sort == "issuer_asc":
        order_by = [asc(crowded_stmt.c.issuer), desc(crowded_stmt.c.holder_count)]
    else:
        order_by = [desc(crowded_stmt.c.holder_count), desc(crowded_stmt.c.avg_weight_pct), asc(crowded_stmt.c.issuer)]

    rows = db.execute(select(*crowded_stmt.c).order_by(*order_by).limit(limit).offset(offset)).all()
    items: list[CrowdedTradeItem] = []
    for row in rows:
        stock_value = str(row.stock_value or "")
        stock_key, ticker = _encode_stock(stock_kind=row.stock_kind, stock_value=stock_value)
        items.append(
            CrowdedTradeItem(
                stock_key=stock_key,
                ticker=ticker,
                issuer=row.issuer,
                holder_count=int(row.holder_count or 0),
                avg_weight_pct=float(row.avg_weight_pct or 0.0),
                total_value_usd=float(row.total_value_usd or 0.0),
                holders_delta=int(row.holders_delta) if row.holders_delta is not None else None,
                new_manager_count=int(row.new_manager_count) if row.new_manager_count is not None else None,
                closed_manager_count=int(row.closed_manager_count) if row.closed_manager_count is not None else None,
            )
        )

    response = CrowdedTradesResponse(
        report_period=current_period,
        previous_period=previous_period,
        items=items,
        total=total,
    )
    _cache_write(cache_key, response.model_dump(mode="json"))
    return response


@router.get("/manager-cards", response_model=ManagerCardsResponse)
def get_manager_cards(
    report_period: date | None = Query(default=None),
    q: str | None = Query(default=None),
    sort: str = Query(default="total_value_desc"),
    limit: int = Query(default=24, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    include_top_holdings: bool = Query(default=True),
    db: Session = Depends(get_db),
) -> ManagerCardsResponse:
    current_period = _resolve_report_period(db, report_period)
    previous_period = _resolve_previous_period(db, current_period)

    if current_period is None:
        return ManagerCardsResponse(report_period=None, previous_period=None, items=[], total=0)

    cache_key = _cache_key(
        "manager_cards",
        {
            "current_period": current_period,
            "previous_period": previous_period,
            "q": q,
            "sort": sort,
            "limit": limit,
            "offset": offset,
            "include_top_holdings": include_top_holdings,
        },
    )
    cached = _cache_read(cache_key)
    if cached:
        return ManagerCardsResponse.model_validate(cached)

    base = _manager_cards_base_subquery(current_period, previous_period, q)
    total = int(db.execute(select(func.count()).select_from(base)).scalar_one() or 0)

    if sort == "name_asc":
        order_by = [asc(base.c.name), asc(base.c.cik)]
    elif sort == "qoq_desc":
        order_by = [
            desc(func.coalesce(base.c.qoq_delta_pct, -999_999.0)),
            desc(base.c.qoq_delta_value_usd),
            asc(base.c.name),
        ]
    elif sort == "concentration_desc":
        order_by = [desc(base.c.top5_concentration_pct), desc(base.c.total_value_usd), asc(base.c.name)]
    else:
        order_by = [desc(base.c.total_value_usd), asc(base.c.name)]

    rows = db.execute(select(*base.c).order_by(*order_by).limit(limit).offset(offset)).all()
    top_holdings: dict[str, list[ManagerCardTopHolding]] = {}
    if include_top_holdings:
        manager_total_values = {row.cik: float(row.total_value_usd or 0.0) for row in rows}
        top_holdings = _top_holdings_map(
            db,
            report_period=current_period,
            manager_ciks=list(manager_total_values.keys()),
            manager_total_values=manager_total_values,
        )

    items = [
        ManagerCardItem(
            cik=row.cik,
            name=row.name,
            last_synced_at=row.last_synced_at,
            report_period=current_period,
            total_value_usd=float(row.total_value_usd or 0.0),
            holdings_count=int(row.holdings_count or 0),
            top5_concentration_pct=float(row.top5_concentration_pct or 0.0),
            qoq_delta_value_usd=float(row.qoq_delta_value_usd or 0.0),
            qoq_delta_pct=float(row.qoq_delta_pct) if row.qoq_delta_pct is not None else None,
            top_holdings=top_holdings.get(row.cik, []),
        )
        for row in rows
    ]

    response = ManagerCardsResponse(
        report_period=current_period,
        previous_period=previous_period,
        items=items,
        total=total,
    )
    _cache_write(cache_key, response.model_dump(mode="json"))
    return response


@router.post("/portfolio-compare", response_model=PortfolioCompareResponse)
def compare_portfolio_with_managers(
    payload: PortfolioCompareRequest = Body(...),
    db: Session = Depends(get_db),
) -> PortfolioCompareResponse:
    if not payload.holdings:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="holdings must not be empty")

    current_period = _resolve_report_period(db, payload.report_period)
    if current_period is None:
        return PortfolioCompareResponse(
            report_period=None,
            scope=payload.scope,
            total_candidates=0,
            input_holdings_count=len(payload.holdings),
            resolved_holdings_count=0,
            unresolved_inputs=[],
            normalized_holdings=[],
            items=[],
        )

    available_ciks = set(
        db.execute(select(Holding13F.manager_cik).where(Holding13F.report_period == current_period).distinct()).scalars().all()
    )
    super_set = set(settings.super_investor_ciks)

    if payload.target_ciks:
        requested_targets: list[str] = []
        for raw_cik in payload.target_ciks:
            try:
                normalized = normalize_cik(raw_cik)
            except ValueError as exc:
                raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
            if normalized not in requested_targets:
                requested_targets.append(normalized)
        candidate_ciks = [cik for cik in requested_targets if cik in available_ciks]
    elif payload.scope == "super":
        candidate_ciks = [cik for cik in settings.super_investor_ciks if cik in available_ciks]
    else:
        candidate_ciks = sorted(available_ciks)

    (
        input_weights,
        input_issuer_lookup,
        unresolved_inputs,
        normalized_holdings,
    ) = _resolve_input_portfolio(
        db,
        report_period=current_period,
        request=payload,
    )

    if not candidate_ciks:
        return PortfolioCompareResponse(
            report_period=current_period,
            scope=payload.scope,
            total_candidates=0,
            input_holdings_count=len(payload.holdings),
            resolved_holdings_count=len(normalized_holdings),
            unresolved_inputs=unresolved_inputs,
            normalized_holdings=normalized_holdings,
            items=[],
        )

    manager_weights, manager_holdings_count, manager_issuer_lookup = _build_manager_weight_map(
        db,
        report_period=current_period,
        candidate_ciks=candidate_ciks,
    )
    if not manager_weights:
        return PortfolioCompareResponse(
            report_period=current_period,
            scope=payload.scope,
            total_candidates=0,
            input_holdings_count=len(payload.holdings),
            resolved_holdings_count=len(normalized_holdings),
            unresolved_inputs=unresolved_inputs,
            normalized_holdings=normalized_holdings,
            items=[],
        )

    names = {
        row[0]: row[1]
        for row in db.execute(
            select(Manager.cik, Manager.name).where(Manager.cik.in_(list(manager_weights.keys())))
        ).all()
    }

    match_limit = max(1, min(payload.match_limit, 20))
    result_items: list[PortfolioCompareItem] = []
    for cik, weights in manager_weights.items():
        overlap = sum(min(input_weights.get(key, 0.0), weights.get(key, 0.0)) for key in input_weights)
        cosine = _cosine_similarity(input_weights, weights)

        union_keys = set(input_weights.keys()) | set(weights.keys())
        weighted_union = sum(max(input_weights.get(key, 0.0), weights.get(key, 0.0)) for key in union_keys)
        weighted_jaccard = overlap / weighted_union if weighted_union > 0 else 0.0

        similarity = (overlap * 0.5 + cosine * 0.3 + weighted_jaccard * 0.2) * 100.0

        matched_keys = [key for key in input_weights if weights.get(key, 0.0) > 0]
        matched_keys.sort(
            key=lambda key: min(input_weights.get(key, 0.0), weights.get(key, 0.0)),
            reverse=True,
        )

        matched_holdings = [
            PortfolioCompareMatchedHolding(
                stock_key=encode_stock_key(kind=key[0], value=key[1]),
                issuer=input_issuer_lookup.get(key) or manager_issuer_lookup.get(key) or key[1],
                user_weight_pct=input_weights.get(key, 0.0) * 100.0,
                manager_weight_pct=weights.get(key, 0.0) * 100.0,
                overlap_weight_pct=min(input_weights.get(key, 0.0), weights.get(key, 0.0)) * 100.0,
            )
            for key in matched_keys[:match_limit]
        ]

        result_items.append(
            PortfolioCompareItem(
                cik=cik,
                name=names.get(cik, cik),
                is_super_investor=cik in super_set,
                similarity_pct=similarity,
                overlap_weight_pct=overlap * 100.0,
                cosine_similarity_pct=cosine * 100.0,
                jaccard_similarity_pct=weighted_jaccard * 100.0,
                matched_holdings_count=len(matched_keys),
                manager_holdings_count=manager_holdings_count.get(cik, len(weights)),
                matched_holdings=matched_holdings,
            )
        )

    result_items.sort(
        key=lambda item: (
            item.similarity_pct,
            item.overlap_weight_pct,
            item.matched_holdings_count,
        ),
        reverse=True,
    )
    max_items = max(1, min(payload.limit, 200))
    items = result_items[:max_items]

    return PortfolioCompareResponse(
        report_period=current_period,
        scope=payload.scope,
        total_candidates=len(result_items),
        input_holdings_count=len(payload.holdings),
        resolved_holdings_count=len(normalized_holdings),
        unresolved_inputs=unresolved_inputs,
        normalized_holdings=normalized_holdings,
        items=items,
    )

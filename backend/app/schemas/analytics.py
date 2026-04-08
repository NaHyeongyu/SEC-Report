from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel


class StockRef(BaseModel):
    stock_key: str
    ticker: str | None = None
    issuer: str


class MarketOverviewTopStock(BaseModel):
    stock_key: str
    ticker: str | None = None
    issuer: str
    holder_count: int
    avg_weight_pct: float


class MarketOverviewResponse(BaseModel):
    report_period: date | None = None
    previous_period: date | None = None
    total_managers: int
    total_value_usd: float
    avg_holdings_count: float
    top_stock: MarketOverviewTopStock | None = None
    new_entries_count: int


class MarketPeriodsResponse(BaseModel):
    periods: list[date]


class CrowdedTradeItem(BaseModel):
    stock_key: str
    ticker: str | None = None
    issuer: str
    holder_count: int
    avg_weight_pct: float
    total_value_usd: float
    holders_delta: int | None = None
    new_manager_count: int | None = None
    closed_manager_count: int | None = None


class CrowdedTradesResponse(BaseModel):
    report_period: date | None = None
    previous_period: date | None = None
    items: list[CrowdedTradeItem]
    total: int


class DashboardConcentrationItem(BaseModel):
    cik: str
    name: str
    total_value_usd: float
    holdings_count: int
    top5_concentration_pct: float


class MarketDashboardResponse(BaseModel):
    report_period: date | None = None
    previous_period: date | None = None
    overview: MarketOverviewResponse
    crowded_items: list[CrowdedTradeItem]
    inflow_items: list[CrowdedTradeItem]
    concentration_items: list[DashboardConcentrationItem]


class ManagerCardTopHolding(BaseModel):
    stock_key: str
    ticker: str | None = None
    issuer: str
    weight_pct: float


class ManagerCardItem(BaseModel):
    cik: str
    name: str
    last_synced_at: datetime | None = None
    report_period: date | None = None
    total_value_usd: float
    holdings_count: int
    top5_concentration_pct: float
    qoq_delta_value_usd: float
    qoq_delta_pct: float | None = None
    top_holdings: list[ManagerCardTopHolding]


class ManagerCardsResponse(BaseModel):
    report_period: date | None = None
    previous_period: date | None = None
    items: list[ManagerCardItem]
    total: int


class StockSummaryResponse(BaseModel):
    stock_key: str
    ticker: str | None = None
    issuer: str
    report_period: date | None = None
    previous_period: date | None = None
    holder_count: int
    total_value_usd: float
    avg_weight_pct: float
    new_entries_count: int
    closed_count: int


class StockHolderItem(BaseModel):
    manager_cik: str
    manager_name: str
    value_usd: float
    weight_pct: float
    is_new: bool
    is_closed: bool


class StockHoldersResponse(BaseModel):
    stock_key: str
    report_period: date | None = None
    items: list[StockHolderItem]
    total: int


class StockEventItem(BaseModel):
    event_type: str
    manager_cik: str
    manager_name: str
    value_usd: float
    weight_pct: float


class StockEventsResponse(BaseModel):
    stock_key: str
    report_period: date | None = None
    previous_period: date | None = None
    new_entries: list[StockEventItem]
    closed: list[StockEventItem]


class StockTrendPoint(BaseModel):
    report_period: date
    holder_count: int
    total_value_usd: float


class StockTrendResponse(BaseModel):
    stock_key: str
    ticker: str | None = None
    issuer: str
    points: list[StockTrendPoint]


class StockSearchItem(BaseModel):
    stock_key: str
    ticker: str | None = None
    issuer: str
    holder_count: int
    total_value_usd: float


class StockSearchResponse(BaseModel):
    report_period: date | None = None
    items: list[StockSearchItem]


class PortfolioCompareHoldingInput(BaseModel):
    stock_key: str | None = None
    cusip: str | None = None
    issuer: str | None = None
    weight_pct: float | None = None
    value_usd: float | None = None


class PortfolioCompareRequest(BaseModel):
    holdings: list[PortfolioCompareHoldingInput]
    report_period: date | None = None
    scope: Literal["all", "super"] = "all"
    target_ciks: list[str] | None = None
    limit: int = 20
    match_limit: int = 5


class PortfolioCompareResolvedHolding(BaseModel):
    stock_key: str
    issuer: str
    weight_pct: float


class PortfolioCompareMatchedHolding(BaseModel):
    stock_key: str
    issuer: str
    user_weight_pct: float
    manager_weight_pct: float
    overlap_weight_pct: float


class PortfolioCompareItem(BaseModel):
    cik: str
    name: str
    is_super_investor: bool
    similarity_pct: float
    overlap_weight_pct: float
    cosine_similarity_pct: float
    jaccard_similarity_pct: float
    matched_holdings_count: int
    manager_holdings_count: int
    matched_holdings: list[PortfolioCompareMatchedHolding]


class PortfolioCompareResponse(BaseModel):
    report_period: date | None = None
    scope: Literal["all", "super"] = "all"
    total_candidates: int
    input_holdings_count: int
    resolved_holdings_count: int
    unresolved_inputs: list[str]
    normalized_holdings: list[PortfolioCompareResolvedHolding]
    items: list[PortfolioCompareItem]

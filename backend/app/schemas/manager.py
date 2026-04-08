from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class ManagerListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cik: str
    name: str
    last_synced_at: datetime | None = None
    last_13f_period: date | None = None


class ManagerListResponse(BaseModel):
    items: list[ManagerListItem]
    total: int


class ManagerSummaryResponse(BaseModel):
    cik: str
    name: str
    last_synced_at: datetime | None = None
    last_13f_period: date | None = None
    holdings_count: int
    total_value_usd: float
    top1_weight_pct: float
    top5_weight_pct: float = 0
    qoq_delta_value_usd: float = 0
    qoq_delta_pct: float | None = None
    recent_form4_count: int
    recent_13dg_count: int


class HoldingItem(BaseModel):
    issuer: str
    title_of_class: str | None = None
    cusip: str | None = None
    ticker: str | None = None
    shares: int | None = None
    value_usd: float
    value_raw: int
    pct_of_portfolio: float


class HoldingWeightItem(BaseModel):
    issuer: str
    value_usd: float
    pct: float


class PortfolioHistoryPoint(BaseModel):
    report_period: date
    total_value_usd: float


class PortfolioResponse(BaseModel):
    manager_cik: str
    report_period: date | None = None
    total_value_usd: float
    holdings_count: int
    holdings: list[HoldingItem]
    top_weights: list[HoldingWeightItem]
    history: list[PortfolioHistoryPoint]


class HoldingChangeItem(BaseModel):
    key: str
    issuer: str
    cusip: str | None = None
    change_type: str
    previous_value_usd: float
    current_value_usd: float
    delta_value_usd: float
    delta_pct: float | None = None


class ChangesResponse(BaseModel):
    manager_cik: str
    current_period: date | None = None
    previous_period: date | None = None
    items: list[HoldingChangeItem]


class SignalItem(BaseModel):
    signal_type: str
    form_type: str
    event_date: date | None = None
    issuer: str | None = None
    actor: str | None = None
    description: str | None = None
    edgar_url: str


class SignalsResponse(BaseModel):
    manager_cik: str
    items: list[SignalItem]


class FilingItem(BaseModel):
    form_type: str
    filing_date: date
    report_period: date | None = None
    accession_number: str
    edgar_url: str


class FilingsResponse(BaseModel):
    manager_cik: str
    items: list[FilingItem]


class SyncJobResponse(BaseModel):
    job_id: str
    status: str


class SuperInvestorListResponse(BaseModel):
    configured_ciks: list[str]
    items: list[ManagerListItem]


class BulkSyncResponse(BaseModel):
    status: str
    requested_ciks: list[str]
    enqueued: int
    job_ids: list[str]


class JobStatusResponse(BaseModel):
    job_id: str
    status: str
    result: dict | None = None
    error: str | None = None

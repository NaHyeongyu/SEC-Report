from datetime import date, datetime
from typing import Any

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy import JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, utcnow


class Filing(Base):
    __tablename__ = "filings"
    __table_args__ = (
        UniqueConstraint("manager_cik", "accession_number", name="uq_filing_manager_accession"),
        UniqueConstraint("source", "accession_number", name="uq_filing_source_accession"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    manager_cik: Mapped[str | None] = mapped_column(ForeignKey("managers.cik", ondelete="CASCADE"), nullable=True, index=True)
    jurisdiction: Mapped[str | None] = mapped_column(String(8), nullable=True, index=True)
    source: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    form_type: Mapped[str] = mapped_column(String(32), index=True)
    filing_date: Mapped[date] = mapped_column(Date, index=True)
    report_period: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    accession_number: Mapped[str] = mapped_column(String(32), nullable=False)
    accession_number_nodash: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    title: Mapped[str | None] = mapped_column(String(512), nullable=True)
    primary_document: Mapped[str | None] = mapped_column(String(255), nullable=True)
    edgar_url: Mapped[str] = mapped_column(String(512), nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    issuer_entity_id: Mapped[str | None] = mapped_column(ForeignKey("entities.id", ondelete="SET NULL"), nullable=True, index=True)
    reporting_entity_id: Mapped[str | None] = mapped_column(
        ForeignKey("entities.id", ondelete="SET NULL"), nullable=True, index=True
    )
    raw_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    manager = relationship("Manager", back_populates="filings")
    issuer_entity = relationship("Entity", foreign_keys=[issuer_entity_id], back_populates="issuer_filings")
    reporting_entity = relationship("Entity", foreign_keys=[reporting_entity_id], back_populates="reporting_filings")
    holdings = relationship("Holding13F", back_populates="filing", cascade="all, delete-orphan")
    form4_transactions = relationship("Form4Transaction", back_populates="filing", cascade="all, delete-orphan")
    signals_13dg = relationship("Signal13DG", back_populates="filing", cascade="all, delete-orphan")
    positions = relationship("Position", back_populates="source_filing", cascade="all, delete-orphan")

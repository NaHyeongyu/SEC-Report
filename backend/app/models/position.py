from __future__ import annotations

from datetime import date
from decimal import Decimal

from sqlalchemy import Date, ForeignKey, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class Position(Base, TimestampMixin):
    __tablename__ = "positions"
    __table_args__ = (
        UniqueConstraint(
            "jurisdiction",
            "issuer_entity_id",
            "reporting_entity_id",
            "as_of_date",
            "source_filing_id",
            name="uq_positions_disclosed_unique",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    jurisdiction: Mapped[str] = mapped_column(String(8), nullable=False, index=True)
    issuer_entity_id: Mapped[str] = mapped_column(ForeignKey("entities.id", ondelete="CASCADE"), index=True)
    reporting_entity_id: Mapped[str] = mapped_column(ForeignKey("entities.id", ondelete="CASCADE"), index=True)
    as_of_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    shares: Mapped[Decimal | None] = mapped_column(Numeric(24, 4), nullable=True)
    pct: Mapped[Decimal | None] = mapped_column(Numeric(10, 4), nullable=True)
    shares_change: Mapped[Decimal | None] = mapped_column(Numeric(24, 4), nullable=True)
    pct_change: Mapped[Decimal | None] = mapped_column(Numeric(10, 4), nullable=True)
    source_filing_id: Mapped[int] = mapped_column(ForeignKey("filings.id", ondelete="CASCADE"), nullable=False, index=True)

    issuer_entity = relationship("Entity", foreign_keys=[issuer_entity_id], back_populates="issuer_positions")
    reporting_entity = relationship("Entity", foreign_keys=[reporting_entity_id], back_populates="reporting_positions")
    source_filing = relationship("Filing", back_populates="positions")

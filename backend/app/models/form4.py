from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Date, DateTime, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, utcnow


class Form4Transaction(Base):
    __tablename__ = "form4_transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    manager_cik: Mapped[str] = mapped_column(ForeignKey("managers.cik", ondelete="CASCADE"), index=True)
    filing_id: Mapped[int] = mapped_column(ForeignKey("filings.id", ondelete="CASCADE"), index=True)

    transaction_date: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    issuer_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    issuer_ticker: Mapped[str | None] = mapped_column(String(32), nullable=True)
    insider_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    transaction_code: Mapped[str | None] = mapped_column(String(8), nullable=True)
    transaction_shares: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)
    transaction_price: Mapped[Decimal | None] = mapped_column(Numeric(20, 4), nullable=True)
    acquired_disposed_code: Mapped[str | None] = mapped_column(String(4), nullable=True)
    direct_or_indirect: Mapped[str | None] = mapped_column(String(8), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    manager = relationship("Manager", back_populates="form4_transactions")
    filing = relationship("Filing", back_populates="form4_transactions")

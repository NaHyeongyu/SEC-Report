from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import BigInteger, Date, DateTime, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, utcnow


class Holding13F(Base):
    __tablename__ = "holdings_13f"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    manager_cik: Mapped[str] = mapped_column(ForeignKey("managers.cik", ondelete="CASCADE"), index=True)
    filing_id: Mapped[int] = mapped_column(ForeignKey("filings.id", ondelete="CASCADE"), index=True)
    report_period: Mapped[date] = mapped_column(Date, index=True)

    issuer: Mapped[str] = mapped_column(String(255), index=True)
    title_of_class: Mapped[str | None] = mapped_column(String(128), nullable=True)
    cusip: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)

    value_raw: Mapped[int] = mapped_column(BigInteger, nullable=False)
    value_usd: Mapped[Decimal] = mapped_column(Numeric(20, 2), nullable=False)

    shares: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    share_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    put_call: Mapped[str | None] = mapped_column(String(8), nullable=True)
    investment_discretion: Mapped[str | None] = mapped_column(String(32), nullable=True)
    voting_sole: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    voting_shared: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    voting_none: Mapped[int | None] = mapped_column(BigInteger, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    manager = relationship("Manager", back_populates="holdings")
    filing = relationship("Filing", back_populates="holdings")

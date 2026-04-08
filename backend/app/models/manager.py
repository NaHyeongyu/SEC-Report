from datetime import date, datetime

from sqlalchemy import Date, DateTime, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class Manager(Base, TimestampMixin):
    __tablename__ = "managers"

    cik: Mapped[str] = mapped_column(String(10), primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(32), default="institution", nullable=False)
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    last_13f_period: Mapped[date | None] = mapped_column(Date, nullable=True)

    filings = relationship("Filing", back_populates="manager", cascade="all, delete-orphan")
    holdings = relationship("Holding13F", back_populates="manager", cascade="all, delete-orphan")
    form4_transactions = relationship("Form4Transaction", back_populates="manager", cascade="all, delete-orphan")
    signals_13dg = relationship("Signal13DG", back_populates="manager", cascade="all, delete-orphan")

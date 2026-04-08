from datetime import date, datetime
from typing import Any

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String
from sqlalchemy import JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, utcnow


class Signal13DG(Base):
    __tablename__ = "signals_13dg"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    manager_cik: Mapped[str] = mapped_column(ForeignKey("managers.cik", ondelete="CASCADE"), index=True)
    filing_id: Mapped[int] = mapped_column(ForeignKey("filings.id", ondelete="CASCADE"), index=True, unique=True)

    form_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    event_date: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    subject_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    details: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    manager = relationship("Manager", back_populates="signals_13dg")
    filing = relationship("Filing", back_populates="signals_13dg")

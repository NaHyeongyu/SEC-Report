from __future__ import annotations

from typing import Any
from uuid import uuid4

from sqlalchemy import JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class Entity(Base, TimestampMixin):
    __tablename__ = "entities"
    __table_args__ = (UniqueConstraint("jurisdiction", "entity_type", "name", name="uq_entities_scope_name"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    jurisdiction: Mapped[str] = mapped_column(String(8), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    identifiers: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)

    issuer_positions = relationship("Position", foreign_keys="Position.issuer_entity_id", back_populates="issuer_entity")
    reporting_positions = relationship(
        "Position", foreign_keys="Position.reporting_entity_id", back_populates="reporting_entity"
    )
    issuer_filings = relationship("Filing", foreign_keys="Filing.issuer_entity_id", back_populates="issuer_entity")
    reporting_filings = relationship("Filing", foreign_keys="Filing.reporting_entity_id", back_populates="reporting_entity")

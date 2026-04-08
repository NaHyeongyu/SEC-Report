from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Entity


class EntityService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def upsert_entity(
        self,
        *,
        jurisdiction: str,
        entity_type: str,
        name: str,
        identifiers: dict[str, Any] | None = None,
    ) -> Entity:
        clean_name = name.strip()
        entity = self.db.execute(
            select(Entity).where(
                Entity.jurisdiction == jurisdiction,
                Entity.entity_type == entity_type,
                Entity.name == clean_name,
            )
        ).scalar_one_or_none()

        if entity is None:
            entity = Entity(
                jurisdiction=jurisdiction,
                entity_type=entity_type,
                name=clean_name,
                identifiers=identifiers or None,
            )
            self.db.add(entity)
            return entity

        if identifiers:
            merged = dict(entity.identifiers or {})
            for key, value in identifiers.items():
                if value not in {None, ""}:
                    merged[key] = value
            entity.identifiers = merged or None
        return entity

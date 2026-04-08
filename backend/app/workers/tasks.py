from __future__ import annotations

from dataclasses import asdict

from celery.utils.log import get_task_logger
from sqlalchemy import select

from app.core.cache import bump_dataset_version
from app.core.config import settings
from app.core.db import SessionLocal
from app.models import Manager
from app.services.sync_service import SyncService
from app.workers.celery_app import celery_app

logger = get_task_logger(__name__)


@celery_app.task(name="app.workers.tasks.sync_manager_task", bind=True)
def sync_manager_task(self, cik: str) -> dict:
    logger.info("task sync_manager start cik=%s", cik)
    db = SessionLocal()
    try:
        service = SyncService(db)
        result = service.sync_manager(cik)
        payload = asdict(result)
        bump_dataset_version()
        logger.info("task sync_manager complete cik=%s", cik)
        return payload
    finally:
        db.close()


@celery_app.task(name="app.workers.tasks.incremental_sync_recent")
def incremental_sync_recent(limit: int = 20) -> dict:
    db = SessionLocal()
    try:
        configured_super_ciks = settings.super_investor_ciks
        managers = db.execute(select(Manager).order_by(Manager.last_synced_at.asc()).limit(limit)).scalars().all()
        manager_ciks = [manager.cik for manager in managers]
        target_ciks: list[str] = []
        seen: set[str] = set()

        for cik in configured_super_ciks:
            if cik not in seen:
                target_ciks.append(cik)
                seen.add(cik)

        for cik in manager_ciks:
            if cik not in seen:
                target_ciks.append(cik)
                seen.add(cik)

        target_ciks = target_ciks[: max(1, limit)]
        job_ids: list[str] = []
        for cik in target_ciks:
            job = sync_manager_task.delay(cik)
            job_ids.append(job.id)
        return {"enqueued": len(job_ids), "job_ids": job_ids, "requested_ciks": target_ciks}
    finally:
        db.close()

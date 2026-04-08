from celery import Celery
from celery.schedules import crontab

from app.core.config import settings

celery_app = Celery(
    "investment",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=["app.workers.tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
)

if settings.sync_auto_enabled:
    celery_app.conf.beat_schedule = {
        "incremental-sync-daily": {
            "task": "app.workers.tasks.incremental_sync_recent",
            "schedule": crontab(hour=2, minute=0),
        },
    }
else:
    celery_app.conf.beat_schedule = {}

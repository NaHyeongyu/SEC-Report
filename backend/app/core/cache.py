from __future__ import annotations

import hashlib
import json
import logging
from functools import lru_cache
from typing import Any

import redis

from app.core.config import settings

logger = logging.getLogger(__name__)

DATASET_VERSION_KEY = "cache:data_version"


@lru_cache(maxsize=1)
def _redis_client() -> redis.Redis:
    return redis.Redis.from_url(settings.redis_url, decode_responses=True)


def cache_key(
    namespace: str,
    prefix: str,
    payload: dict[str, Any],
    *,
    dataset_version: int | None = None,
) -> str:
    key_payload = dict(payload)
    if dataset_version is not None:
        key_payload["dataset_version"] = dataset_version
    encoded = json.dumps(key_payload, sort_keys=True, default=str)
    digest = hashlib.sha256(encoded.encode("utf-8")).hexdigest()
    return f"{namespace}:{prefix}:{digest}"


def cache_read_json(key: str) -> dict[str, Any] | None:
    try:
        payload = _redis_client().get(key)
        if not payload:
            return None
        decoded = json.loads(payload)
        if isinstance(decoded, dict):
            return decoded
        return None
    except Exception as exc:  # pragma: no cover - cache failures are non-fatal
        logger.debug("cache read failed key=%s error=%s", key, exc)
        return None


def cache_write_json(key: str, payload: dict[str, Any], ttl_seconds: int) -> None:
    try:
        _redis_client().set(key, json.dumps(payload, default=str), ex=max(1, ttl_seconds))
    except Exception as exc:  # pragma: no cover - cache failures are non-fatal
        logger.debug("cache write failed key=%s error=%s", key, exc)


def get_dataset_version() -> int:
    try:
        raw = _redis_client().get(DATASET_VERSION_KEY)
        return int(raw) if raw is not None else 0
    except Exception as exc:  # pragma: no cover - cache failures are non-fatal
        logger.debug("dataset version read failed: %s", exc)
        return 0


def bump_dataset_version() -> int:
    try:
        return int(_redis_client().incr(DATASET_VERSION_KEY))
    except Exception as exc:  # pragma: no cover - cache failures are non-fatal
        logger.debug("dataset version increment failed: %s", exc)
        return 0

from __future__ import annotations

import base64
import hashlib
import json
import logging
from datetime import date
from typing import Any
from urllib.parse import urlencode

import httpx
import redis
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from app.core.config import settings
from app.core.rate_limit import RateLimiter

logger = logging.getLogger(__name__)


class EdinetClient:
    base_url = "https://api.edinet-fsa.go.jp/api/v2"

    def __init__(self) -> None:
        if not settings.edinet_api_key:
            raise RuntimeError("EDINET_API_KEY is not configured")

        self._http = httpx.Client(timeout=settings.edinet_timeout_seconds, follow_redirects=True)
        self._redis = redis.Redis.from_url(settings.redis_url, decode_responses=True)
        self._limiter = RateLimiter(settings.edinet_rate_limit_per_sec)
        self._headers = {
            "User-Agent": settings.sec_user_agent,
            "Subscription-Key": settings.edinet_api_key,
            "Accept-Encoding": "gzip, deflate",
        }

    def close(self) -> None:
        self._http.close()

    def _cache_key(self, url: str, params: dict[str, Any]) -> str:
        qs = urlencode(sorted((k, str(v)) for k, v in params.items()))
        raw = f"{url}?{qs}"
        return f"edinet:http:{hashlib.sha256(raw.encode('utf-8')).hexdigest()}"

    def _load_cache(self, key: str) -> dict[str, str] | None:
        try:
            payload = self._redis.get(key)
            if not payload:
                return None
            return json.loads(payload)
        except Exception as exc:  # pragma: no cover
            logger.debug("edinet cache read failed: %s", exc)
            return None

    def _save_cache(self, key: str, body: str, etag: str | None, last_modified: str | None) -> None:
        try:
            payload = json.dumps({"etag": etag, "last_modified": last_modified, "body": body})
            self._redis.set(key, payload, ex=settings.edinet_cache_ttl_seconds)
        except Exception as exc:  # pragma: no cover
            logger.debug("edinet cache write failed: %s", exc)

    @retry(
        stop=stop_after_attempt(4),
        wait=wait_exponential(multiplier=1, min=1, max=15),
        retry=retry_if_exception_type((httpx.RequestError, httpx.HTTPStatusError)),
        reraise=True,
    )
    def _get(self, url: str, params: dict[str, Any], headers: dict[str, str]) -> httpx.Response:
        self._limiter.wait()
        response = self._http.get(url, params=params, headers=headers)
        if response.status_code in {429, 500, 502, 503, 504}:
            raise httpx.HTTPStatusError(
                f"retryable response from EDINET: {response.status_code}",
                request=response.request,
                response=response,
            )
        if response.status_code != 304:
            response.raise_for_status()
        return response

    def get_json(self, endpoint: str, params: dict[str, Any]) -> dict[str, Any]:
        url = f"{self.base_url}/{endpoint}"
        key = self._cache_key(url, params)
        cached = self._load_cache(key)

        headers = dict(self._headers)
        if cached and cached.get("etag"):
            headers["If-None-Match"] = cached["etag"]
        if cached and cached.get("last_modified"):
            headers["If-Modified-Since"] = cached["last_modified"]

        response = self._get(url, params, headers)
        if response.status_code == 304 and cached:
            return json.loads(cached["body"])

        data = response.json()
        self._save_cache(key, json.dumps(data), response.headers.get("ETag"), response.headers.get("Last-Modified"))
        return data

    def get_bytes(self, endpoint: str, params: dict[str, Any]) -> bytes:
        url = f"{self.base_url}/{endpoint}"
        key = self._cache_key(url, params)
        cached = self._load_cache(key)

        headers = dict(self._headers)
        if cached and cached.get("etag"):
            headers["If-None-Match"] = cached["etag"]
        if cached and cached.get("last_modified"):
            headers["If-Modified-Since"] = cached["last_modified"]

        response = self._get(url, params, headers)
        if response.status_code == 304 and cached:
            return base64.b64decode(cached["body"])

        body_bytes = response.content
        body_b64 = base64.b64encode(body_bytes).decode("ascii")
        self._save_cache(key, body_b64, response.headers.get("ETag"), response.headers.get("Last-Modified"))
        return body_bytes

    def get_documents(self, target_date: date) -> dict[str, Any]:
        return self.get_json("documents.json", {"date": target_date.isoformat(), "type": 2})

    def get_document_zip(self, doc_id: str, file_type: int = 1) -> bytes:
        return self.get_bytes(f"documents/{doc_id}", {"type": file_type})

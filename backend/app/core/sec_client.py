from __future__ import annotations

import hashlib
import json
import logging
from typing import Any

import httpx
import redis
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from app.core.config import settings
from app.core.rate_limit import RateLimiter

logger = logging.getLogger(__name__)


class SecClient:
    def __init__(self) -> None:
        self._http = httpx.Client(timeout=settings.sec_timeout_seconds, follow_redirects=True)
        self._redis = redis.Redis.from_url(settings.redis_url, decode_responses=True)
        self._limiter = RateLimiter(settings.sec_rate_limit_per_sec)
        self._headers = {
            "User-Agent": settings.sec_user_agent,
            "Accept-Encoding": "gzip, deflate",
        }

    def close(self) -> None:
        self._http.close()

    def _cache_key(self, url: str) -> str:
        return f"sec:http:{hashlib.sha256(url.encode('utf-8')).hexdigest()}"

    def _load_cache(self, key: str) -> dict[str, str] | None:
        try:
            payload = self._redis.get(key)
            if not payload:
                return None
            return json.loads(payload)
        except Exception as exc:  # pragma: no cover - cache failures are non-fatal
            logger.debug("cache read failed: %s", exc)
            return None

    def _save_cache(self, key: str, body: str, etag: str | None, last_modified: str | None) -> None:
        try:
            payload = json.dumps(
                {
                    "etag": etag,
                    "last_modified": last_modified,
                    "body": body,
                }
            )
            self._redis.set(key, payload, ex=settings.sec_cache_ttl_seconds)
        except Exception as exc:  # pragma: no cover - cache failures are non-fatal
            logger.debug("cache write failed: %s", exc)

    @retry(
        stop=stop_after_attempt(4),
        wait=wait_exponential(multiplier=1, min=1, max=15),
        retry=retry_if_exception_type((httpx.RequestError, httpx.HTTPStatusError)),
        reraise=True,
    )
    def _get(self, url: str, headers: dict[str, str]) -> httpx.Response:
        self._limiter.wait()
        response = self._http.get(url, headers=headers)
        if response.status_code in {429, 500, 502, 503, 504}:
            raise httpx.HTTPStatusError(
                f"retryable response from SEC: {response.status_code}",
                request=response.request,
                response=response,
            )
        if response.status_code != 304:
            response.raise_for_status()
        return response

    def get_json(self, url: str) -> dict[str, Any]:
        key = self._cache_key(url)
        cached = self._load_cache(key)

        headers = dict(self._headers)
        if cached and cached.get("etag"):
            headers["If-None-Match"] = cached["etag"]
        if cached and cached.get("last_modified"):
            headers["If-Modified-Since"] = cached["last_modified"]

        response = self._get(url, headers)

        if response.status_code == 304 and cached:
            return json.loads(cached["body"])

        data = response.json()
        self._save_cache(key, json.dumps(data), response.headers.get("ETag"), response.headers.get("Last-Modified"))
        return data

    def get_text(self, url: str) -> str:
        key = self._cache_key(url)
        cached = self._load_cache(key)

        headers = dict(self._headers)
        if cached and cached.get("etag"):
            headers["If-None-Match"] = cached["etag"]
        if cached and cached.get("last_modified"):
            headers["If-Modified-Since"] = cached["last_modified"]

        response = self._get(url, headers)

        if response.status_code == 304 and cached:
            return cached["body"]

        body = response.text
        self._save_cache(key, body, response.headers.get("ETag"), response.headers.get("Last-Modified"))
        return body

    def get_submissions(self, cik: str) -> dict[str, Any]:
        return self.get_json(f"https://data.sec.gov/submissions/CIK{cik}.json")

    def get_filing_index(self, cik: str, accession_nodash: str) -> dict[str, Any]:
        cik_int = str(int(cik))
        return self.get_json(f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{accession_nodash}/index.json")

    def get_filing_document(self, cik: str, accession_nodash: str, filename: str) -> str:
        cik_int = str(int(cik))
        return self.get_text(f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{accession_nodash}/{filename}")

    @staticmethod
    def build_filing_url(cik: str, accession_nodash: str, primary_document: str | None) -> str:
        cik_int = str(int(cik))
        if primary_document:
            return f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{accession_nodash}/{primary_document}"
        return f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{accession_nodash}/"

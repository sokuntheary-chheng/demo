"""Overpass API client — DATA_STRATEGY.md §1.1 contract items 1–2.

Design (verified against live endpoints on 2026-11-18):
- Multiple interpreter endpoints, tried with rotation (failover).
- Bounded retries with exponential backoff: overpass-api.de explicitly returns
  HTTP 502 with "at capacity ... retry using exponential backoff" guidance.
- Polite User-Agent identifying the project (Overpass usage policy).
- Both invocation methods: GET ?data= (observed working when POST was rejected
  during capacity pressure) and POST application/x-www-form-urlencoded.
- Disk cache keyed by the query text (query includes the area/bbox), so repeat
  runs reuse results instead of consuming shared Overpass capacity (§1.1.2).
"""

from __future__ import annotations

import hashlib
import json
import logging
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

# HTTP statuses Overpass uses for transient overload / rate limiting.
_RETRYABLE_STATUSES = {429, 502, 503, 504, 408, 400}


class OverpassError(Exception):
    """Base error for Overpass retrieval failures."""


class OverpassUnavailable(OverpassError):
    """Every endpoint failed within the bounded retry budget."""


@dataclass
class OverpassResult:
    payload: dict[str, Any]
    endpoint: str
    method: str
    attempts: int
    elapsed_s: float
    retrieved_at: datetime
    # OSM database state timestamp reported by the server (dataset version label).
    osm_timestamp: str | None = None
    generator: str | None = None


@dataclass
class CacheEntry:
    payload: dict[str, Any]
    meta: dict[str, Any] = field(default_factory=dict)

    @property
    def retrieved_at(self) -> datetime:
        return datetime.fromisoformat(self.meta["retrieved_at"])

    @property
    def osm_timestamp(self) -> str | None:
        return self.meta.get("osm_timestamp")


class OverpassDiskCache:
    """Query-keyed JSON cache under <data_dir>/overpass/.

    Key = sha256 of the normalized query text; the query itself embeds the
    area/bbox, so the key is effectively query + area.
    """

    def __init__(self, root: Path | None = None):
        self.root = Path(root) if root is not None else settings.data_path / "overpass"
        self.root.mkdir(parents=True, exist_ok=True)

    @staticmethod
    def key(ql: str) -> str:
        normalized = " ".join(ql.split())
        return hashlib.sha256(normalized.encode("utf-8")).hexdigest()

    def _paths(self, key: str) -> tuple[Path, Path]:
        return self.root / f"{key}.json", self.root / f"{key}.meta.json"

    def get(self, ql: str) -> CacheEntry | None:
        payload_path, meta_path = self._paths(self.key(ql))
        if not payload_path.exists() or not meta_path.exists():
            return None
        try:
            payload = json.loads(payload_path.read_text(encoding="utf-8"))
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            logger.warning("Overpass cache unreadable (%s): %s", payload_path.name, exc)
            return None
        return CacheEntry(payload=payload, meta=meta)

    def put(
        self,
        ql: str,
        payload: dict[str, Any],
        *,
        endpoint: str,
        method: str,
        elapsed_s: float,
        osm_timestamp: str | None,
        generator: str | None,
        retrieved_at: datetime | None = None,
    ) -> CacheEntry:
        retrieved = retrieved_at or datetime.now(timezone.utc)
        meta = {
            "query": ql,
            "endpoint": endpoint,
            "method": method,
            "elapsed_s": round(elapsed_s, 3),
            "retrieved_at": retrieved.isoformat(),
            "osm_timestamp": osm_timestamp,
            "generator": generator,
        }
        payload_path, meta_path = self._paths(self.key(ql))
        payload_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        return CacheEntry(payload=payload, meta=meta)

    def age_s(self, ql: str) -> float | None:
        entry = self.get(ql)
        if entry is None:
            return None
        return (datetime.now(timezone.utc) - entry.retrieved_at).total_seconds()


class OverpassClient:
    """Bounded-retry, multi-endpoint Overpass query client."""

    def __init__(
        self,
        *,
        endpoints: list[str] | None = None,
        timeout_s: float | None = None,
        max_attempts: int | None = None,
        user_agent: str | None = None,
        backoff_base_s: float = 1.5,
        cache: OverpassDiskCache | None = None,
    ):
        self.endpoints = endpoints or settings.overpass_endpoint_list
        if not self.endpoints:
            raise OverpassError("No Overpass endpoints configured")
        self.timeout_s = timeout_s if timeout_s is not None else settings.overpass_timeout_s
        self.max_attempts = max_attempts if max_attempts is not None else settings.overpass_max_attempts
        self.user_agent = user_agent or settings.overpass_user_agent
        self.backoff_base_s = backoff_base_s
        self.cache = cache if cache is not None else OverpassDiskCache()

    def query(self, ql: str, *, use_cache: bool = False) -> OverpassResult:
        """Run ``ql`` with failover + bounded exponential backoff.

        ``use_cache=True`` returns a fresh disk-cache entry without any network
        call when one exists (used by repeat discovery runs, §1.1.2).
        """
        if use_cache:
            cached = self.cache.get(ql)
            if cached is not None:
                return OverpassResult(
                    payload=cached.payload,
                    endpoint=cached.meta.get("endpoint", "disk-cache"),
                    method=cached.meta.get("method", "cache"),
                    attempts=0,
                    elapsed_s=0.0,
                    retrieved_at=cached.retrieved_at,
                    osm_timestamp=cached.osm_timestamp,
                    generator=cached.meta.get("generator"),
                )

        started = time.monotonic()
        errors: list[str] = []
        last: OverpassResult | None = None

        for attempt in range(1, self.max_attempts + 1):
            endpoint = self.endpoints[(attempt - 1) % len(self.endpoints)]
            # Alternate GET/POST: GET proved more reliable during capacity pressure.
            method = "GET" if attempt % 2 == 1 else "POST"
            try:
                payload = self._invoke(endpoint, method, ql)
            except httpx.HTTPStatusError as exc:
                status = exc.response.status_code
                errors.append(f"{endpoint} [{method}] HTTP {status}")
                if status not in _RETRYABLE_STATUSES:
                    continue  # non-retryable status: rotate to next endpoint/attempt
            except (httpx.TimeoutException, httpx.TransportError) as exc:
                errors.append(f"{endpoint} [{method}] {type(exc).__name__}")
            else:
                result = OverpassResult(
                    payload=payload,
                    endpoint=endpoint,
                    method=method,
                    attempts=attempt,
                    elapsed_s=time.monotonic() - started,
                    retrieved_at=datetime.now(timezone.utc),
                    osm_timestamp=self._osm_timestamp(payload),
                    generator=(payload.get("osm3s") or {}).get("generator"),
                )
                self.cache.put(
                    ql,
                    payload,
                    endpoint=endpoint,
                    method=method,
                    elapsed_s=result.elapsed_s,
                    osm_timestamp=result.osm_timestamp,
                    generator=result.generator,
                    retrieved_at=result.retrieved_at,
                )
                return result

            # Exponential backoff between attempts (as overpass-api.de instructs).
            if attempt < self.max_attempts:
                delay = self.backoff_base_s * (2 ** (attempt - 1))
                logger.info("Overpass attempt %d failed; backing off %.1fs", attempt, delay)
                time.sleep(delay)

        raise OverpassUnavailable(
            f"All Overpass endpoints failed within {self.max_attempts} attempts: " + "; ".join(errors)
        )

    def _invoke(self, endpoint: str, method: str, ql: str) -> dict[str, Any]:
        headers = {"User-Agent": self.user_agent, "Accept": "application/json"}
        with httpx.Client(timeout=self.timeout_s, follow_redirects=True) as client:
            if method == "GET":
                resp = client.get(endpoint, params={"data": ql}, headers=headers)
            else:
                resp = client.post(endpoint, data={"data": ql}, headers=headers)
            try:
                resp.raise_for_status()
            except httpx.HTTPStatusError as exc:
                # Preserve the server's diagnostic body (Overpass explains 400/502).
                detail = " ".join(resp.text.split())[:200]
                raise httpx.HTTPStatusError(
                    f"HTTP {resp.status_code}: {detail}", request=exc.request, response=resp
                ) from None
            payload = resp.json()

        if not isinstance(payload, dict) or "elements" not in payload:
            raise OverpassError(f"Unexpected Overpass response shape from {endpoint}")
        if payload.get("remark"):
            # Server-side partial results (timeout marker) are not usable as complete data.
            raise OverpassError(f"Overpass remark (incomplete result): {payload['remark']}")
        return payload

    @staticmethod
    def _osm_timestamp(payload: dict[str, Any]) -> str | None:
        osm3s = payload.get("osm3s") or {}
        return osm3s.get("timestamp_osm_base")

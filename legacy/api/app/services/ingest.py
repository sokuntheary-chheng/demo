"""Database ingestion for Phase 3 — dataset registry, POI/road import,
boundary application, and import-job tracking.

Idempotency: every insert uses ON CONFLICT DO NOTHING against the source
identity unique constraints (uq_poi_source_identity, uq_road_source_identity),
so re-running an import never duplicates records. Dataset versions are keyed by
(source, dataset_name, version_label) — the registry unique constraint.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Iterable, Sequence
from uuid import UUID

from geoalchemy2.elements import WKTElement
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models import (
    DataSource,
    DatasetVersion,
    GeographicArea,
    ImportJob,
    PointOfInterest,
    RoadSegment,
)
from app.services.boundaries import BoundaryRecord
from app.services.osm_normalize import PoiRecord, RoadRecord


@dataclass
class ImportCounts:
    processed: int = 0
    inserted: int = 0
    updated: int = 0
    failed: int = 0
    errors: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        return {
            "processed": self.processed,
            "inserted": self.inserted,
            "updated": self.updated,
            "failed": self.failed,
            "errors": self.errors[:20],
        }


def ensure_data_source(
    session: Session,
    name: str,
    *,
    defaults: dict[str, Any] | None = None,
) -> DataSource:
    existing = session.scalar(select(DataSource).where(DataSource.name == name))
    if existing is not None:
        return existing
    source = DataSource(name=name, **(defaults or {}))
    session.add(source)
    session.flush()
    return source


def ensure_dataset_version(
    session: Session,
    *,
    source_name: str,
    source_defaults: dict[str, Any] | None,
    dataset_name: str,
    version_label: str | None,
    defaults: dict[str, Any] | None = None,
) -> tuple[DatasetVersion, bool]:
    """Find or create a dataset version row. Returns (row, created)."""
    source = ensure_data_source(session, source_name, defaults=source_defaults)
    existing = session.scalar(
        select(DatasetVersion).where(
            DatasetVersion.data_source_id == source.id,
            DatasetVersion.dataset_name == dataset_name,
            DatasetVersion.version_label == version_label,
        )
    )
    if existing is not None:
        return existing, False
    row = DatasetVersion(
        data_source_id=source.id,
        dataset_name=dataset_name,
        version_label=version_label,
        **(defaults or {}),
    )
    session.add(row)
    session.flush()
    return row, True


def get_dataset_version(
    session: Session, *, source_name: str, dataset_name: str, version_label: str | None
) -> DatasetVersion | None:
    return session.scalar(
        select(DatasetVersion)
        .join(DataSource, DataSource.id == DatasetVersion.data_source_id)
        .where(
            DataSource.name == source_name,
            DatasetVersion.dataset_name == dataset_name,
            DatasetVersion.version_label == version_label,
        )
    )


# ---------------------------------------------------------------------------
# POIs and roads
# ---------------------------------------------------------------------------


def import_pois(session: Session, dataset_version_id: UUID, records: Sequence[PoiRecord]) -> ImportCounts:
    counts = ImportCounts(processed=len(records))
    if not records:
        return counts
    now = datetime.now(timezone.utc)
    rows = []
    for rec in records:
        try:
            wkt = f"POINT({rec.lon} {rec.lat})"
            rows.append(
                {
                    "dataset_version_id": dataset_version_id,
                    "source_element_type": rec.source_element_type,
                    "source_element_id": rec.source_element_id,
                    "name": rec.name,
                    "category": rec.category,
                    "subcategory": rec.subcategory,
                    "source_tags": rec.tags,
                    "location": WKTElement(wkt, srid=4326),
                    "geometry": WKTElement(wkt, srid=4326),
                    "address": rec.address,
                    "source_updated_at": rec.source_updated_at,
                    "imported_at": now,
                    "is_active": True,
                }
            )
        except Exception as exc:  # noqa: BLE001 — record and continue per brief
            counts.failed += 1
            counts.errors.append(f"{rec.source_element_type}/{rec.source_element_id}: {exc}")

    if rows:
        stmt = (
            pg_insert(PointOfInterest)
            .values(rows)
            .on_conflict_do_nothing(
                index_elements=["dataset_version_id", "source_element_type", "source_element_id"]
            )
        )
        result = session.execute(stmt)
        counts.inserted = int(result.rowcount or 0)
    return counts


def import_roads(session: Session, dataset_version_id: UUID, records: Sequence[RoadRecord]) -> ImportCounts:
    counts = ImportCounts(processed=len(records))
    if not records:
        return counts
    now = datetime.now(timezone.utc)
    rows = []
    for rec in records:
        try:
            coords = ", ".join(f"{lon} {lat}" for lon, lat in rec.coordinates)
            rows.append(
                {
                    "dataset_version_id": dataset_version_id,
                    "source_element_type": rec.source_element_type,
                    "source_element_id": rec.source_element_id,
                    "name": rec.name,
                    "road_type": rec.road_type,
                    "geometry": WKTElement(f"LINESTRING({coords})", srid=4326),
                    "source_tags": rec.tags,
                    "imported_at": now,
                }
            )
        except Exception as exc:  # noqa: BLE001
            counts.failed += 1
            counts.errors.append(f"{rec.source_element_type}/{rec.source_element_id}: {exc}")

    if rows:
        stmt = (
            pg_insert(RoadSegment)
            .values(rows)
            .on_conflict_do_nothing(
                index_elements=["dataset_version_id", "source_element_type", "source_element_id"]
            )
        )
        result = session.execute(stmt)
        counts.inserted = int(result.rowcount or 0)
    return counts


# ---------------------------------------------------------------------------
# Boundaries — only NULL boundaries are ever replaced (Phase 3 brief item 4)
# ---------------------------------------------------------------------------


def apply_boundaries(
    session: Session,
    matches: Sequence[tuple[str, BoundaryRecord]],
    dataset_version_id: UUID,
) -> ImportCounts:
    """Update geographic_areas.boundary where it is NULL and a validated
    boundary matched by name. Never overwrites existing geometry."""
    counts = ImportCounts(processed=len(matches))
    for area_name, record in matches:
        area = session.scalar(select(GeographicArea).where(GeographicArea.name == area_name))
        if area is None:
            counts.failed += 1
            counts.errors.append(f"area not found: {area_name}")
            continue
        if area.boundary is not None:
            counts.errors.append(f"boundary already present, left untouched: {area_name}")
            continue
        stmt = (
            update(GeographicArea)
            .where(GeographicArea.id == area.id, GeographicArea.boundary.is_(None))
            .values(
                boundary=WKTElement(record.geometry.wkt, srid=4326),
                source_dataset_version_id=dataset_version_id,
            )
        )
        result = session.execute(stmt)
        if int(result.rowcount or 0) == 1:
            counts.inserted += 1
        else:
            counts.errors.append(f"boundary not applied (changed concurrently): {area_name}")
    session.flush()
    return counts


# ---------------------------------------------------------------------------
# Import jobs (§12.3) — traceability for every ingestion run
# ---------------------------------------------------------------------------


def record_import_job(
    session: Session,
    *,
    dataset_version_id: UUID,
    job_type: str,
    counts: ImportCounts,
    metadata: dict[str, Any] | None = None,
    status: str = "completed",
    started_at: datetime | None = None,
    error_summary: str | None = None,
) -> ImportJob:
    now = datetime.now(timezone.utc)
    job = ImportJob(
        dataset_version_id=dataset_version_id,
        job_type=job_type,
        status=status,
        started_at=started_at or now,
        completed_at=now if status in ("completed", "failed", "cancelled") else None,
        records_processed=counts.processed,
        records_inserted=counts.inserted,
        records_updated=counts.updated,
        records_failed=counts.failed,
        error_summary=error_summary,
        metadata_=metadata or {},
    )
    session.add(job)
    session.flush()
    return job


# ---------------------------------------------------------------------------
# Counts used by resolution and tests
# ---------------------------------------------------------------------------


def count_pois(session: Session, dataset_version_id: UUID) -> int:
    from sqlalchemy import func

    return int(
        session.scalar(
            select(func.count())
            .select_from(PointOfInterest)
            .where(PointOfInterest.dataset_version_id == dataset_version_id)
        )
        or 0
    )


def count_roads(session: Session, dataset_version_id: UUID) -> int:
    from sqlalchemy import func

    return int(
        session.scalar(
            select(func.count())
            .select_from(RoadSegment)
            .where(RoadSegment.dataset_version_id == dataset_version_id)
        )
        or 0
    )


def iter_poi_dicts(records: Iterable[PoiRecord]) -> list[dict[str, Any]]:
    """Debug/report helper."""
    return [
        {
            "type": r.source_element_type,
            "id": r.source_element_id,
            "name": r.name,
            "category": r.category,
            "subcategory": r.subcategory,
            "lat": r.lat,
            "lon": r.lon,
        }
        for r in records
    ]

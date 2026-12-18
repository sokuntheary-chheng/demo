"""Ingestion models — DATABASE_DESIGN.md §11.3 (road_segments) and §12.3 (import_jobs).

Deferred from Phase 2; created in Phase 3 alongside the OSM import pipeline.
"""

from datetime import datetime
from uuid import UUID

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from geoalchemy2 import Geometry

from app.db.base import Base

IMPORT_JOB_STATUSES = ("pending", "running", "completed", "failed", "cancelled")


class RoadSegment(Base):
    __tablename__ = "road_segments"
    __table_args__ = (
        # OSM source identity unique within its dataset version — same idempotency
        # pattern as points_of_interest (§11.2); required for repeat-safe imports.
        UniqueConstraint(
            "dataset_version_id", "source_element_type", "source_element_id", name="uq_road_source_identity"
        ),
        CheckConstraint("source_element_type IN ('way', 'relation', 'node')", name="ck_road_element_type"),
        CheckConstraint("ST_SRID(geometry) = 4326", name="ck_road_geometry_srid"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    dataset_version_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("dataset_versions.id"), nullable=False, index=True
    )
    source_element_type: Mapped[str] = mapped_column(String(20), nullable=False)
    source_element_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    road_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # LineString, SRID 4326. Spatial index (idx_road_segments_geometry) is created
    # automatically by geoalchemy2 on table creation (same as Phase 2 tables).
    geometry: Mapped[str] = mapped_column(Geometry("LINESTRING", srid=4326), nullable=False)
    source_tags: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    imported_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )

    dataset_version = relationship("DatasetVersion", uselist=False)


class ImportJob(Base):
    __tablename__ = "import_jobs"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'running', 'completed', 'failed', 'cancelled')", name="ck_import_job_status"
        ),
        CheckConstraint("records_failed >= 0", name="ck_import_job_failed_nonneg"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    dataset_version_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("dataset_versions.id"), nullable=False, index=True
    )
    job_type: Mapped[str] = mapped_column(String(50), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, server_default="'pending'")
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    records_processed: Mapped[int] = mapped_column(BigInteger, nullable=False, server_default=text("0"))
    records_inserted: Mapped[int] = mapped_column(BigInteger, nullable=False, server_default=text("0"))
    records_updated: Mapped[int] = mapped_column(BigInteger, nullable=False, server_default=text("0"))
    records_failed: Mapped[int] = mapped_column(BigInteger, nullable=False, server_default=text("0"))
    error_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Attribute is metadata_ (mapped to column "metadata"): a "metadata" kwarg
    # collides with SQLAlchemy's Base.metadata class attribute (Phase 2 lesson).
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )

    dataset_version = relationship("DatasetVersion", uselist=False)

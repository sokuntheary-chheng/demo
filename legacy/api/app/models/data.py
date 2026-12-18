"""Provenance models — DATABASE_DESIGN.md §12 (data_sources, dataset_versions)
plus the approved D2 data-contract extension: dataset_versions.data_mode
(live | cached | bundled | synthetic) per SYSTEM_ARCHITECTURE.md §7 / DATA_STRATEGY.md §1.1.
"""

from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

DATA_MODES = ("live", "cached", "bundled", "synthetic")


class DataSource(Base):
    __tablename__ = "data_sources"
    __table_args__ = (UniqueConstraint("name", name="uq_data_sources_name"),)

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    website_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    attribution_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    license_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    license_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))

    # No Mapped[...] on relationships: bare Mapped[list] infers uselist=False.
    dataset_versions = relationship("DatasetVersion", back_populates="data_source")


class DatasetVersion(Base):
    __tablename__ = "dataset_versions"
    __table_args__ = (
        UniqueConstraint("data_source_id", "dataset_name", "version_label", name="uq_dataset_versions_identity"),
        CheckConstraint("data_mode IN ('live', 'cached', 'bundled', 'synthetic')", name="ck_dataset_data_mode"),
        CheckConstraint("reference_year IS NULL OR reference_year BETWEEN 1900 AND 2100", name="ck_dataset_ref_year"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    data_source_id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("data_sources.id"), nullable=False)
    dataset_name: Mapped[str] = mapped_column(String(200), nullable=False)
    version_label: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # Approved D2 contract: how records of this dataset version reach the application.
    data_mode: Mapped[str] = mapped_column(String(20), nullable=False, server_default="'bundled'")
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    license_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    license_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    geographic_coverage: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    reference_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    retrieved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
    file_format: Mapped[str | None] = mapped_column(String(30), nullable=True)
    storage_uri: Mapped[str | None] = mapped_column(Text, nullable=True)
    checksum_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    limitations: Mapped[str | None] = mapped_column(Text, nullable=True)
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))

    data_source = relationship("DataSource", back_populates="dataset_versions", uselist=False)

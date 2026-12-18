"""Geographic models — DATABASE_DESIGN.md §11 (geographic_areas, points_of_interest,
population_grid_cells). SRID 4326 throughout per §3.4; GIST spatial indexes per §22.
"""

from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import BigInteger, Boolean, CheckConstraint, DateTime, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from geoalchemy2 import Geometry, Geography

from app.db.base import Base


class GeographicArea(Base):
    __tablename__ = "geographic_areas"
    __table_args__ = (
        CheckConstraint("length(name) > 0", name="ck_areas_name_present"),
        CheckConstraint("area_type IN ('country', 'city', 'district', 'commune', 'quarter')", name="ck_areas_type"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    parent_area_id: Mapped[UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("geographic_areas.id"), nullable=True
    )
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    area_type: Mapped[str] = mapped_column(String(50), nullable=False)
    code: Mapped[str | None] = mapped_column(String(50), nullable=True)
    # Nullable: boundaries are loaded in Phase 3 from validated OSM boundary data.
    # API_SPECIFICATION §14.1 forbids hardcoding unverified administrative identifiers.
    boundary: Mapped[str | None] = mapped_column(Geometry("MULTIPOLYGON", srid=4326), nullable=True)
    source_dataset_version_id: Mapped[UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("dataset_versions.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()"), onupdate=text("now()")
    )

    # No Mapped[...] on relationships: bare Mapped[list] infers uselist=False.
    parent = relationship("GeographicArea", remote_side="GeographicArea.id", uselist=False)
    children = relationship("GeographicArea", back_populates="parent")
    projects = relationship("ResearchProject", back_populates="geographic_area")


class PointOfInterest(Base):
    __tablename__ = "points_of_interest"
    __table_args__ = (
        # OSM source identity unique within its dataset version (§11.2).
        UniqueConstraint(
            "dataset_version_id", "source_element_type", "source_element_id", name="uq_poi_source_identity"
        ),
        CheckConstraint("source_element_type IN ('node', 'way', 'relation', 'synthetic')", name="ck_poi_element_type"),
        CheckConstraint("location IS NULL OR ST_SRID(location) = 4326", name="ck_poi_location_srid"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    dataset_version_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("dataset_versions.id"), nullable=False, index=True
    )
    source_element_type: Mapped[str] = mapped_column(String(20), nullable=False)
    source_element_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    category: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    subcategory: Mapped[str | None] = mapped_column(String(100), nullable=True)
    source_tags: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    location: Mapped[str | None] = mapped_column(Geography("POINT", srid=4326), nullable=True)
    geometry: Mapped[str | None] = mapped_column(Geometry("GEOMETRY", srid=4326), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    imported_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("TRUE"))

    dataset_version = relationship("DatasetVersion", uselist=False)


class PopulationGridCell(Base):
    __tablename__ = "population_grid_cells"
    __table_args__ = (
        UniqueConstraint("dataset_version_id", "cell_identifier", name="uq_population_cells_identity"),
        CheckConstraint("reference_year BETWEEN 1900 AND 2100", name="ck_population_ref_year"),
        CheckConstraint("population_estimate IS NULL OR population_estimate >= 0", name="ck_population_nonneg"),
        CheckConstraint("ST_SRID(geometry) = 4326", name="ck_population_geometry_srid"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    dataset_version_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("dataset_versions.id"), nullable=False, index=True
    )
    cell_identifier: Mapped[str] = mapped_column(String(150), nullable=False)
    # NULL means NoData — never coerced to zero (DATA_STRATEGY §12.3).
    population_estimate: Mapped[Decimal | None] = mapped_column(Numeric(14, 4), nullable=True)
    reference_year: Mapped[int] = mapped_column(Integer, nullable=False)
    resolution_m: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    geometry: Mapped[str] = mapped_column(Geometry("POLYGON", srid=4326), nullable=False)
    imported_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))

    dataset_version = relationship("DatasetVersion", uselist=False)

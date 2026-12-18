"""Discovery models — DATABASE_DESIGN.md §13 (discovery_searches, candidate_locations).

Candidates are analytical suggestions, not verified vacant properties (§13.2 rules).
"""

from datetime import datetime
from uuid import UUID

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Integer, String, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from geoalchemy2 import Geography

from app.db.base import Base


class DiscoverySearch(Base):
    __tablename__ = "discovery_searches"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'processing', 'completed', 'failed', 'cancelled')", name="ck_searches_status"
        ),
        CheckConstraint("radius_m > 0", name="ck_searches_radius_positive"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    project_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("research_projects.id"), nullable=False, index=True
    )
    user_id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    business_profile_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("business_profiles.id"), nullable=False, index=True
    )
    geographic_area_id: Mapped[UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("geographic_areas.id"), nullable=True
    )
    search_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    search_parameters: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    radius_m: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, server_default="'pending'")
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    error_message: Mapped[str | None] = mapped_column(String(2000), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))

    # No Mapped[...] on relationships: bare Mapped[list] infers uselist=False.
    project = relationship("ResearchProject", back_populates="searches", uselist=False)
    business_profile = relationship("BusinessProfile", uselist=False)
    user = relationship("User", uselist=False)
    geographic_area = relationship("GeographicArea", uselist=False)
    candidates = relationship("CandidateLocation", back_populates="search")


class CandidateLocation(Base):
    __tablename__ = "candidate_locations"
    __table_args__ = (
        CheckConstraint("ST_SRID(location) = 4326", name="ck_candidates_location_srid"),
        CheckConstraint(
            "generation_method IN ('curated_demo', 'grid', 'manual', 'imported')", name="ck_candidates_method"
        ),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    discovery_search_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("discovery_searches.id"), nullable=False, index=True
    )
    label: Mapped[str | None] = mapped_column(String(200), nullable=True)
    location: Mapped[str] = mapped_column(Geography("POINT", srid=4326), nullable=False)
    generation_method: Mapped[str] = mapped_column(String(50), nullable=False)
    grid_identifier: Mapped[str | None] = mapped_column(String(150), nullable=True)
    generation_metadata: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))

    search = relationship("DiscoverySearch", back_populates="candidates", uselist=False)
    analyses = relationship("LocationAnalysis", back_populates="candidate")
    saved_locations = relationship("SavedLocation", back_populates="candidate")
    comparison_items = relationship("ComparisonItem", back_populates="candidate")

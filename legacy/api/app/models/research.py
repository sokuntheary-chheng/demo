"""Research models — DATABASE_DESIGN.md §10, §17 (research_projects, research_notes, saved_locations)."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class ResearchProject(Base):
    __tablename__ = "research_projects"
    __table_args__ = (
        CheckConstraint("status IN ('active', 'archived', 'completed')", name="ck_projects_status"),
        CheckConstraint("length(name) > 0", name="ck_projects_name_present"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    user_id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    business_profile_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("business_profiles.id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    geographic_area_id: Mapped[UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("geographic_areas.id"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(30), nullable=False, server_default="'active'")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()"), onupdate=text("now()")
    )
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # No Mapped[...] on relationships: bare Mapped[list] infers uselist=False.
    user = relationship("User", back_populates="projects", uselist=False)
    business_profile = relationship("BusinessProfile", back_populates="projects", uselist=False)
    geographic_area = relationship("GeographicArea", back_populates="projects", uselist=False)
    searches = relationship("DiscoverySearch", back_populates="project")
    notes = relationship("ResearchNote", back_populates="project")
    saved_locations = relationship("SavedLocation", back_populates="project")
    comparisons = relationship("LocationComparison", back_populates="project")


class ResearchNote(Base):
    __tablename__ = "research_notes"
    __table_args__ = (CheckConstraint("length(content) > 0", name="ck_notes_content_present"),)

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    project_id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("research_projects.id"), nullable=False, index=True)
    user_id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    candidate_location_id: Mapped[UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("candidate_locations.id"), nullable=True
    )
    location_analysis_id: Mapped[UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("location_analyses.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()"), onupdate=text("now()")
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    project = relationship("ResearchProject", back_populates="notes", uselist=False)


class SavedLocation(Base):
    __tablename__ = "saved_locations"
    __table_args__ = (
        UniqueConstraint("project_id", "candidate_location_id", name="uq_saved_locations_project_candidate"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    project_id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("research_projects.id"), nullable=False, index=True)
    candidate_location_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("candidate_locations.id"), nullable=False, index=True
    )
    location_analysis_id: Mapped[UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("location_analyses.id"), nullable=True
    )
    label: Mapped[str | None] = mapped_column(String(200), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))

    project = relationship("ResearchProject", back_populates="saved_locations", uselist=False)
    candidate = relationship("CandidateLocation", back_populates="saved_locations", uselist=False)

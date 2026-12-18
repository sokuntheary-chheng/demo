"""Comparison models — DATABASE_DESIGN.md §16 (location_comparisons, comparison_items).

MVP supports two or three candidates; each item references the specific analysis used
so historical comparisons remain reproducible (§16.2).
"""

from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class LocationComparison(Base):
    __tablename__ = "location_comparisons"
    __table_args__ = (CheckConstraint("length(name) > 0 OR name IS NULL", name="ck_comparisons_name"),)

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    project_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("research_projects.id"), nullable=False, index=True
    )
    user_id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    business_profile_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("business_profiles.id"), nullable=False
    )
    comparison_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    comparison_context: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))

    # No Mapped[...] on relationships: bare Mapped[list] infers uselist=False.
    project = relationship("ResearchProject", back_populates="comparisons", uselist=False)
    items = relationship(
        "ComparisonItem",
        back_populates="comparison",
        cascade="all, delete-orphan",
        order_by="ComparisonItem.display_order",
    )


class ComparisonItem(Base):
    __tablename__ = "comparison_items"
    __table_args__ = (
        UniqueConstraint("comparison_id", "candidate_location_id", name="uq_comparison_items_pair"),
        UniqueConstraint("comparison_id", "display_order", name="uq_comparison_items_order"),
        # MVP supports up to three candidates (API_SPECIFICATION §23.4).
        CheckConstraint("display_order BETWEEN 1 AND 3", name="ck_comparison_items_order_range"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    comparison_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("location_comparisons.id", ondelete="CASCADE"), nullable=False, index=True
    )
    candidate_location_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("candidate_locations.id"), nullable=False
    )
    location_analysis_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("location_analyses.id"), nullable=False
    )
    display_order: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))

    comparison = relationship("LocationComparison", back_populates="items", uselist=False)
    candidate = relationship("CandidateLocation", back_populates="comparison_items", uselist=False)
    analysis = relationship("LocationAnalysis", back_populates="comparison_items", uselist=False)

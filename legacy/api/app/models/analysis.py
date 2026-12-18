"""Analysis models — DATABASE_DESIGN.md §15 (location_analyses, analysis_factors,
analysis_dataset_references). Analyses are immutable historical snapshots: overall_score
is NULL-when-missing (never 0), 0–100 when present, and dataset references preserve
reproducibility (DATA_STRATEGY §16.1).
"""

from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class LocationAnalysis(Base):
    __tablename__ = "location_analyses"
    __table_args__ = (
        CheckConstraint(
            "overall_score IS NULL OR (overall_score >= 0 AND overall_score <= 100)",
            name="ck_analysis_score_range",
        ),
        CheckConstraint("confidence_level IS NULL OR confidence_level IN ('high', 'medium', 'low')", name="ck_analysis_confidence"),
        CheckConstraint(
            "analysis_status IN ('pending', 'processing', 'completed', 'failed')", name="ck_analysis_status"
        ),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    candidate_location_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("candidate_locations.id"), nullable=False, index=True
    )
    discovery_search_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("discovery_searches.id"), nullable=False, index=True
    )
    scoring_config_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("scoring_configs.id"), nullable=False
    )
    analysis_radius_m: Mapped[int] = mapped_column(nullable=False)
    overall_score: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    confidence_level: Mapped[str | None] = mapped_column(String(20), nullable=True)
    analysis_status: Mapped[str] = mapped_column(String(30), nullable=False, server_default="'pending'")
    analysis_method_version: Mapped[str | None] = mapped_column(String(100), nullable=True)
    analysis_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    strengths: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    risks: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    limitations: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    input_snapshot: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # No Mapped[...] on relationships: bare Mapped[list] infers uselist=False.
    candidate = relationship("CandidateLocation", back_populates="analyses", uselist=False)
    search = relationship("DiscoverySearch", uselist=False)
    scoring_config = relationship("ScoringConfig", back_populates="analyses", uselist=False)
    factors = relationship(
        "AnalysisFactor", back_populates="analysis", cascade="all, delete-orphan"
    )
    dataset_references = relationship(
        "AnalysisDatasetReference", back_populates="analysis", cascade="all, delete-orphan"
    )
    comparison_items = relationship("ComparisonItem", back_populates="analysis")
    saved_locations = relationship("SavedLocation")


class AnalysisFactor(Base):
    __tablename__ = "analysis_factors"
    __table_args__ = (
        UniqueConstraint("location_analysis_id", "scoring_factor_id", name="uq_analysis_factors_pair"),
        # Missing is never zero: data_status must state the condition (§15.2).
        CheckConstraint(
            "data_status IN ('available', 'partial', 'missing', 'not_applicable', 'estimated')",
            name="ck_analysis_factor_status",
        ),
        CheckConstraint(
            "normalized_score IS NULL OR (normalized_score >= 0 AND normalized_score <= 100)",
            name="ck_analysis_factor_normalized_range",
        ),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    location_analysis_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("location_analyses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scoring_factor_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("scoring_factors.id"), nullable=False
    )
    raw_value: Mapped[Decimal | None] = mapped_column(Numeric(16, 4), nullable=True)
    normalized_score: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    weight_used: Mapped[Decimal] = mapped_column(Numeric(6, 4), nullable=False)
    weighted_contribution: Mapped[Decimal | None] = mapped_column(Numeric(8, 4), nullable=True)
    data_status: Mapped[str] = mapped_column(String(30), nullable=False)
    explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    calculation_details: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))

    analysis = relationship("LocationAnalysis", back_populates="factors", uselist=False)
    scoring_factor = relationship("ScoringFactor", back_populates="analysis_factors", uselist=False)


class AnalysisDatasetReference(Base):
    __tablename__ = "analysis_dataset_references"
    __table_args__ = (
        UniqueConstraint("location_analysis_id", "dataset_version_id", name="uq_analysis_dataset_refs_pair"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    location_analysis_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("location_analyses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    dataset_version_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("dataset_versions.id"), nullable=False, index=True
    )
    usage_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))

    analysis = relationship("LocationAnalysis", back_populates="dataset_references", uselist=False)
    dataset_version = relationship("DatasetVersion", uselist=False)

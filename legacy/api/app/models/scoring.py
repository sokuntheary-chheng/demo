"""Scoring configuration models — DATABASE_DESIGN.md §14.

Weights: Population 0.25 / Target 0.25 / Competition 0.20 / Accessibility 0.15 /
Facilities 0.15 (total 1.00), versioned; once used in an analysis a config must not
be silently changed — create a new version instead (§14.2 Important Rule).
"""

from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Numeric, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class ScoringConfig(Base):
    __tablename__ = "scoring_configs"
    __table_args__ = (
        UniqueConstraint("business_category_id", "version", name="uq_scoring_configs_category_version"),
        CheckConstraint("total_weight > 0 AND total_weight <= 1.0001", name="ck_scoring_total_weight"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    business_category_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("business_categories.id"), nullable=False
    )
    version: Mapped[int] = mapped_column(nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    total_weight: Mapped[Decimal] = mapped_column(Numeric(6, 4), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("FALSE"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))

    # No Mapped[...] on relationships: bare Mapped[list] infers uselist=False.
    category = relationship("BusinessCategory", back_populates="scoring_configs", uselist=False)
    factors = relationship(
        "ScoringFactor", back_populates="scoring_config", cascade="all, delete-orphan", order_by="ScoringFactor.position"
    )
    analyses = relationship("LocationAnalysis", back_populates="scoring_config")


class ScoringFactor(Base):
    __tablename__ = "scoring_factors"
    __table_args__ = (
        UniqueConstraint("scoring_config_id", "factor_code", name="uq_scoring_factors_config_code"),
        CheckConstraint("weight > 0 AND weight <= 1.0001", name="ck_scoring_factor_weight"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    scoring_config_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("scoring_configs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    factor_code: Mapped[str] = mapped_column(String(80), nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    weight: Mapped[Decimal] = mapped_column(Numeric(6, 4), nullable=False)
    # Presentation order within the factor breakdown.
    position: Mapped[int] = mapped_column(nullable=False, server_default="0")
    normalization_method: Mapped[str | None] = mapped_column(String(80), nullable=True)
    calculation_config: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    is_required: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("FALSE"))

    scoring_config = relationship("ScoringConfig", back_populates="factors", uselist=False)
    analysis_factors = relationship("AnalysisFactor", back_populates="scoring_factor")

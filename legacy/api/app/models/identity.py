"""Identity models — DATABASE_DESIGN.md §8 (users, user_preferences).

Prototype scope: a single auto-provisioned demo user (no authentication).
Ownership columns are kept so authentication can be added later without redesign.
"""

from datetime import datetime
from uuid import UUID

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        UniqueConstraint("email", name="uq_users_email"),
        CheckConstraint("length(email) > 3", name="ck_users_email_present"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("TRUE"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()"), onupdate=text("now()")
    )

    # Relationships are declared without Mapped[...] annotations: a bare
    # Mapped[list] would be inferred as a scalar (uselist=False). Collections
    # default to uselist=True; scalars pass uselist=False explicitly. Target
    # strings avoid circular imports — all model modules are imported via
    # app.models before mapper configuration.
    preferences = relationship(
        "UserPreference", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    profiles = relationship("BusinessProfile", back_populates="user", foreign_keys="BusinessProfile.user_id")
    projects = relationship("ResearchProject", back_populates="user")


class UserPreference(Base):
    __tablename__ = "user_preferences"
    __table_args__ = (
        CheckConstraint("default_radius_m IS NULL OR default_radius_m > 0", name="ck_prefs_radius_positive"),
        CheckConstraint("language IN ('en', 'km')", name="ck_prefs_language_supported"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    user_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    language: Mapped[str] = mapped_column(String(10), nullable=False, server_default="'en'")
    default_radius_m: Mapped[int | None] = mapped_column(Integer, nullable=True, default=1000)
    map_preferences: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    notification_preferences: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()"), onupdate=text("now()")
    )

    user = relationship("User", back_populates="preferences", uselist=False)

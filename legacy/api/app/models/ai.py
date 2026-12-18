"""AI conversation models — DATABASE_DESIGN.md §18 (ai_conversations, ai_messages).

Rules: no API keys stored; evidence references kept separate from generated text;
AI-generated claims are not verified facts (§18 AI Data Rules).
"""

from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class AiConversation(Base):
    __tablename__ = "ai_conversations"
    __table_args__ = (CheckConstraint("length(title) > 0 OR title IS NULL", name="ck_conversations_title"),)

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    user_id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    project_id: Mapped[UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("research_projects.id"), nullable=True
    )
    business_profile_id: Mapped[UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("business_profiles.id"), nullable=True
    )
    candidate_location_id: Mapped[UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("candidate_locations.id"), nullable=True
    )
    location_comparison_id: Mapped[UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("location_comparisons.id"), nullable=True
    )
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    context_snapshot: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()"), onupdate=text("now()")
    )

    # No Mapped[...] on relationships: bare Mapped[list] infers uselist=False.
    messages = relationship(
        "AiMessage", back_populates="conversation", cascade="all, delete-orphan", order_by="AiMessage.created_at"
    )


class AiMessage(Base):
    __tablename__ = "ai_messages"
    __table_args__ = (
        CheckConstraint("role IN ('user', 'assistant', 'system', 'tool')", name="ck_ai_messages_role"),
        CheckConstraint("status IN ('pending', 'completed', 'failed')", name="ck_ai_messages_status"),
        CheckConstraint("length(content) > 0", name="ck_ai_messages_content_present"),
    )

    id: Mapped[UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    conversation_id: Mapped[UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("ai_conversations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    model_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    provider_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    evidence_references: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    status: Mapped[str] = mapped_column(String(30), nullable=False, server_default="'completed'")
    token_usage: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))

    conversation = relationship("AiConversation", back_populates="messages", uselist=False)

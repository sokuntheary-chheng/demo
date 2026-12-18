"""phase 3 ingest tables (road_segments, import_jobs)

Revision ID: c9e17f4a2d65
Revises: 3a58f6e3bc9d
Create Date: 2026-11-18 14:05:00.000000

ROAD_SEGMENTS / IMPORT_JOBS per README/DATABASE_DESIGN.md §11.3 and §12.3.
Deferred from Phase 2 (3a58f6e3bc9d) per the approved plan; required by the
Phase 3 OSM import pipeline.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import geoalchemy2  # noqa: F401 — required by generated geometry column types
from sqlalchemy.dialects import postgresql

revision: str = 'c9e17f4a2d65'
down_revision: Union[str, None] = '3a58f6e3bc9d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'road_segments',
        sa.Column('id', sa.UUID(), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('dataset_version_id', sa.UUID(), nullable=False),
        sa.Column('source_element_type', sa.String(length=20), nullable=False),
        sa.Column('source_element_id', sa.BigInteger(), nullable=False),
        sa.Column('name', sa.String(length=255), nullable=True),
        sa.Column('road_type', sa.String(length=100), nullable=True),
        sa.Column(
            'geometry',
            geoalchemy2.types.Geometry(geometry_type='LINESTRING', srid=4326, from_text='ST_GeomFromEWKT', name='geometry'),
            nullable=False,
        ),
        sa.Column('source_tags', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column('imported_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['dataset_version_id'], ['dataset_versions.id'], ),
        sa.CheckConstraint('source_element_type IN (\'way\', \'relation\', \'node\')', name='ck_road_element_type'),
        sa.CheckConstraint('ST_SRID(geometry) = 4326', name='ck_road_geometry_srid'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('dataset_version_id', 'source_element_type', 'source_element_id', name='uq_road_source_identity'),
    )
    op.create_index(op.f('ix_road_segments_dataset_version_id'), 'road_segments', ['dataset_version_id'], unique=False)
    # geoalchemy2 also auto-creates idx_road_segments_geometry (GIST) via the
    # Geometry type — same mechanism as the five Phase 2 spatial indexes.

    op.create_table(
        'import_jobs',
        sa.Column('id', sa.UUID(), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('dataset_version_id', sa.UUID(), nullable=False),
        sa.Column('job_type', sa.String(length=50), nullable=False),
        sa.Column('status', sa.String(length=30), server_default=sa.text("'pending'"), nullable=False),
        sa.Column('started_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('records_processed', sa.BigInteger(), server_default=sa.text('0'), nullable=False),
        sa.Column('records_inserted', sa.BigInteger(), server_default=sa.text('0'), nullable=False),
        sa.Column('records_updated', sa.BigInteger(), server_default=sa.text('0'), nullable=False),
        sa.Column('records_failed', sa.BigInteger(), server_default=sa.text('0'), nullable=False),
        sa.Column('error_summary', sa.Text(), nullable=True),
        sa.Column('metadata', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['dataset_version_id'], ['dataset_versions.id'], ),
        sa.CheckConstraint('status IN (\'pending\', \'running\', \'completed\', \'failed\', \'cancelled\')', name='ck_import_job_status'),
        sa.CheckConstraint('records_failed >= 0', name='ck_import_job_failed_nonneg'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_import_jobs_dataset_version_id'), 'import_jobs', ['dataset_version_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_import_jobs_dataset_version_id'), table_name='import_jobs')
    op.drop_table('import_jobs')
    op.drop_index(op.f('ix_road_segments_dataset_version_id'), table_name='road_segments')
    op.drop_table('road_segments')

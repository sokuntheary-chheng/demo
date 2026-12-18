"""Alembic environment wired to the application's settings and Base metadata."""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.config import settings
from app.db.base import Base

# Import all model modules so Base.metadata is complete for autogenerate.
import app.models  # noqa: F401,E402

config = context.config

# Override sqlalchemy.url from application settings (env DATABASE_URL).
config.set_main_option("sqlalchemy.url", settings.database_url)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

# PostGIS extension system tables must never be treated as application tables.
# The postgis image installs tiger/geocoder + topology objects into the public schema;
# they are reflected from the DB but are not part of app metadata. Excluding every
# reflected table outside our metadata prevents autogenerate from dropping them,
# while legitimate app tables (present in metadata) are still compared normally.
_POSTGIS_SYSTEM_TABLES = {"spatial_ref_sys", "layer", "pagc_rules", "spatial_ref_sys_auth"}


def include_object(object, name, type_, reflected, compare_to):
    if type_ == "table" and name in _POSTGIS_SYSTEM_TABLES:
        return False
    if type_ == "table" and reflected and name not in target_metadata.tables:
        return False
    return True


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode (SQL emitted without a DB connection)."""
    context.configure(
        url=settings.database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=include_object,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations against a live database."""
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection, target_metadata=target_metadata, include_object=include_object
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()

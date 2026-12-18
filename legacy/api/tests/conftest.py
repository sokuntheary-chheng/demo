"""Shared fixtures for Phase 2 database tests.

Tests run inside the api container against the real PostGIS database
(the seeded dev database), per the Phase 2 gate requirements.
"""

import pytest

from app.db.session import SessionLocal


@pytest.fixture()
def db():
    """A short-lived database session with rollback on teardown."""
    session = SessionLocal()
    try:
        yield session
    finally:
        session.rollback()
        session.close()

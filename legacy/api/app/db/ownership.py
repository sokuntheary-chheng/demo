"""Demo-user ownership filtering — establishes the future-auth pattern (D4).

The prototype has no authentication: a single auto-provisioned demo user owns
all private resources. Every private-resource query passes through
`owned_query()` so that adding real authentication later only requires
changing how the current user is resolved.
"""

from uuid import UUID

from sqlalchemy.orm import Session, Query

from app.models import User

DEMO_EMAIL = "demo@urbanscope.local"


def get_demo_user(db: Session) -> User:
    """Return the auto-provisioned demo user.

    Raises RuntimeError when seeds have not been run — never falls back to
    an unscoped query.
    """
    user = db.query(User).filter_by(email=DEMO_EMAIL).first()
    if user is None:
        raise RuntimeError("Demo user not found — run `python -m seeds.seed` first.")
    return user


def demo_user_id(db: Session) -> UUID:
    """Return the demo user's id (for joins/filtering by FK column)."""
    return get_demo_user(db).id


def owned_query(db: Session, query: Query, model) -> Query:
    """Restrict a query to rows owned by the demo user.

    Usage::

        owned_query(db, db.query(ResearchProject), ResearchProject).all()

    `model` must expose a ``user_id`` column; otherwise TypeError is raised
    rather than silently returning unscoped rows.
    """
    if not hasattr(model, "user_id"):
        raise TypeError(f"{model.__name__} has no user_id column — cannot apply ownership filter")
    return query.filter(model.user_id == demo_user_id(db))

"""Health endpoints per API_SPECIFICATION.md §9."""

from fastapi import APIRouter, Response
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.db.session import engine

router = APIRouter()


@router.get("/health")
def get_basic_health() -> dict:
    """Liveness: process is running and serving requests."""
    return {"status": "ok", "service": "urbanscope-api"}


@router.get("/ready")
def get_readiness() -> Response:
    """Readiness: database is reachable. 200 when ready, 503 otherwise."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_status = "ok"
        status_code = 200
    except Exception:
        # Do not leak connection details (SECURITY.md).
        db_status = "unavailable"
        status_code = 503

    return JSONResponse(
        status_code=status_code,
        content={"status": "ready" if status_code == 200 else "not_ready", "database": db_status},
    )

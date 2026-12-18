"""Phase 1 acceptance tests: health endpoints and error envelope."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_basic_health_returns_ok():
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "service": "urbanscope-api"}


def test_readiness_reaches_database():
    # In the api container the database must be reachable (compose health gate).
    resp = client.get("/api/v1/ready")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ready"
    assert body["database"] == "ok"


def test_unknown_route_uses_error_envelope():
    resp = client.get("/api/v1/does-not-exist")
    assert resp.status_code == 404
    body = resp.json()
    assert "error" in body
    assert "code" in body["error"]
    assert "message" in body["error"]


def test_openapi_available():
    resp = client.get("/openapi.json")
    assert resp.status_code == 200
    assert "UrbanScope" in resp.json()["info"]["title"]

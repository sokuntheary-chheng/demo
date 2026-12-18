"""Phase 2 acceptance tests: schema, spatial queries, relationships,
persistence, seed integrity, provenance labeling, and ownership filtering.

All tests run against the real PostGIS database in the api container.
"""

from decimal import Decimal

import pytest
from sqlalchemy import text

from app.db.ownership import DEMO_EMAIL, get_demo_user, owned_query
from app.models import (
    AnalysisDatasetReference,
    BusinessProfile,
    CandidateLocation,
    DataSource,
    DatasetVersion,
    DiscoverySearch,
    GeographicArea,
    PointOfInterest,
    PopulationGridCell,
    ResearchProject,
    ScoringConfig,
    ScoringFactor,
    User,
)
from seeds.seed import CANDIDATES, _POI_LAYOUT, seed

# ---------------------------------------------------------------------------
# Schema / migration
# ---------------------------------------------------------------------------


def test_all_app_tables_exist(db):
    rows = db.execute(
        text(
            "SELECT table_name FROM information_schema.tables "
            "WHERE table_schema = 'public' ORDER BY table_name"
        )
    ).fetchall()
    tables = {r[0] for r in rows}
    expected = {
        "users", "user_preferences", "business_categories", "business_profiles",
        "research_projects", "research_notes", "geographic_areas",
        "points_of_interest", "population_grid_cells", "data_sources",
        "dataset_versions", "discovery_searches", "candidate_locations",
        "scoring_configs", "scoring_factors", "location_analyses",
        "analysis_factors", "analysis_dataset_references",
        "location_comparisons", "comparison_items", "saved_locations",
        "ai_conversations", "ai_messages",
    }
    missing = expected - tables
    assert not missing, f"missing tables: {missing}"


def test_postgis_extension_present(db):
    ext = db.execute(text("SELECT extname FROM pg_extension WHERE extname = 'postgis'")).fetchone()
    assert ext is not None, "postgis extension must be installed"


def test_spatial_gist_indexes_exist(db):
    rows = db.execute(
        text(
            "SELECT indexname FROM pg_indexes "
            "WHERE schemaname = 'public' AND indexname IN ("
            " 'idx_candidate_locations_location',"
            " 'idx_points_of_interest_location',"
            " 'idx_points_of_interest_geometry',"
            " 'idx_population_grid_cells_geometry',"
            " 'idx_geographic_areas_boundary')"
        )
    ).fetchall()
    assert len(rows) == 5, f"expected 5 GIST spatial indexes, found {len(rows)}"


def test_check_constraints_enforce_score_range(db):
    rows = db.execute(
        text("SELECT conname FROM pg_constraint WHERE conname = 'ck_analysis_score_range'")
    ).fetchone()
    assert rows is not None, "score range check constraint missing"


# ---------------------------------------------------------------------------
# Spatial queries (DATABASE_DESIGN.md §21)
# ---------------------------------------------------------------------------


def test_st_dwithin_finds_nearby_pois(db):
    """Find POIs within 1 km of a candidate — the core §21.1 query."""
    result = db.execute(
        text(
            """
            SELECT count(*)
            FROM points_of_interest poi
            WHERE poi.is_active = TRUE
              AND poi.category = 'cafe'
              AND ST_DWithin(
                  poi.location,
                  ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
                  1000
              )
            """
        ),
        {"lon": 104.9166, "lat": 11.5449},
    ).fetchone()
    assert result[0] >= 1, "expected at least one demo cafe within 1 km of BKK1 candidate"


def test_st_distance_orders_by_proximity(db):
    """Distances must be computed in meters and ordered ascending."""
    rows = db.execute(
        text(
            """
            SELECT poi.name,
                   ST_Distance(
                       poi.location,
                       ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography
                   ) AS distance_m
            FROM points_of_interest poi
            WHERE poi.is_active = TRUE
            ORDER BY distance_m
            LIMIT 5
            """
        ),
        {"lon": 104.9166, "lat": 11.5449},
    ).fetchall()
    assert rows, "expected demo POIs"
    distances = [float(r[1]) for r in rows]
    assert distances == sorted(distances), "results must be ordered by distance"
    assert all(d < 5000 for d in distances), f"top-5 distances unexpectedly large: {distances}"


def test_candidate_within_phnom_penh_bbox(db):
    """All seeded candidates sit inside the Phnom Penh bounding box."""
    rows = db.execute(
        text(
            """
            SELECT ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lon
            FROM candidate_locations
            """
        )
    ).fetchall()
    assert len(rows) == len(CANDIDATES)
    for lat, lon in rows:
        assert 11.3 < float(lat) < 11.8, f"latitude outside PP bbox: {lat}"
        assert 104.7 < float(lon) < 105.2, f"longitude outside PP bbox: {lon}"


def test_population_geometry_srid_and_area(db):
    """Population cells are SRID 4326 polygons with measurable area."""
    row = db.execute(
        text(
            """
            SELECT ST_SRID(geometry),
                   COUNT(*) FILTER (WHERE ST_Area(geometry::geography) > 0) AS positive_area
            FROM population_grid_cells
            GROUP BY ST_SRID(geometry)
            """
        )
    ).fetchall()
    assert row, "expected population cells"
    for srid, positive in row:
        assert int(srid) == 4326
        assert int(positive) > 0


# ---------------------------------------------------------------------------
# Relationships (DATABASE_DESIGN.md §20)
# ---------------------------------------------------------------------------


def test_user_profile_project_chain(db):
    user = db.query(User).filter_by(email=DEMO_EMAIL).one()
    assert user.preferences is not None
    profiles = db.query(BusinessProfile).filter_by(user_id=user.id).all()
    assert profiles, "demo user must own a business profile"
    projects = db.query(ResearchProject).filter_by(user_id=user.id).all()
    assert projects, "demo user must own a research project"
    # Relationship navigations resolve in both directions.
    assert all(p.business_profile is not None for p in projects)
    assert all(pr.user_id == user.id for pr in profiles)


def test_search_candidates_analyses_chain(db):
    search = db.query(DiscoverySearch).one()
    candidates = search.candidates
    assert len(candidates) == len(CANDIDATES)
    assert search.project is not None
    assert search.business_profile is not None
    # Reverse navigation: candidate -> search
    assert candidates[0].search.id == search.id


def test_scoring_config_has_five_weighted_factors(db):
    config = db.query(ScoringConfig).filter_by(version=1, is_active=True).one()
    factors = config.factors
    assert len(factors) == 5, f"expected 5 factors, got {len(factors)}"
    total = sum(float(f.weight) for f in factors)
    assert abs(total - 1.0) < 1e-6, f"weights must sum to 1.0, got {total}"
    by_code = {f.factor_code: float(f.weight) for f in factors}
    assert by_code["population"] == 0.25
    assert by_code["target_customers"] == 0.25
    assert by_code["competition"] == 0.20
    assert by_code["accessibility"] == 0.15
    assert by_code["facilities"] == 0.15


def test_scoring_factor_ordering(db):
    config = db.query(ScoringConfig).filter_by(version=1).one()
    positions = [f.position for f in config.factors]
    assert positions == sorted(positions), "factors must be ordered by position"


# ---------------------------------------------------------------------------
# Persistence (restart-safe: data lives in Postgres, not process memory)
# ---------------------------------------------------------------------------


def test_data_survives_new_session(db):
    """Records created in a prior session are visible from a fresh session."""
    from app.db.session import SessionLocal

    fresh = SessionLocal()
    try:
        assert fresh.query(User).filter_by(email=DEMO_EMAIL).count() == 1
        assert fresh.query(CandidateLocation).count() == len(CANDIDATES)
    finally:
        fresh.close()


# ---------------------------------------------------------------------------
# Seed integrity: idempotency + validation gates
# ---------------------------------------------------------------------------


def test_seed_is_idempotent(db):
    """Running the seed twice must not duplicate any natural-key record."""
    counts_before = _natural_key_counts(db)
    summary = seed(db)  # second run against already-seeded DB
    db.commit()
    counts_after = _natural_key_counts(db)

    assert counts_before == counts_after, (
        f"seed duplicated rows:\nbefore={counts_before}\nafter={counts_after}"
    )
    assert summary["candidates"] == str(len(CANDIDATES))


def _natural_key_counts(db) -> dict:
    queries = {
        "users": "SELECT count(*) FROM users",
        "categories": "SELECT count(*) FROM business_categories",
        "areas": "SELECT count(*) FROM geographic_areas",
        "sources": "SELECT count(*) FROM data_sources",
        "datasets": "SELECT count(*) FROM dataset_versions",
        "configs": "SELECT count(*) FROM scoring_configs",
        "factors": "SELECT count(*) FROM scoring_factors",
        "projects": "SELECT count(*) FROM research_projects",
        "searches": "SELECT count(*) FROM discovery_searches",
        "candidates": "SELECT count(*) FROM candidate_locations",
        "pois": "SELECT count(*) FROM points_of_interest",
        "pop_cells": "SELECT count(*) FROM population_grid_cells",
    }
    return {k: db.execute(text(q)).scalar() for k, q in queries.items()}


def test_candidate_count_within_required_range(db):
    n = db.query(CandidateLocation).count()
    assert 8 <= n <= 12, f"guide requires 8–12 candidates, found {n}"


def test_demo_poi_count_and_labels(db):
    n = db.query(PointOfInterest).count()
    assert n == len(CANDIDATES) * len(_POI_LAYOUT)
    # Every demo POI must be visibly labeled synthetic.
    unlabeled = (
        db.query(PointOfInterest)
        .filter(PointOfInterest.source_tags["synthetic"].as_boolean() != True)  # noqa: E712
        .count()
    )
    assert unlabeled == 0, f"{unlabeled} POIs missing synthetic label"


def test_population_grid_not_null_and_deterministic(db):
    rows = db.execute(
        text("SELECT cell_identifier, population_estimate FROM population_grid_cells ORDER BY cell_identifier")
    ).fetchall()
    assert rows, "expected population cells"
    # Missing is never zero: no NULL estimates in the synthetic demo set,
    # and every value is positive.
    for ident, est in rows:
        assert est is not None, f"{ident} has NULL estimate"
        assert Decimal(est) > 0, f"{ident} has non-positive estimate {est}"


# ---------------------------------------------------------------------------
# Provenance integrity (DATA_STRATEGY.md §1.1, §10.5, §20)
# ---------------------------------------------------------------------------


def test_every_dataset_version_has_data_mode(db):
    rows = db.execute(text("SELECT dataset_name, data_mode FROM dataset_versions")).fetchall()
    assert rows, "expected at least the synthetic demo dataset version"
    for name, mode in rows:
        assert mode in ("live", "cached", "bundled", "synthetic"), f"{name}: bad data_mode {mode}"


def test_synthetic_dataset_labeled(db):
    ds = db.query(DatasetVersion).filter_by(data_mode="synthetic").one()
    assert ds.limitations and "synthetic" in ds.limitations.lower()
    assert ds.data_source.name == "UrbanScope Demo Data"
    assert ds.metadata_.get("synthetic") is True


def test_no_fabricated_live_datasets(db):
    """No live/cached OSM or WorldPop dataset_versions may exist before
    Phase 3 actually fetches data (would fabricate retrieved_at provenance)."""
    rows = db.execute(
        text(
            """
            SELECT ds.name, dv.data_mode
            FROM dataset_versions dv
            JOIN data_sources ds ON ds.id = dv.data_source_id
            WHERE ds.name IN ('OpenStreetMap', 'WorldPop')
        """
        )
    ).fetchall()
    assert rows == [], f"unexpected pre-fetched dataset versions: {rows}"


def test_data_sources_registry_complete(db):
    names = {r.name for r in db.query(DataSource).all()}
    assert {"OpenStreetMap", "WorldPop", "UrbanScope Demo Data"} <= names


def test_geographic_area_hierarchy(db):
    city = db.query(GeographicArea).filter_by(name="Phnom Penh", area_type="city").one()
    districts = db.query(GeographicArea).filter_by(parent_area_id=city.id).all()
    assert len(districts) >= 8, f"expected ≥8 districts, found {len(districts)}"
    # Boundaries are intentionally deferred to Phase 3 (no unverified data).
    assert all(d.boundary is None for d in districts)


def test_spatial_join_across_tables(db):
    """Cross-table spatial relationship: POIs inside the candidate search radius."""
    row = db.execute(
        text(
            """
            SELECT count(*)
            FROM points_of_interest poi
            WHERE ST_DWithin(
                poi.location,
                (SELECT location FROM candidate_locations ORDER BY created_at LIMIT 1),
                1000
            )
            """
        )
    ).fetchone()
    assert row[0] >= 1, "expected POIs near the first candidate"


# ---------------------------------------------------------------------------
# Ownership filtering helper (Phase 2 task 5 — future-auth pattern, D4)
# ---------------------------------------------------------------------------


def test_get_demo_user_returns_seeded_user(db):
    user = get_demo_user(db)
    assert user.email == DEMO_EMAIL
    assert user.is_active is True


def test_owned_query_filters_private_resources(db):
    """Every private-resource query through owned_query() returns only
    demo-user rows — the pattern all future auth must preserve."""
    user = get_demo_user(db)

    projects = owned_query(db, db.query(ResearchProject), ResearchProject).all()
    assert projects, "expected demo-owned research projects"
    assert all(p.user_id == user.id for p in projects)

    searches = owned_query(db, db.query(DiscoverySearch), DiscoverySearch).all()
    assert searches, "expected demo-owned discovery searches"
    assert all(s.user_id == user.id for s in searches)


def test_owned_query_rejects_models_without_user_id(db):
    """Must raise rather than silently return unscoped rows."""
    with pytest.raises(TypeError):
        owned_query(db, db.query(CandidateLocation), CandidateLocation)

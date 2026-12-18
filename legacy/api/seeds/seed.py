"""Idempotent demo seed — Phase 2.

Seeds the minimum honest dataset required for the demo journey:
demo user + preferences, business categories, profile, research project,
Phnom Penh geographic areas (names only — boundaries come in Phase 3 from
validated OSM data), dataset registry (providers now, versions when data is
actually fetched), versioned scoring configuration, a completed discovery
search with 10 curated candidate locations, clearly-labeled synthetic demo
POIs, and a clearly-labeled synthetic demo population grid.

Provenance rules (DATA_STRATEGY.md §1.1, §10.5, §20):
- Every record carries dataset provenance through dataset_versions.data_mode.
- Synthetic records are labeled in name, source_tags, dataset version and
  limitations — never presented as real-world observations.
- OSM/WorldPop dataset_versions are NOT created here: retrieved_at would
  fabricate provenance. Phase 3 creates them when data is actually fetched.

Run: python -m seeds.seed   (safe to run repeatedly — get-or-create by natural keys)
"""

from datetime import datetime, timezone

from sqlalchemy.orm import Session
from geoalchemy2.elements import WKTElement

from app.db.session import SessionLocal
from app.db.ownership import DEMO_EMAIL  # single source of truth (ownership helper, D4)
from app.models import (
    BusinessCategory,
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
    UserPreference,
)

# DEMO_EMAIL is imported from app.db.ownership (single source of truth).

# Approximate real reference points inside Phnom Penh districts. These are
# analytical candidate suggestions (DATABASE_DESIGN.md §13.2), NOT verified
# vacant commercial properties.
CANDIDATES: list[tuple[str, str, float, float]] = [
    ("BKK1 — Tonle Bassac", "Chamkar Mon", 11.5449, 104.9166),
    ("Wat Phnom vicinity", "Daun Penh", 11.5606, 104.9174),
    ("Central Market area", "Daun Penh", 11.5545, 104.9215),
    ("Russian Market area", "Chamkar Mon", 11.5450, 104.8870),
    ("Toul Kork university belt", "Toul Kork", 11.5650, 104.8990),
    ("Russey Keo north", "Russey Keo", 11.5780, 104.9230),
    ("Chroy Changvar crossing", "Chroy Changvar", 11.5700, 104.9550),
    ("Koh Pich island", "Chamkar Mon", 11.5180, 104.9350),
    ("Stung Meanchey corridor", "Meanchey", 11.5430, 104.8680),
    ("Riverside north", "Preah Sisowath", 11.5560, 104.9290),
]

DISTRICTS: list[tuple[str, str]] = [
    ("Chamkar Mon", "district"),
    ("Daun Penh", "district"),
    ("Toul Kork", "district"),
    ("Russey Keo", "district"),
    ("Chroy Changvar", "district"),
    ("Preah Sisowath", "district"),
    ("Meanchey", "district"),
    ("Chbar Ampov", "district"),
    ("Tuol Kouk", "district"),
    ("Sen Sok", "district"),
]

# Deterministic offsets (degrees) for synthetic demo POIs near each candidate.
# ~0.001 deg latitude ≈ 111 m near Phnom Penh.
_POI_LAYOUT: list[tuple[str, str, float, float]] = [
    # (category, label suffix, dlat, dlon)
    ("cafe", "competitor cafe", 0.0000, 0.0020),
    ("office", "office block", 0.0015, 0.0000),
    ("school", "school", -0.0020, 0.0004),
    ("marketplace", "market", -0.0010, -0.0016),
    ("shopping_center", "mall", 0.0008, 0.0028),
    ("parking", "parking", -0.0015, 0.0012),
]

# Synthetic demo population grid: 0.02-degree cells over the candidate bbox.
_POP_BBOX = {"lon_min": 104.85, "lon_max": 104.97, "lat_min": 11.50, "lat_max": 11.60, "step": 0.02}


def get_or_create(session: Session, model, defaults: dict | None = None, **lookup):
    """Return (instance, created) using natural-key lookup — idempotent."""
    instance = session.query(model).filter_by(**lookup).first()
    if instance is not None:
        return instance, False
    params = {**lookup, **(defaults or {})}
    instance = model(**params)
    session.add(instance)
    session.flush()
    return instance, True


def seed(session: Session) -> dict:
    """Run all seed steps. Returns a summary dict of counts (created vs existing)."""
    summary: dict[str, str] = {}

    # 1. Demo user + preferences (no authentication — single demo user, D4).
    user, created = get_or_create(
        session, User, defaults={"full_name": "Demo Researcher", "is_active": True}, email=DEMO_EMAIL
    )
    summary["user"] = "created" if created else "existing"
    get_or_create(
        session,
        UserPreference,
        defaults={"language": "en", "default_radius_m": 1000, "map_preferences": {}, "notification_preferences": {}},
        user_id=user.id,
    )

    # 2. Business categories.
    category_rows = [
        ("Coffee Shop", "coffee-shop", "Coffee shop and café businesses."),
        ("Restaurant", "restaurant", "Full-service restaurants."),
        ("Bakery", "bakery", "Bakeries and pastry shops."),
        ("Convenience Store", "convenience-store", "Convenience retail."),
    ]
    category_ids: dict[str, object] = {}
    for name, slug, desc in category_rows:
        cat, _ = get_or_create(
            session, BusinessCategory, defaults={"description": desc, "is_active": True}, name=name, slug=slug
        )
        category_ids[slug] = cat.id
    coffee_id = category_ids["coffee-shop"]

    # 3. Default business profile (genuinely drives discovery/scoring in later phases).
    profile, _ = get_or_create(
        session,
        BusinessProfile,
        defaults={
            "user_id": user.id,
            "category_id": coffee_id,
            "description": "Mid-size specialty coffee shop targeting students and office workers.",
            "target_customers": ["students", "office_workers", "tourists"],
            "currency": "USD",
            "business_size": "medium",
            "location_preferences": {
                "near_universities": True,
                "near_offices": True,
                "consider_competition": True,
            },
            "additional_requirements": None,
        },
        name="Demo Coffee House",
    )

    # 4. Geographic areas: city parent + districts. Boundaries intentionally NULL —
    # API_SPECIFICATION §14.1 forbids hardcoding unverified boundary data; Phase 3
    # loads validated OSM boundaries and links source_dataset_version_id.
    city, _ = get_or_create(
        session, GeographicArea, defaults={"area_type": "city", "code": None}, name="Phnom Penh"
    )
    for dname, dtype in DISTRICTS:
        get_or_create(
            session, GeographicArea, defaults={"area_type": dtype, "parent_area_id": city.id, "code": None},
            name=dname,
        )

    # 5. Dataset registry: providers are factual; dataset_versions only for data
    # actually held. Synthetic demo version below is real data we author now.
    osm, _ = get_or_create(
        session,
        DataSource,
        defaults={
            "description": "OpenStreetMap contributors.",
            "website_url": "https://www.openstreetmap.org/",
            "attribution_text": "© OpenStreetMap contributors",
            "license_name": "ODbL",
            "license_url": "https://opendatacommons.org/licenses/odbl/",
        },
        name="OpenStreetMap",
    )
    get_or_create(
        session,
        DataSource,
        defaults={
            "description": "WorldPop population estimates.",
            "website_url": "https://www.worldpop.org/",
            "attribution_text": "WorldPop (www.worldpop.org)",
            "license_name": "CC BY 4.0",
            "license_url": "https://creativecommons.org/licenses/by/4.0/",
        },
        name="WorldPop",
    )
    demo_source, _ = get_or_create(
        session,
        DataSource,
        defaults={
            "description": "Synthetic demonstration data authored for the UrbanScope prototype.",
            "website_url": None,
            "attribution_text": "UrbanScope synthetic demonstration data",
            "license_name": "N/A — synthetic demonstration data",
            "license_url": None,
        },
        name="UrbanScope Demo Data",
    )
    demo_dataset, demo_created = get_or_create(
        session,
        DatasetVersion,
        defaults={
            "data_mode": "synthetic",
            "source_url": None,
            "license_name": "N/A — synthetic demonstration data",
            "reference_year": 2026,
            "retrieved_at": datetime.now(timezone.utc),
            "file_format": "database",
            "limitations": (
                "Synthetic demonstration POIs and population values. Not real-world "
                "observations; not WorldPop estimates; must not be presented as verified data."
            ),
            # Attribute is metadata_ (mapped to column "metadata"); a "metadata"
            # kwarg would collide with SQLAlchemy's Base.metadata class attribute.
            "metadata_": {"synthetic": True, "label": "Demonstration data"},
        },
        data_source_id=demo_source.id,
        dataset_name="Phnom Penh Demo POI & Population Set",
        version_label="v1",
    )
    summary["demo_dataset"] = "created" if demo_created else "existing"
    # Heal rows seeded before the metadata_ fix (idempotent no-op otherwise).
    if demo_dataset.metadata_.get("synthetic") is not True:
        demo_dataset.metadata_ = {"synthetic": True, "label": "Demonstration data"}
    # osm/worldpop kept for Phase 3 linkage (dataset versions created on real fetch).
    _ = osm

    # 6. Versioned scoring configuration: Population .25 / Target .25 / Competition .20
    # / Accessibility .15 / Facilities .15 (DATA_STRATEGY approved weights).
    scoring, sc_created = get_or_create(
        session,
        ScoringConfig,
        defaults={
            "name": "Coffee Shop Suitability v1",
            "description": "Weighted suitability model for coffee-shop location research.",
            "total_weight": 1.0,
            "is_active": True,
        },
        business_category_id=coffee_id,
        version=1,
    )
    summary["scoring_config"] = "created" if sc_created else "existing"
    factors = [
        ("population", "Population", 0.25, 1, "min_max", {"unit": "people", "source": "population_grid_cells"}),
        ("target_customers", "Target Customer Proximity", 0.25, 2, "min_max", {"categories": ["office", "school", "university"]}),
        ("competition", "Competition", 0.20, 3, "min_max_inverse", {"categories": ["cafe", "coffee_shop"]}),
        ("accessibility", "Accessibility", 0.15, 4, "min_max", {"note": "road proximity — loaded in Phase 3"}),
        ("facilities", "Commercial Facilities", 0.15, 5, "min_max", {"categories": ["marketplace", "shopping_center", "parking"]}),
    ]
    for code, fname, weight, pos, norm, cfg in factors:
        get_or_create(
            session,
            ScoringFactor,
            defaults={
                "name": fname,
                "description": f"{fname} factor for coffee-shop suitability.",
                "weight": weight,
                "position": pos,
                "normalization_method": norm,
                "calculation_config": cfg,
                "is_required": False,
            },
            scoring_config_id=scoring.id,
            factor_code=code,
        )

    # 7. Research project + completed discovery search (drives History page).
    project, _ = get_or_create(
        session,
        ResearchProject,
        defaults={
            "user_id": user.id,
            "business_profile_id": profile.id,
            "geographic_area_id": city.id,
            "description": "Demo research project evaluating coffee-shop locations in Phnom Penh.",
            "status": "active",
        },
        name="Phnom Penh Coffee Research (Demo)",
    )
    search, _ = get_or_create(
        session,
        DiscoverySearch,
        defaults={
            "project_id": project.id,
            "user_id": user.id,
            "business_profile_id": profile.id,
            "geographic_area_id": city.id,
            "search_parameters": {
                "business_category": "coffee-shop",
                "target_customers": ["students", "office_workers", "tourists"],
                "preferences": {
                    "near_universities": True,
                    "near_offices": True,
                    "consider_competition": True,
                },
                "radius_m": 1000,
                "data_mode": "synthetic",
            },
            "radius_m": 1000,
            "status": "completed",
            "started_at": datetime.now(timezone.utc),
            "completed_at": datetime.now(timezone.utc),
        },
        search_name="Demo discovery — Phnom Penh districts",
    )

    # 8. Ten curated candidate locations (8–12 required by the guide).
    candidate_ids: list[object] = []
    for label, district, lat, lon in CANDIDATES:
        cand, _ = get_or_create(
            session,
            CandidateLocation,
            defaults={
                "location": WKTElement(f"POINT({lon} {lat})", srid=4326),
                "generation_method": "curated_demo",
                "grid_identifier": None,
                "generation_metadata": {
                    "district_hint": district,
                    "is_analytical_suggestion": True,
                    "note": "Approximate district reference point — analytical suggestion, not a verified vacant property.",
                },
            },
            discovery_search_id=search.id,
            label=label,
        )
        candidate_ids.append(cand.id)

    # 9. Synthetic demo POIs near each candidate (clearly labeled everywhere).
    poi_seq = 0
    for cand_label, _district, lat, lon in CANDIDATES:
        for category, suffix, dlat, dlon in _POI_LAYOUT:
            poi_seq += 1
            plat, plon = lat + dlat, lon + dlon
            get_or_create(
                session,
                PointOfInterest,
                defaults={
                    "name": f"Demo {category.title()} — {cand_label} ({suffix})",
                    "category": category,
                    "subcategory": "demo",
                    "source_tags": {
                        "synthetic": True,
                        "note": "Synthetic demonstration POI — not a real business.",
                    },
                    "location": WKTElement(f"POINT({plon} {plat})", srid=4326),
                    "imported_at": datetime.now(timezone.utc),
                    "is_active": True,
                },
                dataset_version_id=demo_dataset.id,
                source_element_type="synthetic",
                source_element_id=poi_seq,
            )

    # 10. Synthetic demo population grid (labeled synthetic — never claimed as WorldPop).
    step = _POP_BBOX["step"]
    lon, cell_seq = _POP_BBOX["lon_min"], 0
    while lon < _POP_BBOX["lon_max"]:
        lat = _POP_BBOX["lat_min"]
        while lat < _POP_BBOX["lat_max"]:
            cell_seq += 1
            # Deterministic synthetic value: denser toward the city centre.
            centre_dist = abs(lon - 104.91) + abs(lat - 11.55)
            estimate = round(800 - centre_dist * 4000 + (cell_seq % 7) * 25, 4)
            estimate = max(estimate, 50)
            wkt = (
                f"POLYGON(({lon} {lat},{lon + step} {lat},{lon + step} {lat + step},"
                f"{lon} {lat + step},{lon} {lat}))"
            )
            get_or_create(
                session,
                PopulationGridCell,
                defaults={
                    "population_estimate": estimate,
                    "reference_year": 2026,
                    "resolution_m": 2200.0,
                    "geometry": WKTElement(wkt, srid=4326),
                    "imported_at": datetime.now(timezone.utc),
                },
                dataset_version_id=demo_dataset.id,
                cell_identifier=f"demo-pop-{cell_seq:03d}",
            )
            lat = round(lat + step, 4)
        lon = round(lon + step, 4)

    # --- Validation gates (validated seed data, requirement 5) ---
    weight_sum = sum(f.weight for f in session.query(ScoringFactor).filter_by(scoring_config_id=scoring.id))
    assert abs(float(weight_sum) - 1.0) < 1e-6, f"scoring weights must sum to 1.0, got {weight_sum}"

    n_candidates = session.query(CandidateLocation).filter_by(discovery_search_id=search.id).count()
    assert 8 <= n_candidates <= 12, f"candidate count {n_candidates} outside 8–12"

    for cid in candidate_ids:
        obj = session.get(CandidateLocation, cid)
        lon_c, lat_c = _point_lonlat(obj.location)
        assert 11.3 < lat_c < 11.8 and 104.7 < lon_c < 105.2, f"candidate outside Phnom Penh bbox: {lat_c},{lon_c}"

    n_pois = session.query(PointOfInterest).filter_by(dataset_version_id=demo_dataset.id).count()
    assert n_pois == len(CANDIDATES) * len(_POI_LAYOUT), f"expected {len(CANDIDATES) * len(_POI_LAYOUT)} demo POIs, got {n_pois}"

    n_cells = session.query(PopulationGridCell).filter_by(dataset_version_id=demo_dataset.id).count()
    assert n_cells == cell_seq, f"expected {cell_seq} population cells, got {n_cells}"

    summary["candidates"] = str(n_candidates)
    summary["demo_pois"] = str(n_pois)
    summary["population_cells"] = str(n_cells)
    summary["districts"] = str(session.query(GeographicArea).filter_by(area_type="district").count())
    return summary


def _point_lonlat(geo) -> tuple[float, float]:
    """Extract (lon, lat) from a geography/geometry value.

    psycopg returns EWKB bytes (possibly wrapped by GeoAlchemy2's WKBElement);
    shapely decodes EWKB directly, handling SRID and byte order.
    """
    from shapely import wkb as shapely_wkb

    raw = getattr(geo, "data", None) or getattr(geo, "desc", None) or geo
    if isinstance(raw, str):
        # Hex EWKB (psycopg can return str) or WKT
        try:
            raw = bytes.fromhex(raw)
        except ValueError:
            body = raw[raw.find("(") + 1 : raw.find(")")]
            lon_s, lat_s = body.split()
            return float(lon_s), float(lat_s)
    if isinstance(raw, (bytes, memoryview)):
        geom = shapely_wkb.loads(bytes(raw))
        return geom.x, geom.y
    raise TypeError(f"Unsupported geography representation: {type(geo)} {type(raw)}")


def main() -> None:
    session = SessionLocal()
    try:
        summary = seed(session)
        session.commit()
        print("Seed completed (idempotent):")
        for key, value in summary.items():
            print(f"  {key}: {value}")
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


if __name__ == "__main__":
    main()

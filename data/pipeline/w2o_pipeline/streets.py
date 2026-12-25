"""Street network for map display (D-63): inserts the small streets of bundles/streets.json into `road_segments`.

The streets are their own dataset version (`street_network`), separate from `major_roads`, so the five road classes the
score reads are never touched and scores cannot change. Prisma owns the schema; this module only inserts rows.
A load is one transaction: the rows, the post-load checks and the import record commit together, and any failed check
rolls everything back.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import psycopg

from . import bundles
from .loader import OSM, _already_loaded, _record_job, _upsert_source, _upsert_version
from .sangkats import LOCAL_HOSTS, Refused, target_kind  # noqa: F401 (re-exported for the command)

DATASET_NAME = "street_network"
SCORING_DATASET = "major_roads"
CLASSES = ("residential", "unclassified", "living_street", "pedestrian", "service")
SCORING_CLASSES = ("motorway", "trunk", "primary", "secondary", "tertiary")
EXCLUDED_SERVICE = ("driveway", "parking_aisle", "drive-through")
MIN_INSIDE_SHARE = 0.5
EXPECTED_SANGKATS = 105


class ChecksFailed(Exception):
    def __init__(self, results: list[tuple[bool, str, str]]):
        super().__init__("post-load checks failed")
        self.results = results


@dataclass
class Outcome:
    status: str
    inserted: int = 0
    dropped: int = 0
    results: list[tuple[bool, str, str]] | None = None


def is_degenerate(coords: list[list[float]]) -> bool:
    """A way with fewer than two different points has no length. PostGIS versions disagree about whether the boundary test keeps it."""
    return len({(c[0], c[1]) for c in coords}) < 2


def street_rows(bundle: dict[str, Any]) -> list[dict[str, Any]]:
    """The ways that can be stored. Ways with no length are left out here, so every database gets the same rows."""
    classes: list[str] = bundle["manifest"]["classes"]
    rows = []
    for class_index, osm_id, name, coords, service in bundle["ways"]:
        if is_degenerate(coords):
            continue
        rows.append(
            {
                "osm_id": int(osm_id),
                "road_type": classes[class_index],
                "name": name or None,
                "service": service or None,
                "wkt": bundles.linestring_wkt(coords),
            }
        )
    return rows


def source_problems(rows: list[dict[str, Any]]) -> list[str]:
    problems = []
    if len({r["osm_id"] for r in rows}) != len(rows):
        problems.append("duplicate OSM way ids in the bundle")
    bad = sorted({r["road_type"] for r in rows} - set(CLASSES))
    if bad:
        problems.append(f"classes outside {list(CLASSES)}: {bad}")
    banned = sorted({r["service"] for r in rows if r["service"] in EXCLUDED_SERVICE})
    if banned:
        problems.append(f"excluded service types present: {banned}")
    return problems


def _stage(cur: psycopg.Cursor, rows: list[dict[str, Any]]) -> None:
    """Fills temp tables with the bundle's ways and the Phnom Penh boundary (union of the sangkats)."""
    cur.execute("SELECT count(*) FROM sangkats")
    if cur.fetchone()[0] != EXPECTED_SANGKATS:
        raise Refused(f"the sangkats table must hold {EXPECTED_SANGKATS} rows first (run load_sangkats.py): it is the boundary rule")
    cur.execute("CREATE TEMP TABLE stage_streets (osm_id bigint PRIMARY KEY, road_type text, name text, service text, geom geometry(LineString, 4326), share float8) ON COMMIT DROP")
    cur.executemany(
        "INSERT INTO stage_streets (osm_id, road_type, name, service, geom) VALUES (%(osm_id)s, %(road_type)s, %(name)s, %(service)s, ST_GeomFromText(%(wkt)s, 4326))",
        rows,
    )
    cur.execute("CREATE INDEX ON stage_streets USING gist (geom)")
    cur.execute(
        """UPDATE stage_streets s
              SET share = CASE WHEN NOT ST_IsValid(s.geom) OR ST_Length(s.geom::geography) <= 0 THEN 0 ELSE COALESCE((SELECT CASE WHEN ST_Covers(u.g, s.geom) THEN 1.0
                                                ELSE LEAST(1.0, ST_Length(ST_Intersection(s.geom, u.g)) / NULLIF(ST_Length(s.geom), 0)) END
                                      FROM (SELECT ST_Union(k.boundary) AS g FROM sangkats k
                                             WHERE k.boundary && s.geom AND ST_Intersects(k.boundary, s.geom)) u
                                     WHERE u.g IS NOT NULL), 0) END"""
    )


def _find_version(cur: psycopg.Cursor, label: str) -> str | None:
    cur.execute(
        """SELECT v.id FROM dataset_versions v JOIN data_sources s ON s.id = v.data_source_id
            WHERE s.name = %s AND v.dataset_name = %s AND v.version_label = %s""",
        (OSM["name"], DATASET_NAME, label),
    )
    row = cur.fetchone()
    return str(row[0]) if row else None


def _version_fields(path: Path, root: Path, manifest: dict[str, Any], kept: int, dropped: int) -> dict[str, Any]:
    return {
        "dataset_name": DATASET_NAME,
        "version_label": manifest["retrieved"],
        "source_url": "https://overpass-api.de/api/interpreter",
        "license_name": manifest["licence"],
        "license_url": OSM["license_url"],
        "coverage": json.dumps({"area": "Phnom Penh, Cambodia"}),
        "reference_year": None,
        "retrieved_at": manifest.get("retrievedUtc") or f"{manifest['retrieved']}T00:00:00Z",
        "storage_uri": str(path.relative_to(root)).replace("\\", "/"),
        "checksum": bundles.sha256_of(path),
        "limitations": manifest["limitations"],
        "metadata": json.dumps(
            {
                "attribution": manifest["attribution"],
                "classes": manifest["classes"],
                "excludedService": manifest["excludedService"],
                "scoringUse": manifest["scoringUse"],
                "boundaryRule": f"kept when at least {int(MIN_INSIDE_SHARE * 100)}% of the way lies inside the union of the 105 sangkats",
                "bundleWays": kept + dropped,
                "keptWays": kept,
                "droppedOutsideBoundary": dropped,
            }
        ),
    }


def dry_run(conn: psycopg.Connection, path: Path, bundle: dict[str, Any], kind: str, force: bool) -> list[str]:
    rows = street_rows(bundle)
    lines = [f"bundle: {len(bundle['ways'])} ways, {len(bundle['ways']) - len(rows)} with no length left out, checksum {bundles.sha256_of(path)[:12]}"]
    problems = source_problems(rows)
    lines += [f"PROBLEM: {p}" for p in problems]
    with conn.transaction(force_rollback=True), conn.cursor() as cur:
        _stage(cur, rows)
        cur.execute("SELECT road_type, count(*) FILTER (WHERE share >= %s), count(*) FILTER (WHERE share < %s) FROM stage_streets GROUP BY 1 ORDER BY 2 DESC", (MIN_INSIDE_SHARE, MIN_INSIDE_SHARE))
        for road_type, kept, dropped in cur.fetchall():
            lines.append(f"  {road_type:14s} kept {kept:6d}  outside the boundary {dropped:5d}")
        existing = _find_version(cur, bundle["manifest"]["retrieved"])
        if existing:
            cur.execute("SELECT count(*) FROM road_segments WHERE dataset_version_id = %s", (existing,))
            lines.append(f"version already in the database with {cur.fetchone()[0]} rows" + ("; --force would reload it" if force else ": a real run does nothing"))
        else:
            lines.append("version not loaded yet: a real run would load it")
    lines.append(f"target: {kind} database; nothing was written")
    return lines


def load(conn: psycopg.Connection, path: Path, root: Path, bundle: dict[str, Any], *, force: bool, kind: str, allow_remote: bool) -> Outcome:
    if kind != "local" and not allow_remote:
        raise Refused("this is not a local database: add --allow-remote to load into it")
    if force and kind != "local":
        raise Refused("--force is only allowed on a local database")
    rows = street_rows(bundle)
    problems = source_problems(rows)
    if problems:
        raise Refused("; ".join(problems))
    manifest = bundle["manifest"]
    with conn.transaction(), conn.cursor() as cur:
        _stage(cur, rows)
        cur.execute("SELECT count(*) FILTER (WHERE share >= %s), count(*) FILTER (WHERE share < %s) FROM stage_streets", (MIN_INSIDE_SHARE, MIN_INSIDE_SHARE))
        kept, outside = cur.fetchone()
        dropped = outside + (len(bundle["ways"]) - len(rows))
        source_id = _upsert_source(cur, OSM)
        version_id = _upsert_version(cur, source_id, **_version_fields(path, root, manifest, kept, dropped))
        if _already_loaded(cur, version_id) and not force:
            return Outcome("skipped")
        cur.execute("DELETE FROM road_segments WHERE dataset_version_id = %s", (version_id,))
        cur.execute(
            """INSERT INTO road_segments (dataset_version_id, source_element_type, source_element_id, name, road_type, geometry, source_tags)
               SELECT %s, 'way'::"ElementType", osm_id, left(name, 255), road_type, geom,
                      jsonb_strip_nulls(jsonb_build_object('osmIdRetained', true, 'service', service))
                 FROM stage_streets WHERE share >= %s""",
            (version_id, MIN_INSIDE_SHARE),
        )
        inserted = cur.rowcount
        _record_job(cur, version_id, "street_load", inserted, {"file": str(path.name), "checksum": bundles.sha256_of(path), "dropped": dropped})
        results = check_loaded(conn, cur=cur, version_id=version_id, expected=kept)
        if not all(ok for ok, _, _ in results):
            raise ChecksFailed(results)
        return Outcome("loaded", inserted, dropped, results)


def check_loaded(conn: psycopg.Connection, *, cur: psycopg.Cursor | None = None, version_id: str | None = None, expected: int | None = None) -> list[tuple[bool, str, str]]:
    own = cur is None
    cur = cur or conn.cursor()
    try:
        if version_id is None:
            cur.execute(
                """SELECT v.id FROM dataset_versions v JOIN import_jobs j ON j.dataset_version_id = v.id AND j.status = 'completed'::"ImportJobStatus"
                    WHERE v.dataset_name = %s ORDER BY v.retrieved_at DESC LIMIT 1""",
                (DATASET_NAME,),
            )
            row = cur.fetchone()
            if not row:
                return [(False, "version", "no completed street_network version")]
            version_id = str(row[0])
        results: list[tuple[bool, str, str]] = []

        def add(ok: bool, name: str, detail: str) -> None:
            results.append((bool(ok), name, detail))

        cur.execute("SELECT count(*) FROM road_segments WHERE dataset_version_id = %s", (version_id,))
        n = cur.fetchone()[0]
        cur.execute("SELECT records_inserted FROM import_jobs WHERE dataset_version_id = %s AND status = 'completed'::\"ImportJobStatus\" ORDER BY completed_at DESC LIMIT 1", (version_id,))
        job_rows = cur.fetchone()[0]
        add(n > 0 and n == job_rows and (expected is None or n == expected), "row count", f"{n} rows, import job says {job_rows}" + (f", expected {expected}" if expected is not None else ""))
        cur.execute("SELECT DISTINCT road_type FROM road_segments WHERE dataset_version_id = %s", (version_id,))
        found = {r[0] for r in cur.fetchall()}
        add(found <= set(CLASSES), "classes", f"{sorted(found)}")
        cur.execute("SELECT count(*) FROM road_segments WHERE dataset_version_id = %s AND road_type = 'service' AND source_tags->>'service' = ANY(%s)", (version_id, list(EXCLUDED_SERVICE)))
        add(cur.fetchone()[0] == 0, "excluded service types", "no driveway, parking_aisle or drive-through")
        cur.execute("SELECT count(*) - count(DISTINCT ST_AsBinary(geometry)) FROM road_segments WHERE dataset_version_id = %s", (version_id,))
        add(cur.fetchone()[0] == 0, "duplicate geometries", "none")
        cur.execute("SELECT count(*) FROM road_segments WHERE dataset_version_id = %s AND (NOT ST_IsValid(geometry) OR ST_Length(geometry::geography) <= 0 OR source_element_id <= 0)", (version_id,))
        add(cur.fetchone()[0] == 0, "geometry and ids", "all valid, positive length, real OSM way ids")
        cur.execute(
            """SELECT count(*) FROM road_segments r
                WHERE r.dataset_version_id = %s
                  AND NOT EXISTS (SELECT 1 FROM sangkats k WHERE k.boundary && r.geometry AND ST_Intersects(k.boundary, r.geometry))""",
            (version_id,),
        )
        add(cur.fetchone()[0] == 0, "inside Phnom Penh", "every street touches the sangkat boundary")
        cur.execute(
            """SELECT count(*), count(*) FILTER (WHERE road_type = ANY(%s)) FROM road_segments
                WHERE dataset_version_id = (SELECT v.id FROM dataset_versions v WHERE v.dataset_name = %s ORDER BY v.retrieved_at DESC LIMIT 1)""",
            (list(SCORING_CLASSES), SCORING_DATASET),
        )
        major_total, major_ok = cur.fetchone()
        cur.execute(
            """SELECT j.records_inserted FROM dataset_versions v JOIN import_jobs j ON j.dataset_version_id = v.id
                WHERE v.dataset_name = %s AND j.status = 'completed'::"ImportJobStatus" ORDER BY v.retrieved_at DESC, j.completed_at DESC LIMIT 1""",
            (SCORING_DATASET,),
        )
        major_job = cur.fetchone()
        add(major_total == major_ok and major_job is not None and major_total == major_job[0], "scoring roads untouched", f"major_roads has {major_total} rows, all in the five scoring classes")
        return results
    finally:
        if own:
            cur.close()

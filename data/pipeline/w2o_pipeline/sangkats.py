"""Sangkat boundaries with population (D-60): reads the merged GeoJSON from sangkats/ and inserts it into `sangkats`.

Prisma owns the schema, so this module only inserts rows. A load is one transaction: the rows, the post-load checks
and the import record commit together, and any failed check rolls everything back so the table stays empty.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import psycopg

from . import bundles
from .loader import _already_loaded, _record_job

DATASET_NAME = "sangkat_boundaries"
SOURCE = {
    "name": "OCHA Common Operational Dataset (COD-AB), Cambodia",
    "description": "Cambodia administrative boundaries, admin level 3 (sangkats), from the Humanitarian Data Exchange.",
    "website_url": "https://data.humdata.org/dataset/cod-ab-khm",
    "attribution_text": "OCHA COD-AB Cambodia, via the Humanitarian Data Exchange",
}
EXPECTED_ROWS = 105
EXPECTED_POPULATION = 2_585_775
EXPECTED_MAPPED_PLACES = 1_803
COVERAGE = ("High", "Medium", "Low")
LOCAL_HOSTS = ("localhost", "127.0.0.1", "::1")
REQUIRED = ("pcode", "name", "khan_code", "area_km2", "population", "population_year", "mapped_places", "data_coverage")
EXTRA_LIMITATIONS = (
    " Population is a calculated value: WorldPop 2020 cells weighted by the share of each cell inside the sangkat; it is a "
    "model estimate, not a census count. data_coverage and mapped_places measure how much OpenStreetMap data exists, not how "
    "many businesses exist."
)


class Refused(Exception):
    """The load must not proceed (wrong target, data already loaded, file differs)."""


class ChecksFailed(Exception):
    def __init__(self, results: list[tuple[bool, str, str]]):
        super().__init__("post-load checks failed")
        self.results = results


@dataclass
class Outcome:
    status: str
    inserted: int = 0
    results: list[tuple[bool, str, str]] | None = None


def target_kind(url: str) -> str:
    """'local' only for a loopback host. Anything else, or anything unclear, counts as remote."""
    try:
        host = urlparse(url).hostname
    except ValueError:
        return "remote"
    return "local" if host in LOCAL_HOSTS else "remote"


def read_source(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def sangkat_rows(data: dict[str, Any]) -> list[dict[str, Any]]:
    rows = []
    for feature in data["features"]:
        props = feature["properties"]
        missing = [key for key in REQUIRED if props.get(key) is None]
        if missing:
            raise ValueError(f"{props.get('pcode', '?')}: missing {missing}")
        if feature["geometry"]["type"] not in ("Polygon", "MultiPolygon"):
            raise ValueError(f"{props['pcode']}: geometry is {feature['geometry']['type']}")
        rows.append(
            {
                "pcode": props["pcode"],
                "khan_code": props["khan_code"],
                "name": props["name"],
                "name_km": props.get("name_km"),
                "nis_code": props.get("nis_code"),
                "area_km2": props["area_km2"],
                "population": props["population"],
                "population_year": props["population_year"],
                "mapped_places": props["mapped_places"],
                "data_coverage": props["data_coverage"],
                "geometry_json": json.dumps(feature["geometry"]),
            }
        )
    return rows


def source_problems(rows: list[dict[str, Any]]) -> list[str]:
    problems = []
    if len(rows) != EXPECTED_ROWS:
        problems.append(f"file has {len(rows)} sangkats, expected {EXPECTED_ROWS}")
    if len({r["pcode"] for r in rows}) != len(rows):
        problems.append("duplicate pcode in the file")
    population = sum(r["population"] for r in rows)
    if population != EXPECTED_POPULATION:
        problems.append(f"file population is {population:,}, expected {EXPECTED_POPULATION:,}")
    places = sum(r["mapped_places"] for r in rows)
    if places != EXPECTED_MAPPED_PLACES:
        problems.append(f"file mapped_places is {places:,}, expected {EXPECTED_MAPPED_PLACES:,}")
    bad = sorted({r["data_coverage"] for r in rows} - set(COVERAGE))
    if bad:
        problems.append(f"data_coverage has values outside High/Medium/Low: {bad}")
    return problems


def _label(data: dict[str, Any]) -> str:
    return data.get("manifest", {}).get("retrieved") or "unversioned"


def _find_version(cur: psycopg.Cursor, label: str) -> tuple[str, str | None] | None:
    cur.execute(
        """SELECT v.id, v.checksum_sha256 FROM dataset_versions v JOIN data_sources s ON s.id = v.data_source_id
            WHERE s.name = %s AND v.dataset_name = %s AND v.version_label = %s""",
        (SOURCE["name"], DATASET_NAME, label),
    )
    row = cur.fetchone()
    return (str(row[0]), row[1]) if row else None


def _loaded_rows(cur: psycopg.Cursor, version_id: str | None) -> tuple[int, int]:
    """(rows in sangkats, rows that belong to this version)."""
    cur.execute("SELECT count(*), count(*) FILTER (WHERE dataset_version_id = %s::uuid) FROM sangkats", (version_id,))
    total, mine = cur.fetchone()
    return total, mine


def population_source_version(cur: psycopg.Cursor) -> dict[str, Any] | None:
    cur.execute(
        """SELECT v.id, v.version_label, v.checksum_sha256 FROM dataset_versions v
            WHERE v.dataset_name = 'population_grid_2020' ORDER BY v.retrieved_at DESC LIMIT 1"""
    )
    row = cur.fetchone()
    return {"datasetVersionId": str(row[0]), "versionLabel": row[1], "checksumSha256": row[2]} if row else None


def run_checks(cur: psycopg.Cursor, version_id: str) -> list[tuple[bool, str, str]]:
    cur.execute(
        """SELECT count(*),
                  COALESCE(sum(population), 0),
                  COALESCE(sum(mapped_places), 0),
                  count(*) FILTER (WHERE NOT ST_IsValid(boundary)),
                  count(*) FILTER (WHERE ST_SRID(boundary) <> 4326),
                  count(*) FILTER (WHERE GeometryType(boundary) <> 'MULTIPOLYGON'),
                  count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM dataset_versions v WHERE v.id = s.dataset_version_id)),
                  count(*) FILTER (WHERE data_coverage NOT IN ('High', 'Medium', 'Low')),
                  count(DISTINCT khan_code)
             FROM sangkats s WHERE dataset_version_id = %s::uuid""",
        (version_id,),
    )
    rows, population, places, invalid, bad_srid, bad_type, orphans, bad_cov, khans = cur.fetchone()
    return [
        (rows == EXPECTED_ROWS, f"{EXPECTED_ROWS} rows", f"{rows}"),
        (int(population) == EXPECTED_POPULATION, f"population total {EXPECTED_POPULATION:,}", f"{int(population):,}"),
        (int(places) == EXPECTED_MAPPED_PLACES, f"mapped_places total {EXPECTED_MAPPED_PLACES:,}", f"{int(places):,}"),
        (invalid == 0, "all geometries valid (ST_IsValid)", f"{invalid} invalid"),
        (bad_srid == 0, "all geometries SRID 4326", f"{bad_srid} other"),
        (bad_type == 0, "all geometries MultiPolygon", f"{bad_type} other"),
        (orphans == 0, "every row has an existing dataset_version_id", f"{orphans} orphans"),
        (bad_cov == 0, "data_coverage only High, Medium or Low", f"{bad_cov} other"),
        (khans == 14, "14 distinct khan_code values", f"{khans}"),
    ]


def check_loaded(conn: psycopg.Connection, data: dict[str, Any]) -> list[tuple[bool, str, str]]:
    conn.read_only = True
    with conn.transaction(), conn.cursor() as cur:
        found = _find_version(cur, _label(data))
        if found is None:
            return [(False, "a dataset version for the sangkats is recorded", "none found")]
        return run_checks(cur, found[0])


def _decide(cur: psycopg.Cursor, data: dict[str, Any], checksum: str, force: bool, kind: str) -> tuple[str, str | None]:
    """Returns ('skip' | 'load', existing version id). Raises Refused when loading must not go ahead."""
    found = _find_version(cur, _label(data))
    version_id = found[0] if found else None
    total, mine = _loaded_rows(cur, version_id)
    done = version_id is not None and _already_loaded(cur, version_id) and mine > 0
    if force and kind != "local":
        raise Refused("--force is only allowed on a local database. Nothing was changed.")
    if done and not force:
        if found[1] == checksum:
            return "skip", version_id
        raise Refused("sangkats is loaded from a file with a different checksum. Review the file; use --force on local to replace it.")
    if total > 0 and not force:
        raise Refused(f"sangkats already holds {total} rows that are not from a completed import of this file. Use --force on local to replace them.")
    return "load", version_id


def dry_run(conn: psycopg.Connection, path: Path, data: dict[str, Any], kind: str, force: bool) -> list[str]:
    """Reads only. Reports what a real run would do, and tests every geometry with ST_IsValid."""
    conn.read_only = True
    lines = []
    rows = sangkat_rows(data)
    problems = source_problems(rows)
    lines += [f"file problem: {p}" for p in problems]
    with conn.transaction(), conn.cursor() as cur:
        invalid = []
        for r in rows:
            cur.execute(
                "SELECT ST_IsValid(g), ST_SRID(g), GeometryType(g) FROM (SELECT ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326)) AS g) x",
                (r["geometry_json"],),
            )
            valid, srid, kind_name = cur.fetchone()
            if not (valid and srid == 4326 and kind_name == "MULTIPOLYGON"):
                invalid.append(r["pcode"])
        lines.append(f"geometries tested: {len(rows) - len(invalid)} ok, {len(invalid)} invalid {invalid[:5]}")
        try:
            action, _ = _decide(cur, data, bundles.sha256_of(path), force, kind)
            lines.append("a real run would: " + ("do nothing (already loaded, same checksum)" if action == "skip" else f"insert {len(rows)} rows"))
        except Refused as refusal:
            lines.append(f"a real run would refuse: {refusal}")
        pop = population_source_version(cur)
        lines.append("WorldPop version recorded in metadata: " + (pop["versionLabel"] if pop else "none found"))
    return lines


def _upsert_source(cur: psycopg.Cursor, licence: str | None) -> str:
    cur.execute(
        """INSERT INTO data_sources (name, description, website_url, attribution_text, license_name)
           VALUES (%(name)s, %(description)s, %(website_url)s, %(attribution_text)s, %(licence)s)
           ON CONFLICT (name) DO UPDATE SET license_name = COALESCE(EXCLUDED.license_name, data_sources.license_name)
           RETURNING id""",
        {**SOURCE, "licence": licence},
    )
    return cur.fetchone()[0]


def load(conn: psycopg.Connection, path: Path, root: Path, data: dict[str, Any], *, licence: str | None, force: bool, kind: str) -> Outcome:
    rows = sangkat_rows(data)
    problems = source_problems(rows)
    if problems:
        raise Refused("the file does not match the expected totals: " + "; ".join(problems))
    checksum = bundles.sha256_of(path)
    manifest = data.get("manifest", {})
    label = _label(data)

    with conn.transaction(), conn.cursor() as cur:
        action, existing = _decide(cur, data, checksum, force, kind)
        if action == "skip":
            return Outcome("skipped")

        source_id = _upsert_source(cur, licence)
        metadata = {
            "manifest": manifest,
            "populationCalculation": {
                "source": manifest.get("population", {}).get("source"),
                "year": rows[0]["population_year"],
                "method": "sum of WorldPop cells weighted by the share of each cell inside the sangkat",
                "total": sum(r["population"] for r in rows),
                "class": "calculated from open data",
                "derivedFrom": population_source_version(cur),
            },
            "coverageRule": {
                "High": "at least 30 mapped places and at least 10 per km2",
                "Medium": "at least 10 mapped places or at least 3 per km2",
                "Low": "anything less, including zero",
            },
            "loader": "data/pipeline/load_sangkats.py",
        }
        cur.execute(
            """INSERT INTO dataset_versions
                 (data_source_id, dataset_name, version_label, data_mode, source_url, license_name, geographic_coverage,
                  retrieved_at, file_format, storage_uri, checksum_sha256, limitations, metadata)
               VALUES (%(source_id)s, %(name)s, %(label)s, 'bundled'::"DataMode", %(url)s, %(licence)s, %(coverage)s,
                       %(retrieved)s, 'geojson', %(uri)s, %(checksum)s, %(limitations)s, %(metadata)s)
               ON CONFLICT (data_source_id, dataset_name, version_label)
               DO UPDATE SET checksum_sha256 = EXCLUDED.checksum_sha256, limitations = EXCLUDED.limitations,
                             metadata = EXCLUDED.metadata,
                             license_name = COALESCE(EXCLUDED.license_name, dataset_versions.license_name)
               RETURNING id""",
            {
                "source_id": source_id,
                "name": DATASET_NAME,
                "label": label,
                "url": manifest.get("source_url") or SOURCE["website_url"],
                "licence": licence,
                "coverage": json.dumps({"area": "Phnom Penh, Cambodia", "level": "sangkat (admin level 3)"}),
                "retrieved": f"{label}T00:00:00Z" if label[:1].isdigit() else "2026-12-18T00:00:00Z",
                "uri": str(path.resolve().relative_to(root.resolve())).replace("\\", "/"),
                "checksum": checksum,
                "limitations": (manifest.get("limitations") or "") + EXTRA_LIMITATIONS,
                "metadata": json.dumps(metadata),
            },
        )
        version_id = str(cur.fetchone()[0])

        if force:
            cur.execute("DELETE FROM sangkats WHERE dataset_version_id = %s::uuid", (version_id,))

        cur.executemany(
            """INSERT INTO sangkats
                 (pcode, khan_code, name, name_km, nis_code, boundary, area_km2, population, population_year,
                  mapped_places, data_coverage, dataset_version_id)
               VALUES (%(pcode)s, %(khan_code)s, %(name)s, %(name_km)s, %(nis_code)s,
                       ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(%(geometry_json)s), 4326)),
                       %(area_km2)s, %(population)s, %(population_year)s, %(mapped_places)s, %(data_coverage)s, %(version)s::uuid)""",
            [{**r, "version": version_id} for r in rows],
        )
        results = run_checks(cur, version_id)
        if not all(ok for ok, _, _ in results):
            raise ChecksFailed(results)
        _record_job(cur, version_id, "sangkat_load", len(rows), {"file": str(path.name), "checksum": checksum, "forced": force})
        return Outcome("loaded", len(rows), results)

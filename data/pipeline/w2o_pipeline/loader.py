"""Loads the bundles into PostGIS. Prisma owns the schema: this module only inserts rows.

Every dataset gets a data_sources row, a dataset_versions row (with licence, retrieval date and checksum)
and an import_jobs row with counts. A dataset that already has a completed import is skipped unless force=True.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

import psycopg

from . import bundles

OSM = {
    "name": "OpenStreetMap contributors",
    "description": "Crowd-sourced map data, retrieved through the Overpass API.",
    "website_url": "https://www.openstreetmap.org",
    "attribution_text": "(c) OpenStreetMap contributors",
    "license_name": "ODbL 1.0",
    "license_url": "https://opendatacommons.org/licenses/odbl/1-0/",
}
WORLDPOP = {
    "name": "WorldPop",
    "description": "Gridded population estimates from the WorldPop project (University of Southampton).",
    "website_url": "https://www.worldpop.org",
    "attribution_text": "WorldPop (www.worldpop.org)",
    "license_name": "CC BY 4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
}


@dataclass
class Result:
    dataset: str
    status: str
    inserted: int = 0
    expected: int | None = None

    @property
    def ok(self) -> bool:
        if self.status == "skipped" or self.expected in (None, 0):
            return True
        return abs(self.inserted - self.expected) / self.expected <= 0.01


def _upsert_source(cur: psycopg.Cursor, source: dict[str, str]) -> str:
    cur.execute(
        """INSERT INTO data_sources (name, description, website_url, attribution_text, license_name, license_url)
           VALUES (%(name)s, %(description)s, %(website_url)s, %(attribution_text)s, %(license_name)s, %(license_url)s)
           ON CONFLICT (name) DO UPDATE SET license_name = EXCLUDED.license_name
           RETURNING id""",
        source,
    )
    return cur.fetchone()[0]


def _upsert_version(cur: psycopg.Cursor, source_id: str, **v: Any) -> str:
    cur.execute(
        """INSERT INTO dataset_versions
             (data_source_id, dataset_name, version_label, data_mode, source_url, license_name, license_url,
              geographic_coverage, reference_year, retrieved_at, file_format, storage_uri, checksum_sha256,
              limitations, metadata)
           VALUES (%(source_id)s, %(dataset_name)s, %(version_label)s, 'bundled'::"DataMode", %(source_url)s,
                   %(license_name)s, %(license_url)s, %(coverage)s, %(reference_year)s, %(retrieved_at)s,
                   'json', %(storage_uri)s, %(checksum)s, %(limitations)s, %(metadata)s)
           ON CONFLICT (data_source_id, dataset_name, version_label)
           DO UPDATE SET checksum_sha256 = EXCLUDED.checksum_sha256, limitations = EXCLUDED.limitations,
                         metadata = EXCLUDED.metadata
           RETURNING id""",
        {"source_id": source_id, **v},
    )
    return cur.fetchone()[0]


def _already_loaded(cur: psycopg.Cursor, version_id: str) -> bool:
    cur.execute(
        """SELECT 1 FROM import_jobs WHERE dataset_version_id = %s AND status = 'completed'::"ImportJobStatus" LIMIT 1""",
        (version_id,),
    )
    return cur.fetchone() is not None


def _record_job(cur: psycopg.Cursor, version_id: str, job_type: str, inserted: int, meta: dict[str, Any]) -> None:
    cur.execute(
        """INSERT INTO import_jobs (dataset_version_id, job_type, status, started_at, completed_at,
                                     records_processed, records_inserted, metadata)
           VALUES (%s, %s, 'completed'::"ImportJobStatus", now(), now(), %s, %s, %s)""",
        (version_id, job_type, inserted, inserted, json.dumps(meta)),
    )


def _load(conn: psycopg.Connection, *, name: str, source: dict[str, str], force: bool, version: dict[str, Any],
          clear: Callable[[psycopg.Cursor, str], None], insert: Callable[[psycopg.Cursor, str], int],
          expected: int) -> Result:
    with conn.transaction(), conn.cursor() as cur:
        source_id = _upsert_source(cur, source)
        version_id = _upsert_version(cur, source_id, **version)
        if _already_loaded(cur, version_id) and not force:
            return Result(name, "skipped", expected=expected)
        clear(cur, version_id)
        inserted = insert(cur, version_id)
        _record_job(cur, version_id, "bundle_load", inserted, {"file": version["storage_uri"], "checksum": version["checksum"]})
        return Result(name, "loaded", inserted, expected)


def _version(path: Path, root: Path, *, dataset_name: str, label: str, manifest: dict[str, Any],
             source_url: str, metadata: dict[str, Any] | None = None, year: int | None = None) -> dict[str, Any]:
    return {
        "dataset_name": dataset_name,
        "version_label": label,
        "source_url": source_url,
        "license_name": manifest.get("licence"),
        "license_url": None,
        "coverage": json.dumps({"area": "Phnom Penh, Cambodia"}),
        "reference_year": year,
        "retrieved_at": f"{manifest['retrieved']}T00:00:00Z" if manifest.get("retrieved") else "2026-11-24T00:00:00Z",
        "storage_uri": str(path.relative_to(root)).replace("\\", "/"),
        "checksum": bundles.sha256_of(path),
        "limitations": manifest.get("limitations"),
        "metadata": json.dumps({k: v for k, v in manifest.items() if k not in ("limitations", "subs", "khans", "counts")} | (metadata or {})),
    }


def load_all(conn: psycopg.Connection, bundle_dir: Path, root: Path, force: bool = False) -> list[Result]:
    results = []
    taxonomy = bundles.read_bundle(bundle_dir / "taxonomy.json")

    places_path = bundle_dir / "places.json"
    places = bundles.read_bundle(places_path)
    pm = places["manifest"]

    def clear_pois(cur, vid):
        cur.execute("DELETE FROM points_of_interest WHERE dataset_version_id = %s", (vid,))

    def insert_pois(cur, vid):
        rows = [
            (vid, r["element_type"], r["element_id"], r["name"], r["category"], r["subcategory"], r["lng"], r["lat"])
            for r in bundles.poi_rows(places, taxonomy)
        ]
        cur.executemany(
            """INSERT INTO points_of_interest
                 (dataset_version_id, source_element_type, source_element_id, name, category, subcategory, location)
               VALUES (%s, %s::"ElementType", %s, %s, %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography)
               ON CONFLICT (dataset_version_id, source_element_type, source_element_id) DO NOTHING""",
            rows,
        )
        cur.execute("SELECT count(*) FROM points_of_interest WHERE dataset_version_id = %s", (vid,))
        return cur.fetchone()[0]

    results.append(_load(
        conn, name="places", source=OSM, force=force, clear=clear_pois, insert=insert_pois, expected=pm["total"],
        version=_version(places_path, root, dataset_name="places", label=pm["retrieved"], manifest=pm,
                         source_url="https://overpass-api.de/api/interpreter",
                         metadata={"taxonomy": taxonomy, "counts": pm["counts"]}),
    ))

    khans_path = bundle_dir / "khans.json"
    khans = bundles.read_bundle(khans_path)
    km = khans["manifest"]

    def clear_areas(cur, vid):
        cur.execute("DELETE FROM geographic_areas WHERE source_dataset_version_id = %s", (vid,))

    def insert_areas(cur, vid):
        cur.execute(
            """INSERT INTO geographic_areas (name, area_type, code, source_dataset_version_id)
               SELECT 'Phnom Penh', 'city'::"AreaType", 'phnom_penh', %s
               WHERE NOT EXISTS (SELECT 1 FROM geographic_areas WHERE code = 'phnom_penh' AND area_type = 'city'::"AreaType")""",
            (vid,),
        )
        cur.execute("SELECT id FROM geographic_areas WHERE code = 'phnom_penh' AND area_type = 'city'::\"AreaType\"")
        city_id = cur.fetchone()[0]
        for r in bundles.khan_rows(khans):
            cur.execute(
                """INSERT INTO geographic_areas (parent_area_id, name, area_type, code, boundary, source_dataset_version_id)
                   VALUES (%s, %s, 'district'::"AreaType", %s,
                           ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326)), %s)""",
                (city_id, r["name"], r["code"], r["geometry_json"], vid),
            )
        cur.execute("SELECT count(*) FROM geographic_areas WHERE source_dataset_version_id = %s AND area_type = 'district'::\"AreaType\"", (vid,))
        return cur.fetchone()[0]

    results.append(_load(
        conn, name="khan_boundaries", source=OSM, force=force, clear=clear_areas, insert=insert_areas,
        expected=len(khans["features"]),
        version=_version(khans_path, root, dataset_name="khan_boundaries", label=km["retrieved"], manifest=km,
                         source_url="https://overpass-api.de/api/interpreter"),
    ))

    roads_path = bundle_dir / "roads.json"
    roads = bundles.read_bundle(roads_path)
    rm = roads["manifest"]

    def clear_roads(cur, vid):
        cur.execute("DELETE FROM road_segments WHERE dataset_version_id = %s", (vid,))

    def insert_roads(cur, vid):
        rows = [
            (vid, r["element_id"], r["name"], r["road_type"], r["wkt"], json.dumps({"bundleOrdinal": r["ordinal"], "osmIdRetained": False}))
            for r in bundles.road_rows(roads)
        ]
        cur.executemany(
            """INSERT INTO road_segments
                 (dataset_version_id, source_element_type, source_element_id, name, road_type, geometry, source_tags)
               VALUES (%s, 'way'::"ElementType", %s, %s, %s, ST_GeomFromText(%s, 4326), %s)
               ON CONFLICT (dataset_version_id, source_element_type, source_element_id) DO NOTHING""",
            rows,
        )
        cur.execute("SELECT count(*) FROM road_segments WHERE dataset_version_id = %s", (vid,))
        return cur.fetchone()[0]

    results.append(_load(
        conn, name="major_roads", source=OSM, force=force, clear=clear_roads, insert=insert_roads, expected=rm["ways"],
        version=_version(roads_path, root, dataset_name="major_roads", label=rm["retrieved"], manifest=rm,
                         source_url="https://overpass-api.de/api/interpreter",
                         metadata={"idNote": "OSM way ids were not kept in the bundle; source_element_id is a negative ordinal."}),
    ))

    pop_path = bundle_dir / "popgrid.json"
    pop = bundles.read_bundle(pop_path)
    gm = pop["manifest"]

    def clear_cells(cur, vid):
        cur.execute("DELETE FROM population_grid_cells WHERE dataset_version_id = %s", (vid,))

    def insert_cells(cur, vid):
        rows = [
            (vid, r["cell_identifier"], r["population"], gm["reference_year"], r["x0"], r["y0"], r["x1"], r["y1"])
            for r in bundles.population_rows(pop)
        ]
        cur.executemany(
            """INSERT INTO population_grid_cells
                 (dataset_version_id, cell_identifier, population_estimate, reference_year, geometry)
               VALUES (%s, %s, %s, %s, ST_MakeEnvelope(%s, %s, %s, %s, 4326))
               ON CONFLICT (dataset_version_id, cell_identifier) DO NOTHING""",
            rows,
        )
        cur.execute("SELECT count(*) FROM population_grid_cells WHERE dataset_version_id = %s", (vid,))
        return cur.fetchone()[0]

    results.append(_load(
        conn, name="population_grid_2020", source=WORLDPOP, force=force, clear=clear_cells, insert=insert_cells,
        expected=len(pop["cells"]),
        version=_version(pop_path, root, dataset_name="population_grid_2020", label="2020-100m", manifest=gm,
                         source_url="https://www.worldpop.org", year=gm["reference_year"],
                         metadata={"origin": pop["origin"], "stepDegrees": pop["step"], "cols": pop["cols"], "rows": pop["rows"],
                                   "absentCellsMeaning": "below 0.5 people or no data; never a measured zero"}),
    ))
    return results

"""Water bodies from OpenStreetMap, used to drop candidate cells that sit on a river or lake.

fetch() asks the Overpass API once and keeps the raw answer in cache/water.json. parse() turns the answer into
features made of closed rings. load() inserts them: PostGIS builds the polygons (ST_BuildArea) so holes and
multi-part relations come out right without a geometry library in Python. Prisma owns the schema.
"""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import psycopg

from . import bundles
from .loader import OSM, _already_loaded, _record_job, _upsert_source, _upsert_version

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
OVERPASS_MIRRORS = (
    OVERPASS_URL,
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
)
USER_AGENT = "where2open-pipeline/0.1"
DATASET_NAME = "osm_water"
LABEL = "overpass"
BBOX = (11.40, 104.70, 11.75, 105.10)  # south, west, north, east: Phnom Penh and its river banks
CACHE_FILE = Path(__file__).resolve().parents[1] / "cache" / "water.json"

LIMITATIONS = (
    "OpenStreetMap water polygons (natural=water, waterway=riverbank). Small ponds, flooded paddies and seasonal "
    "water may be missing or may be mapped as land, and the Mekong, Bassac and Tonle Sap banks change with the "
    "season. Used only to drop candidate cells; it does not measure flood risk."
)


@dataclass
class WaterFeature:
    element_type: str
    element_id: int
    name: str | None
    water_type: str | None
    rings: list[list[tuple[float, float]]] = field(default_factory=list)


def build_query(bbox: tuple[float, float, float, float] = BBOX) -> str:
    s, w, n, e = bbox
    box = f"({s},{w},{n},{e})"
    return (
        "[out:json][timeout:180];("
        f'way["natural"="water"]{box};relation["natural"="water"]{box};'
        f'way["waterway"="riverbank"]{box};relation["waterway"="riverbank"]{box};'
        ");out geom;"
    )


def fetch(bbox: tuple[float, float, float, float] = BBOX, timeout: int = 240, attempts: int = 3) -> dict[str, Any]:
    """Tries each public Overpass server in turn; they are busy at times and answer 429, 502 or 504."""
    data = urllib.parse.urlencode({"data": build_query(bbox)}).encode()
    errors: list[str] = []
    for round_ in range(attempts):
        for url in OVERPASS_MIRRORS:
            request = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT})
            try:
                with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310 (fixed https URLs)
                    return json.loads(response.read().decode("utf-8"))
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
                errors.append(f"{url}: {e}")
        time.sleep(10 * (round_ + 1))
    raise RuntimeError("Overpass did not answer: " + "; ".join(errors[-3:]))


def _coords(geometry: list[dict[str, float]]) -> list[tuple[float, float]]:
    return [(round(p["lon"], 7), round(p["lat"], 7)) for p in geometry]


def parse(data: dict[str, Any]) -> list[WaterFeature]:
    features: list[WaterFeature] = []
    for el in data.get("elements", []):
        tags = el.get("tags", {})
        water_type = tags.get("water") or tags.get("natural") or tags.get("waterway")
        base = WaterFeature(el["type"], int(el["id"]), tags.get("name"), water_type)
        if el["type"] == "way" and el.get("geometry"):
            ring = _coords(el["geometry"])
            if len(ring) >= 4 and ring[0] == ring[-1]:
                base.rings = [ring]
        elif el["type"] == "relation":
            parts = [_coords(m["geometry"]) for m in el.get("members", []) if m.get("type") == "way" and m.get("geometry")]
            base.rings = [p for p in parts if len(p) >= 2]
        if base.rings:
            features.append(base)
    return features


def to_wkt(line: list[tuple[float, float]]) -> str:
    return "LINESTRING(" + ",".join(f"{x} {y}" for x, y in line) + ")"


def load(conn: psycopg.Connection, features: list[WaterFeature], raw_path: Path, force: bool = False) -> tuple[str, int]:
    version = {
        "dataset_name": DATASET_NAME,
        "version_label": LABEL,
        "source_url": OVERPASS_URL,
        "license_name": OSM["license_name"],
        "license_url": OSM["license_url"],
        "coverage": json.dumps({"area": "Phnom Penh, Cambodia", "bbox": list(BBOX)}),
        "reference_year": None,
        "retrieved_at": _retrieved_at(raw_path),
        "storage_uri": "data/pipeline/cache/water.json",
        "checksum": bundles.sha256_of(raw_path),
        "limitations": LIMITATIONS,
        "metadata": json.dumps({"query": build_query(), "features": len(features)}),
    }
    with conn.transaction(), conn.cursor() as cur:
        source_id = _upsert_source(cur, OSM)
        version_id = _upsert_version(cur, source_id, **version)
        if _already_loaded(cur, version_id) and not force:
            return "skipped", 0
        cur.execute("DELETE FROM water_bodies WHERE dataset_version_id = %s", (version_id,))
        statement = """INSERT INTO water_bodies (dataset_version_id, source_element_type, source_element_id, name, water_type, geometry)
                   SELECT %(v)s, %(t)s::"ElementType", %(i)s, %(n)s, %(w)s, ST_Multi(ST_CollectionExtract(ST_MakeValid(g), 3))
                     FROM (SELECT ST_BuildArea(ST_Collect(ARRAY(SELECT ST_GeomFromText(x, 4326) FROM unnest(%(rings)s::text[]) AS x))) AS g) b
                    WHERE g IS NOT NULL AND NOT ST_IsEmpty(g) AND NOT ST_IsEmpty(ST_CollectionExtract(ST_MakeValid(g), 3))
                   ON CONFLICT (dataset_version_id, source_element_type, source_element_id) DO NOTHING"""
        # executemany runs in pipeline mode: one network round trip per batch instead of one per row.
        cur.executemany(
            statement,
            [
                {"v": version_id, "t": f.element_type, "i": f.element_id, "n": f.name, "w": f.water_type,
                 "rings": [to_wkt(r) for r in f.rings]}
                for f in features
            ],
        )
        inserted = cur.rowcount
        _record_job(cur, version_id, "water_load", inserted, {"features": len(features), "checksum": version["checksum"]})
        return "loaded", inserted


def _retrieved_at(path: Path) -> str:
    from datetime import datetime, timezone

    return datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

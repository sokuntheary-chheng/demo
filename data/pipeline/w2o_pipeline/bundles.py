"""Pure transforms from the open-data bundles (data/pipeline/bundles) to database rows. No I/O except reading files."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any, Iterator

ELEMENT_TYPES = {"n": "node", "w": "way", "r": "relation"}


def read_bundle(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def parse_osm_key(key: str) -> tuple[str, int]:
    """'n5400759421' -> ('node', 5400759421)."""
    kind = ELEMENT_TYPES.get(key[:1])
    if kind is None or not key[1:].isdigit():
        raise ValueError(f"Not an OSM element key: {key!r}")
    return kind, int(key[1:])


def poi_rows(bundle: dict[str, Any], taxonomy: dict[str, Any]) -> Iterator[dict[str, Any]]:
    """Yield one dict per place. Row layout in the bundle: [lat, lng, subIndex, khanIndex, name]."""
    subs: list[str] = bundle["manifest"]["subs"]
    category_of = {s["id"]: s["cat"] for s in taxonomy["subs"]}
    if len(bundle["osm"]) != len(bundle["rows"]):
        raise ValueError("places bundle: osm ids and rows differ in length")
    for key, (lat, lng, sub_index, _khan_index, name) in zip(bundle["osm"], bundle["rows"]):
        element_type, element_id = parse_osm_key(key)
        sub = subs[sub_index]
        yield {
            "element_type": element_type,
            "element_id": element_id,
            "name": name or None,
            "category": category_of[sub],
            "subcategory": sub,
            "lng": lng,
            "lat": lat,
        }


def khan_rows(bundle: dict[str, Any]) -> Iterator[dict[str, Any]]:
    for feature in bundle["features"]:
        props = feature["properties"]
        yield {"code": props["id"], "name": props["name"], "geometry_json": json.dumps(feature["geometry"])}


def road_rows(bundle: dict[str, Any]) -> Iterator[dict[str, Any]]:
    """The bundle keeps no OSM way ids, so each road gets a negative ordinal id (never a real OSM id)."""
    classes: list[str] = bundle["manifest"]["classes"]
    for ordinal, (class_index, name, coords) in enumerate(bundle["ways"]):
        yield {
            "element_id": -(ordinal + 1),
            "name": name or None,
            "road_type": classes[class_index],
            "wkt": linestring_wkt(coords),
            "ordinal": ordinal,
        }


def linestring_wkt(coords: list[list[float]]) -> str:
    if len(coords) < 2:
        raise ValueError("a line needs at least two points")
    return "LINESTRING(" + ", ".join(f"{x} {y}" for x, y in coords) + ")"


def population_rows(bundle: dict[str, Any]) -> Iterator[dict[str, Any]]:
    """Cells are [col, row, people]; origin is [west_lng, south_lat]; cells are step degrees square."""
    west, south = bundle["origin"]
    step = bundle["step"]
    for col, row, people in bundle["cells"]:
        x0 = round(west + col * step, 6)
        y0 = round(south + row * step, 6)
        yield {
            "cell_identifier": f"r{row}c{col}",
            "population": people,
            "x0": x0,
            "y0": y0,
            "x1": round(x0 + step, 6),
            "y1": round(y0 + step, 6),
        }

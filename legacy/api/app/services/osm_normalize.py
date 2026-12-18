"""OSM element normalization, categorization, validation, and deduplication.

Every source (live fetch, disk cache, bundled snapshot) flows through these
functions before any database insert — the "one unified normalization →
validation" half of DATA_STRATEGY.md §1.1 item 6 (scoring is the other half,
Phase 4).

Category vocabulary matches the seeded demo POI categories so real and
synthetic records remain comparable downstream:
cafe | restaurant | school | marketplace | shopping_center | office | parking.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Iterable

# ---------------------------------------------------------------------------
# Query construction (the area is embedded in every query — it is part of the
# cache key by construction).
# ---------------------------------------------------------------------------

# Generous Phnom Penh envelope used for coordinate validation (lon_min, lat_min,
# lon_max, lat_max). Wider than the analysis bbox to tolerate boundary ways.
PP_ENVELOPE = (104.70, 11.45, 105.10, 11.75)

_POI_AMENITIES = "cafe|restaurant|fast_food|school|university|college|kindergarten|marketplace|coworking_space"
_POI_SHOPS = "mall|supermarket|department_store"


def build_poi_query(bbox: tuple[float, float, float, float]) -> str:
    """POI query for (lon_min, lat_min, lon_max, lat_max)."""
    s, w, n, e = bbox[1], bbox[0], bbox[3], bbox[2]
    b = f"({s},{w},{n},{e})"
    return (
        "[out:json][timeout:90];\n"
        "(\n"
        f'  node["amenity"~"^({_POI_AMENITIES})$"]{b};\n'
        f'  way["amenity"~"^({_POI_AMENITIES})$"]{b};\n'
        f'  node["office"]{b};\n'
        f'  way["office"]{b};\n'
        f'  node["shop"~"^({_POI_SHOPS})$"]{b};\n'
        f'  way["shop"~"^({_POI_SHOPS})$"]{b};\n'
        ");\n"
        "out body meta center;"
    )


def build_road_query(bbox: tuple[float, float, float, float]) -> str:
    """Road network query. Service roads, tracks, and paths are intentionally
    excluded to keep the bundled snapshot proportionate; documented as a
    coverage limitation, not as complete street geometry."""
    s, w, n, e = bbox[1], bbox[0], bbox[3], bbox[2]
    b = f"({s},{w},{n},{e})"
    return (
        "[out:json][timeout:90];\n"
        f'way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street)$"]{b};\n'
        "out body meta geom;"
    )


def build_boundary_query(bbox: tuple[float, float, float, float]) -> str:
    """Administrative boundary relations (municipality + districts)."""
    s, w, n, e = bbox[1], bbox[0], bbox[3], bbox[2]
    b = f"({s},{w},{n},{e})"
    return (
        "[out:json][timeout:90];\n"
        f'relation["boundary"="administrative"]["admin_level"~"^(4|6)$"]{b};\n'
        "out body meta geom;"
    )


# ---------------------------------------------------------------------------
# Categorization
# ---------------------------------------------------------------------------

_AMENITY_CATEGORY = {
    "cafe": "cafe",
    "restaurant": "restaurant",
    "fast_food": "restaurant",
    "school": "school",
    "university": "school",
    "college": "school",
    "kindergarten": "school",
    "marketplace": "marketplace",
    "coworking_space": "office",
}
_SHOP_CATEGORY = {
    "mall": "shopping_center",
    "supermarket": "shopping_center",
    "department_store": "shopping_center",
}


def categorize(tags: dict[str, Any]) -> tuple[str, str | None] | None:
    """Map OSM tags to (category, subcategory). None = not a POI we track."""
    amenity = tags.get("amenity")
    if isinstance(amenity, str) and amenity in _AMENITY_CATEGORY:
        return _AMENITY_CATEGORY[amenity], amenity
    office = tags.get("office")
    if isinstance(office, str) and office:
        return "office", office
    if amenity == "office":  # some mappers misuse amenity=office
        return "office", None
    shop = tags.get("shop")
    if isinstance(shop, str) and shop in _SHOP_CATEGORY:
        return _SHOP_CATEGORY[shop], shop
    return None


# ---------------------------------------------------------------------------
# Records + statistics
# ---------------------------------------------------------------------------


@dataclass
class PoiRecord:
    source_element_type: str
    source_element_id: int
    name: str | None
    category: str
    subcategory: str | None
    lat: float
    lon: float
    tags: dict[str, Any]
    address: str | None = None
    source_updated_at: datetime | None = None


@dataclass
class RoadRecord:
    source_element_type: str
    source_element_id: int
    name: str | None
    road_type: str
    coordinates: list[tuple[float, float]]  # [(lon, lat), ...]
    tags: dict[str, Any]
    source_updated_at: datetime | None = None


@dataclass
class NormalizeStats:
    raw: int = 0
    kept: int = 0
    deduplicated: int = 0
    unmapped_category: int = 0
    invalid: int = 0
    unnamed: int = 0
    reasons: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        return {
            "raw": self.raw,
            "kept": self.kept,
            "deduplicated": self.deduplicated,
            "unmapped_category": self.unmapped_category,
            "invalid": self.invalid,
            "unnamed": self.unnamed,
            "reasons": self.reasons[:20],
        }


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_NAME_STRIP = re.compile(r"[^a-z0-9]+")


def normalize_name(name: str) -> str:
    return _NAME_STRIP.sub("", name.casefold())


def _in_envelope(lon: float, lat: float, pad: float = 0.0) -> bool:
    w, s, e, n = PP_ENVELOPE
    return (w - pad) <= lon <= (e + pad) and (s - pad) <= lat <= (n + pad)


def _parse_timestamp(element: dict[str, Any]) -> datetime | None:
    ts = element.get("timestamp")
    if isinstance(ts, str):
        try:
            return datetime.fromisoformat(ts.replace("Z", "+00:00"))
        except ValueError:
            return None
    return None


def _address(tags: dict[str, Any]) -> str | None:
    if tags.get("addr:full"):
        return str(tags["addr:full"])
    parts = []
    if tags.get("addr:street"):
        parts.append(str(tags["addr:street"]))
    if tags.get("addr:housenumber"):
        parts.append(str(tags["addr:housenumber"]))
    if parts:
        return " ".join(parts)
    if tags.get("addr:place"):
        return str(tags["addr:place"])
    return None


def _center_of(element: dict[str, Any]) -> tuple[float, float] | None:
    if element.get("type") == "node":
        lat, lon = element.get("lat"), element.get("lon")
    else:
        center = element.get("center") or {}
        lat, lon = center.get("lat"), center.get("lon")
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
        return None
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        return None
    return float(lat), float(lon)


# ---------------------------------------------------------------------------
# Normalization entry points
# ---------------------------------------------------------------------------


def normalize_pois(elements: Iterable[dict[str, Any]]) -> tuple[list[PoiRecord], NormalizeStats]:
    """Normalize + validate + deduplicate raw Overpass elements into POI records.

    Deduplication rules:
    1. Source identity (type, id) — Overpass cannot repeat these, guarded anyway.
    2. Cross-element duplicates: same category + same normalized name within
       ~50 m (OSM occasionally maps the same business as node and as way).
       First occurrence wins; count recorded.
    """
    stats = NormalizeStats()
    records: list[PoiRecord] = []
    seen_ids: set[tuple[str, int]] = set()
    by_name: dict[tuple[str, str], list[tuple[float, float]]] = {}

    for el in elements:
        stats.raw += 1
        etype = el.get("type")
        eid = el.get("id")
        if etype not in ("node", "way", "relation") or not isinstance(eid, int):
            stats.invalid += 1
            stats.reasons.append(f"bad identity: {etype}/{eid}")
            continue
        if (etype, eid) in seen_ids:
            stats.deduplicated += 1
            continue

        tags = el.get("tags") or {}
        if not isinstance(tags, dict):
            tags = {}
        mapped = categorize(tags)
        if mapped is None:
            stats.unmapped_category += 1
            continue
        category, subcategory = mapped

        center = _center_of(el)
        if center is None:
            stats.invalid += 1
            stats.reasons.append(f"no center: {etype}/{eid}")
            continue
        lat, lon = center
        if not _in_envelope(lon, lat, pad=0.05):
            stats.invalid += 1
            stats.reasons.append(f"outside Phnom Penh envelope: {etype}/{eid} ({lat:.5f},{lon:.5f})")
            continue

        name = tags.get("name")
        name = str(name).strip() if name else None

        if name:
            key = (category, normalize_name(name))
            near = any(abs(lat - olat) <= 0.0005 and abs(lon - olon) <= 0.0005 for olat, olon in by_name.get(key, []))
            if near:
                stats.deduplicated += 1
                continue
            by_name.setdefault(key, []).append((lat, lon))
        else:
            stats.unnamed += 1

        seen_ids.add((etype, eid))
        records.append(
            PoiRecord(
                source_element_type=etype,
                source_element_id=eid,
                name=name,
                category=category,
                subcategory=subcategory,
                lat=lat,
                lon=lon,
                tags=tags,
                address=_address(tags),
                source_updated_at=_parse_timestamp(el),
            )
        )

    stats.kept = len(records)
    return records, stats


def normalize_roads(elements: Iterable[dict[str, Any]]) -> tuple[list[RoadRecord], NormalizeStats]:
    """Normalize highway ways into road records with validated LineStrings."""
    stats = NormalizeStats()
    records: list[RoadRecord] = []
    seen_ids: set[tuple[str, int]] = set()

    for el in elements:
        stats.raw += 1
        etype, eid = el.get("type"), el.get("id")
        if etype not in ("way", "relation") or not isinstance(eid, int):
            stats.invalid += 1
            stats.reasons.append(f"bad identity: {etype}/{eid}")
            continue
        if (etype, eid) in seen_ids:
            stats.deduplicated += 1
            continue

        tags = el.get("tags") or {}
        if not isinstance(tags, dict):
            tags = {}
        highway = tags.get("highway")
        if not isinstance(highway, str) or not highway:
            stats.unmapped_category += 1
            continue

        geometry = el.get("geometry") or []
        coords: list[tuple[float, float]] = []
        for pt in geometry:
            lat, lon = pt.get("lat"), pt.get("lon")
            if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
                continue
            if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
                continue
            if not _in_envelope(float(lon), float(lat), pad=0.1):
                continue
            coords.append((float(lon), float(lat)))

        if len(coords) < 2 or len(set(coords)) < 2:
            stats.invalid += 1
            stats.reasons.append(f"degenerate geometry: {etype}/{eid}")
            continue

        name = tags.get("name")
        name = str(name).strip() if name else None
        if not name:
            stats.unnamed += 1

        seen_ids.add((etype, eid))
        records.append(
            RoadRecord(
                source_element_type=etype,
                source_element_id=eid,
                name=name,
                road_type=highway,
                coordinates=coords,
                tags=tags,
                source_updated_at=_parse_timestamp(el),
            )
        )
        stats.kept += 1

    return records, stats

"""Administrative boundary assembly and validation.

Overpass `out geom` returns a relation's member ways as separate line strings;
this module assembles them into polygons (shapely linemerge + polygonize) and
applies explicit validation before any NULL boundary is replaced
(API_SPECIFICATION §14.1 / Phase 3 brief item 4).

Validation gates (all must pass, else the boundary is rejected and the
geographic_areas.boundary column stays NULL — we never store unverified
geometry):
  1. Assembly yields a non-empty Polygon/MultiPolygon.
  2. Geometry is valid (shapely); self-intersections may be repaired with
     make_valid, and the repair is recorded — silent repair is not allowed.
  3. Area is plausible (>= 0.5 km²) for an administrative unit.
  4. The geometry sits inside the Phnom Penh envelope.
  5. The relation has a name (needed for matching to seeded areas).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

from shapely.geometry import LineString, MultiLineString, MultiPolygon, Polygon, shape
from shapely.ops import linemerge, polygonize, unary_union
from shapely.validation import make_valid

from app.services.osm_normalize import PP_ENVELOPE, normalize_name

# Approximate km per degree at Phnom Penh's latitude (11.55°N).
_KM_PER_DEG_LAT = 111.32
_KM_PER_DEG_LON = 111.32 * math.cos(math.radians(11.55))
MIN_AREA_KM2 = 0.5


@dataclass
class BoundaryRecord:
    name: str
    admin_level: str
    source_element_id: int
    geometry: MultiPolygon
    area_km2: float
    repaired: bool = False
    member_ways: int = 0


@dataclass
class BoundaryStats:
    raw: int = 0
    assembled: int = 0
    rejected: int = 0
    repaired: int = 0
    reasons: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        return {
            "raw": self.raw,
            "assembled": self.assembled,
            "rejected": self.rejected,
            "repaired": self.repaired,
            "reasons": self.reasons[:20],
        }


def _lines_from_members(relation: dict[str, Any], roles: tuple[str, ...]) -> list[LineString]:
    lines: list[LineString] = []
    for member in relation.get("members") or []:
        if member.get("type") != "way":
            continue
        role = (member.get("role") or "").strip().lower()
        if role not in roles:
            continue
        geometry = member.get("geometry") or []
        coords = [
            (float(pt["lon"]), float(pt["lat"]))
            for pt in geometry
            if isinstance(pt.get("lon"), (int, float)) and isinstance(pt.get("lat"), (int, float))
        ]
        if len(coords) >= 2 and len(set(coords)) >= 2:
            lines.append(LineString(coords))
    return lines


def _assemble_rings(lines: list[LineString]) -> list[Polygon]:
    if not lines:
        return []
    merged = linemerge(MultiLineString(lines))
    return list(polygonize(merged))


def _to_multipolygon(geom: Any) -> MultiPolygon | None:
    if isinstance(geom, Polygon):
        return MultiPolygon([geom])
    if isinstance(geom, MultiPolygon):
        return geom
    if isinstance(geom, (list, tuple)):
        polys = [g for g in geom if isinstance(g, Polygon)]
        if polys:
            return MultiPolygon(polys)
    return None


def _area_km2(geom: Any) -> float:
    # Planar degree area scaled to km² — adequate for plausibility gating.
    return float(geom.area) * _KM_PER_DEG_LAT * _KM_PER_DEG_LON


def _in_envelope(geom: Any, pad: float = 0.05) -> bool:
    w, s, e, n = PP_ENVELOPE
    minx, miny, maxx, maxy = geom.bounds
    return minx >= w - pad and maxx <= e + pad and miny >= s - pad and maxy <= n + pad


def assemble_boundary(relation: dict[str, Any]) -> tuple[BoundaryRecord | None, str | None, bool]:
    """Assemble + validate one Overpass boundary relation.

    Returns (record, None, repaired) on success or (None, reject_reason, False).
    """
    tags = relation.get("tags") or {}
    name = tags.get("name")
    if not isinstance(name, str) or not name.strip():
        return None, "relation has no name", False

    admin_level = str(tags.get("admin_level") or "")
    rid = relation.get("id")
    if not isinstance(rid, int):
        return None, "relation has no id", False

    outer_lines = _lines_from_members(relation, roles=("outer", ""))
    if not outer_lines:
        # Some relations role every member as outer implicitly; retry with any way role.
        outer_lines = _lines_from_members(relation, roles=("outer", "", "inner", "boundary"))

    shells = _assemble_rings(outer_lines)
    if not shells:
        return None, f"no closed outer ring assembled ({len(outer_lines)} lines)", False

    shell = unary_union(shells)

    inner_lines = _lines_from_members(relation, roles=("inner",))
    holes = _assemble_rings(inner_lines) if inner_lines else []
    if holes:
        shell = shell.difference(unary_union(holes))

    repaired = False
    if not shell.is_valid:
        shell = make_valid(shell)
        repaired = True

    multi = _to_multipolygon(shell)
    if multi is None or multi.is_empty:
        return None, "assembly produced no polygonal geometry", repaired

    if not multi.is_valid:
        return None, "geometry still invalid after repair", repaired

    area = _area_km2(multi)
    if area < MIN_AREA_KM2:
        return None, f"area {area:.3f} km² below {MIN_AREA_KM2} km² threshold", repaired

    if not _in_envelope(multi):
        return None, "geometry outside Phnom Penh envelope", repaired

    return (
        BoundaryRecord(
            name=name.strip(),
            admin_level=admin_level,
            source_element_id=rid,
            geometry=multi,
            area_km2=area,
            repaired=repaired,
            member_ways=len(relation.get("members") or []),
        ),
        None,
        repaired,
    )


def normalize_boundaries(relations: list[dict[str, Any]]) -> tuple[list[BoundaryRecord], BoundaryStats]:
    stats = BoundaryStats()
    records: list[BoundaryRecord] = []
    seen: set[tuple[str, str]] = set()

    for relation in relations:
        stats.raw += 1
        record, reason, repaired = assemble_boundary(relation)
        if record is None:
            stats.rejected += 1
            stats.reasons.append(f"relation {relation.get('id')}: {reason}")
            continue
        key = (record.admin_level, normalize_name(record.name))
        if key in seen:
            stats.rejected += 1
            stats.reasons.append(f"relation {relation.get('id')}: duplicate name {record.name!r}")
            continue
        seen.add(key)
        if repaired:
            stats.repaired += 1
        stats.assembled += 1
        records.append(record)

    return records, stats


def match_area_name(area_name: str, boundaries: list[BoundaryRecord]) -> BoundaryRecord | None:
    """Match a seeded geographic area to an assembled boundary.

    Exact normalized-name match only (after alias normalization supplied by the
    caller). Unmatched areas keep NULL boundaries — we never guess.
    """
    target = normalize_name(area_name)
    for record in boundaries:
        if normalize_name(record.name) == target:
            return record
    return None

"""Read-only check of the data/pipeline/sangkats/ folder. It opens files, never writes, and identifies each file by its content.

Run: python3 -I scripts/validate_data2.py data/pipeline/sangkats
Exit code 0 when every check passes, 1 otherwise.
"""

from __future__ import annotations

import csv
import io
import json
import math
import sys
from pathlib import Path
from typing import Any

EXPECTED_POINTS = 1803
EXPECTED_OUTSIDE = 78
EXPECTED_POPULATION = 2585775
EXPECTED_SANGKATS = 105
BBOX = (104.6, 11.3, 105.2, 11.8)  # west, south, east, north
OK_CRS = {"urn:ogc:def:crs:OGC:1.3:CRS84", "urn:ogc:def:crs:EPSG::4326", "EPSG:4326"}

results: list[tuple[bool | None, str, str]] = []


def record(ok: bool | None, name: str, detail: str = "") -> None:
    results.append((ok, name, detail))


def classify(path: Path) -> tuple[str, Any]:
    """Returns (role, parsed content). The file name is ignored."""
    text = path.read_text(encoding="utf-8-sig")
    stripped = text.lstrip()
    if stripped.startswith("# "):
        return "readme", text
    if stripped.startswith("pcode,"):
        return "population_table", list(csv.DictReader(io.StringIO(text)))
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return "unknown", None
    if not isinstance(data, dict):
        return "unknown", data
    if "locations" in data and data["locations"] and "competitors_250m" in data["locations"][0]:
        return "competitor_analysis", data
    if "kept" in data and "categories" in data:
        return "quality_report", data
    features = data.get("features")
    if isinstance(features, list) and features:
        geometry = features[0].get("geometry", {}).get("type")
        props = features[0].get("properties", {})
        if geometry == "Point" and "sangkat_pcode" in props:
            return "locations", data
        if geometry == "Point":
            return "outside", data
        if geometry in ("Polygon", "MultiPolygon") and "pcode" in props and "population" in props:
            return "sangkat_merged", data
        if geometry in ("Polygon", "MultiPolygon") and "pcode" in props:
            return "sangkat_polygons", data
        if geometry in ("Polygon", "MultiPolygon") and "adm3_pcode" in props:
            return "sangkat_polygons_original", data
    return "unknown", data


def polygons(geometry: dict[str, Any]) -> list[list[list[list[float]]]]:
    if geometry["type"] == "Polygon":
        return [geometry["coordinates"]]
    return geometry["coordinates"]


def in_bbox(lng: float, lat: float) -> bool:
    return BBOX[0] <= lng <= BBOX[2] and BBOX[1] <= lat <= BBOX[3]


def main() -> int:
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else "data/pipeline/sangkats")
    if not folder.is_dir():
        print(f"Folder not found: {folder}")
        return 1

    found: dict[str, list[tuple[str, Any]]] = {}
    print("Files identified by content (the file name is not trusted):")
    for path in sorted(p for p in folder.iterdir() if p.is_file()):
        role, data = classify(path)
        found.setdefault(role, []).append((path.name, data))
        print(f"  {path.name:42s} -> {role}")
    print()

    needed = ["locations", "outside", "sangkat_polygons", "population_table", "competitor_analysis", "quality_report"]
    for role in needed:
        n = len(found.get(role, []))
        record(n == 1, f"File found for role '{role}'", f"{n} file(s)" + ("" if n != 1 else f": {found[role][0][0]}"))
    if any(len(found.get(r, [])) != 1 for r in needed):
        return report()

    locations = found["locations"][0][1]
    outside = found["outside"][0][1]
    sangkats = found["sangkat_polygons"][0][1]
    table = found["population_table"][0][1]
    competitors = found["competitor_analysis"][0][1]["locations"]
    quality = found["quality_report"][0][1]

    points = locations["features"]
    polys = sangkats["features"]
    pcodes = {f["properties"]["pcode"] for f in polys}

    missing = sorted({f["properties"]["sangkat_pcode"] for f in points} - pcodes)
    record(not missing, "Every sangkat_pcode in locations exists in the sangkat polygons", f"{len(missing)} missing {missing[:5]}")
    blank = sum(1 for f in points if not f["properties"].get("sangkat_pcode"))
    record(blank == 0, "No location has an empty sangkat_pcode", f"{blank} empty")

    khan_of = {f["properties"]["pcode"]: f["properties"]["khan_code"] for f in polys}
    khan_bad = sum(1 for f in points if khan_of.get(f["properties"]["sangkat_pcode"]) != f["properties"]["khan_code"])
    record(khan_bad == 0, "Location khan_code equals the khan_code of its sangkat", f"{khan_bad} differ")

    open_rings = 0
    short_rings = 0
    ring_total = 0
    for f in polys:
        for poly in polygons(f["geometry"]):
            for ring in poly:
                ring_total += 1
                if len(ring) < 4:
                    short_rings += 1
                if ring[0] != ring[-1]:
                    open_rings += 1
    record(open_rings == 0 and short_rings == 0, "All polygon rings are closed (first = last, at least 4 points)", f"{ring_total} rings, {open_rings} open, {short_rings} too short")

    bad_crs = [d.get("crs", {}).get("properties", {}).get("name") for d in (locations, outside, sangkats) if d.get("crs") and d["crs"].get("properties", {}).get("name") not in OK_CRS]
    record(not bad_crs, "No file declares a CRS other than WGS 84 (EPSG:4326 / CRS84)", f"{bad_crs}" if bad_crs else "none declared or all CRS84")

    out_points = [f for f in points if not in_bbox(*f["geometry"]["coordinates"][:2])]
    record(not out_points, "Every location point is inside the Phnom Penh bounding box", f"{len(out_points)} outside {BBOX}")
    nan = sum(1 for f in points + outside["features"] if not all(math.isfinite(c) for c in f["geometry"]["coordinates"][:2]))
    record(nan == 0, "All point coordinates are finite numbers", f"{nan} bad")
    swapped = sum(1 for f in points if f["geometry"]["coordinates"][0] < f["geometry"]["coordinates"][1])
    record(swapped == 0, "No point has longitude and latitude swapped", f"{swapped} swapped")
    out_vertices = sum(1 for f in polys for poly in polygons(f["geometry"]) for ring in poly for x, y, *_ in ring if not in_bbox(x, y))
    record(out_vertices == 0, "Every polygon vertex is inside the Phnom Penh bounding box", f"{out_vertices} outside")

    record(len(points) == EXPECTED_POINTS, f"Location count is {EXPECTED_POINTS:,}", f"{len(points):,}")
    record(len(points) == quality["kept"], "Location count equals the quality report 'kept'", f"{len(points):,} vs {quality['kept']:,}")
    record(len(competitors) == len(points), "Competitor analysis has one row per location", f"{len(competitors):,} vs {len(points):,}")
    record({c["osm_id"] for c in competitors} == {f["properties"]["osm_id"] for f in points}, "Competitor analysis osm_ids equal the location osm_ids")
    record(len(outside["features"]) == EXPECTED_OUTSIDE == quality["outside_phnom_penh"]["count"], f"Outside points are {EXPECTED_OUTSIDE} and match the report", f"{len(outside['features'])} vs {quality['outside_phnom_penh']['count']}")
    record(len(polys) == EXPECTED_SANGKATS, f"Sangkat polygon count is {EXPECTED_SANGKATS}", f"{len(polys)}")
    record({r["pcode"] for r in table} == pcodes, "Population table pcodes equal the polygon pcodes", f"{len(table)} rows vs {len(pcodes)} polygons")

    population = sum(int(r["population"]) for r in table)
    record(population == EXPECTED_POPULATION, f"Population total is {EXPECTED_POPULATION:,}", f"{population:,}")
    record(population == quality["population"]["total_in_sangkats"], "Population total equals the quality report", f"{population:,} vs {quality['population']['total_in_sangkats']:,}")
    mapped = sum(int(r["mapped_places"]) for r in table)
    record(mapped == len(points), "Sum of mapped_places equals the location count", f"{mapped:,} vs {len(points):,}")

    ids = [f["properties"]["osm_id"] for f in points]
    duplicates = len(ids) - len(set(ids))
    record(duplicates == 0, "No duplicate osm_id in locations", f"{duplicates} duplicates")
    shared = set(ids) & {f["properties"]["osm_id"] for f in outside["features"]}
    record(not shared, "No osm_id appears in both locations and outside points", f"{len(shared)} shared")

    if found.get("sangkat_merged"):
        name, merged = found["sangkat_merged"][0]
        merged_features = merged["features"]
        same = {f["properties"]["pcode"] for f in merged_features} == pcodes
        record(same, f"Merged file {name} has the same pcodes as the polygons", f"{len(merged_features)} features")
        merged_population = sum(f["properties"]["population"] for f in merged_features)
        record(merged_population == EXPECTED_POPULATION, "Merged file population total is correct", f"{merged_population:,}")
        merged_places = sum(f["properties"]["mapped_places"] for f in merged_features)
        record(merged_places == len(points), "Merged file mapped_places sums to the location count", f"{merged_places:,}")
        same_geometry = {f["properties"]["pcode"]: f["geometry"] for f in merged_features} == {f["properties"]["pcode"]: f["geometry"] for f in polys}
        record(same_geometry, "Merged file geometry is identical to the polygon file")
        merged_open = sum(1 for f in merged_features for poly in polygons(f["geometry"]) for ring in poly if ring[0] != ring[-1])
        record(merged_open == 0, "Merged file rings are all closed", f"{merged_open} open")

    null_road = sum(1 for f in points if f["properties"].get("road_distance_m") is None)
    record(None, "INFO road_distance_m is null (expected until roads are computed)", f"{null_road:,} of {len(points):,} null")
    return report()


def report() -> int:
    width = max(len(n) for _, n, _ in results)
    failed = 0
    for ok, name, detail in results:
        tag = "INFO" if ok is None else "PASS" if ok else "FAIL"
        failed += ok is False
        print(f"[{tag}] {name:{width}s}  {detail}")
    passed = sum(1 for ok, _, _ in results if ok)
    print(f"\n{passed} passed, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

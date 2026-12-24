"""Merges sangkat polygons, the population table and per-sangkat location counts into one GeoJSON.

Reads (by the repaired names, all in the folder given):
  updated_phnom_penh_sangkats.geojson   polygons, names, khan_code, nis_code
  population_data.csv                   population, density, mapped places, coverage (one row per pcode)
  cleaned_locations.json                points, used for the per-sangkat segment counts and a cross-check
Writes:
  sangkat_boundaries_for_database.geojson   (refuses to overwrite unless --force)

Run: python3 -I scripts/build_sangkat_geojson.py data/pipeline/sangkats [--force]
"""

from __future__ import annotations

import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

OUTPUT = "sangkat_boundaries_for_database.geojson"


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def number(value: str, kind: type) -> int | float | None:
    value = value.strip()
    return kind(value) if value else None


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    force = "--force" in sys.argv
    folder = Path(args[0] if args else "data/pipeline/sangkats")
    target = folder / OUTPUT
    if target.exists() and not force:
        print(f"STOP: {target} already exists. Re-run with --force to replace it.")
        return 1

    polygons = read_json(folder / "updated_phnom_penh_sangkats.geojson")
    locations = read_json(folder / "cleaned_locations.json")
    with (folder / "population_data.csv").open(encoding="utf-8", newline="") as fh:
        table = {row["pcode"]: row for row in csv.DictReader(fh)}

    segments: dict[str, Counter] = defaultdict(Counter)
    placed: Counter = Counter()
    for feature in locations["features"]:
        props = feature["properties"]
        placed[props["sangkat_pcode"]] += 1
        for segment in props.get("segment") or []:
            segments[props["sangkat_pcode"]][segment] += 1

    problems: list[str] = []
    features = []
    for feature in polygons["features"]:
        base = feature["properties"]
        pcode = base["pcode"]
        row = table.get(pcode)
        if row is None:
            problems.append(f"{pcode}: no row in population_data.csv")
            continue
        if int(row["mapped_places"]) != placed[pcode]:
            problems.append(f"{pcode}: mapped_places {row['mapped_places']} differs from {placed[pcode]} locations")
        if row["khan_code"] != base["khan_code"]:
            problems.append(f"{pcode}: khan_code differs between polygons ({base['khan_code']}) and table ({row['khan_code']})")
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "pcode": pcode,
                    "name": base["name"],
                    "name_km": base["name_km"],
                    "khan_code": base["khan_code"],
                    "nis_code": base["nis_code"] or None,
                    "area_km2": number(row["area_km2"], float),
                    "population": number(row["population"], int),
                    "population_density": number(row["population_density"], float),
                    "population_year": number(row["population_year"], int),
                    "population_source": row["population_source"],
                    "mapped_places": number(row["mapped_places"], int),
                    "places_per_km2": number(row["places_per_km2"], float),
                    "data_coverage": row["data_coverage"],
                    "segments": dict(sorted(segments[pcode].items())),
                },
                "geometry": feature["geometry"],
            }
        )
    extra = sorted(set(table) - {f["properties"]["pcode"] for f in polygons["features"]})
    problems += [f"{p}: in population_data.csv but has no polygon" for p in extra]
    if problems:
        print("STOP: the inputs disagree, nothing was written:")
        for line in problems[:20]:
            print("  " + line)
        return 1

    manifest = dict(polygons.get("manifest", {}))
    manifest["population"] = {
        "source": features[0]["properties"]["population_source"],
        "year": features[0]["properties"]["population_year"],
        "total": sum(f["properties"]["population"] for f in features),
        "classes": "population is a calculated value derived from open WorldPop data",
    }
    manifest["places"] = "mapped_places, places_per_km2 and segments come from cleaned_locations.json (OpenStreetMap, ODbL 1.0)"
    manifest["segments_note"] = "segments count places by inferred customer group; they are not measured visitors"
    manifest["licence_note"] = "boundary licence is not stated in the source file; confirm on the OCHA COD-AB (HDX) page before publishing"
    manifest["count"] = len(features)
    merged = {"type": "FeatureCollection", "name": "sangkat_boundaries_for_database", "manifest": manifest, "features": features}
    target.write_text(json.dumps(merged, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

    print(f"Wrote {target}: {len(features)} sangkats, population {manifest['population']['total']:,}, {sum(placed.values()):,} places counted")
    return 0


if __name__ == "__main__":
    sys.exit(main())

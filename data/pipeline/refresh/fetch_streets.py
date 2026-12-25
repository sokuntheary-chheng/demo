"""Fetch the Phnom Penh street network below tertiary (D-63) -> bundles/streets.json.

Adds residential, unclassified, living_street and pedestrian streets, and service roads except driveway,
parking_aisle and drive-through. These streets are for map display only: scoring keeps using major_roads.

    python fetch_streets.py                      # ask Overpass and write the bundle
    python fetch_streets.py --scratch FILE       # build the bundle from an earlier raw file instead (no network)
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time

import common

CLASSES = ["residential", "unclassified", "living_street", "pedestrian", "service"]
SMALL = "residential|unclassified|living_street|pedestrian"
EXCLUDED_SERVICE = "driveway|parking_aisle|drive-through"
LIMITATIONS = (
    "Street class and name are as tagged by OpenStreetMap contributors; small streets are mapped unevenly across the city. "
    "These streets are shown on the map only and are not used in any score."
)


def queries() -> list[str]:
    head = "[out:json][timeout:600];" + common.PP_AREA
    return [
        head + f'way["highway"~"^({SMALL})$"]["service"!~"^({EXCLUDED_SERVICE})$"](area.pp);out geom tags;',
        head + f'way["highway"="service"]["service"!~"^({EXCLUDED_SERVICE})$"](area.pp);out geom tags;',
    ]


def fetch_ways() -> tuple[list[dict], list[str]]:
    qs = queries()
    ways: list[dict] = []
    for i, q in enumerate(qs):
        if i:
            time.sleep(common.DELAY_S)
        for el in common.overpass(q, timeout=650).get("elements", []):
            tags = el.get("tags", {})
            pts = [[round(p["lon"], 5), round(p["lat"], 5)] for p in el.get("geometry", [])]
            if len(pts) >= 2:
                ways.append(
                    {
                        "osm_id": el["id"],
                        "class": tags.get("highway"),
                        "service": tags.get("service"),
                        "name": (tags.get("name:en") or tags.get("name") or "")[:60],
                        "coords": pts,
                    }
                )
    return ways, qs


def to_bundle(ways: list[dict], retrieved: str, retrieved_utc: str, qs: list[str]) -> dict:
    rows = []
    seen: set[int] = set()
    for w in ways:
        if w["class"] not in CLASSES or w["osm_id"] in seen or w.get("service") in EXCLUDED_SERVICE.split("|"):
            continue
        seen.add(w["osm_id"])
        rows.append([CLASSES.index(w["class"]), w["osm_id"], w["name"], w["coords"], w.get("service") or ""])
    return {
        "manifest": {
            "source": "OpenStreetMap contributors (Overpass API)",
            "licence": "ODbL 1.0",
            "attribution": "(c) OpenStreetMap contributors",
            "retrieved": retrieved,
            "retrievedUtc": retrieved_utc,
            "class": "open",
            "mode": "bundled",
            "classes": CLASSES,
            "ways": len(rows),
            "points": sum(len(r[3]) for r in rows),
            "queries": qs,
            "excludedService": EXCLUDED_SERVICE.split("|"),
            "scoringUse": "none: map display only (D-63)",
            "limitations": LIMITATIONS,
        },
        "ways": rows,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--scratch", help="build from a raw file written by an earlier fetch instead of asking Overpass")
    args = parser.parse_args()
    if args.scratch:
        with open(args.scratch, encoding="utf-8") as fh:
            raw = json.load(fh)
        m = raw["manifest"]
        bundle = to_bundle(raw["ways"], m["retrieved"], m["retrieved_utc"], m["queries"])
    else:
        ways, qs = fetch_ways()
        bundle = to_bundle(ways, common.TODAY, time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), qs)
    path = common.write_json("streets.json", bundle)
    print(f"{bundle['manifest']['ways']} ways, {bundle['manifest']['points']} points -> {path} ({os.path.getsize(path) / 1e6:.1f} MB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

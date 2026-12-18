"""Fetch the Phnom Penh road network (trunk..tertiary) -> open/roads.*

Used for the frozen Accessibility factor: distance to the nearest major road and
road length within a catchment. Residential streets are excluded to keep the file small.
Polylines are simplified and quantised to 5 decimals.
"""
from shapely.geometry import LineString

import common

CLASSES = ["motorway", "trunk", "primary", "secondary", "tertiary"]


def main():
    q = ("[out:json][timeout:300];" + common.PP_AREA +
         'way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"](area.pp);out geom tags;')
    data = common.overpass(q, timeout=400)
    segs = []
    total_pts = 0
    for el in data.get("elements", []):
        t = el.get("tags", {})
        cls = t.get("highway")
        pts = [(p["lon"], p["lat"]) for p in el.get("geometry", [])]
        if cls not in CLASSES or len(pts) < 2:
            continue
        line = LineString(pts).simplify(0.00005, preserve_topology=False)
        coords = [[round(x, 5), round(y, 5)] for x, y in line.coords]
        if len(coords) < 2:
            continue
        total_pts += len(coords)
        segs.append([CLASSES.index(cls), (t.get("name:en") or t.get("name") or "")[:40], coords])
    out = {
        "manifest": {
            "source": "OpenStreetMap contributors (Overpass API)", "licence": "ODbL 1.0",
            "attribution": "(c) OpenStreetMap contributors", "retrieved": common.TODAY,
            "class": "open", "mode": "bundled", "classes": CLASSES,
            "ways": len(segs), "points": total_pts,
            "limitations": ("Road class is as tagged by OSM contributors. Proximity to a major road is not "
                            "a traffic-volume measurement."),
        },
        "ways": segs,
    }
    common.write_json("roads.json", out)
    common.write_js("roads.js", "roads", out)
    print("ways", len(segs), "points", total_pts)


if __name__ == "__main__":
    main()

"""Fetch categorised, named OSM places for all of Phnom Penh -> open/places.*

Output rows: [lat, lng, sub_index, khan_index, name]
  sub_index  -> index into manifest.subs (taxonomy.json order)
  khan_index -> index into manifest.khans (open/khans.json order) or -1
OSM ids are kept in a parallel list (osm) so re-fetches can be diffed
(Area Development Watch needs stable ids).
"""
import json
import os
import sys
import time

from shapely.geometry import Point, shape
from shapely.prepared import prep
from shapely.strtree import STRtree

import common

FAMILIES = {
    "amenity": 'nwr["amenity"~"^(cafe|restaurant|food_court|fast_food|bar|pub|ice_cream|marketplace|'
               'coworking_space|bank|language_school|driving_school|training|music_school|tutoring|'
               'school|kindergarten|university|college|hospital|clinic|doctors|dentist|pharmacy|spa|'
               'cinema|theatre|nightclub|fuel|parking|bus_station)$"](area.pp);',
    "shop": 'nwr["shop"](area.pp);',
    "office": 'nwr["office"](area.pp);',
    "tourism_leisure_health": ('nwr["tourism"~"^(hotel|motel|guest_house|hostel|apartment|attraction|museum)$"](area.pp);'
                               'nwr["leisure"~"^(park|garden|fitness_centre|sports_centre|spa)$"](area.pp);'
                               'nwr["healthcare"~"^(clinic|doctor|centre|dentist|pharmacy)$"](area.pp);'),
    "transit": 'node["highway"="bus_stop"](area.pp);',
}


def matches(tags, rule):
    key, vals = rule
    v = tags.get(key)
    if v is None:
        return False
    return "*" in vals or v in vals


def classify(tags, subs):
    for s in subs:
        if s.get("catch"):
            continue
        if any(matches(tags, r) for r in s["match"]):
            return s["id"]
    for s in subs:
        if s.get("catch") and any(matches(tags, r) for r in s["match"]):
            return s["id"]
    return None


def main():
    tax = common.load_taxonomy()
    subs = tax["subs"]
    sub_index = {s["id"]: i for i, s in enumerate(subs)}

    with open(os.path.join(common.OUT_DIR, "khans.json"), encoding="utf-8") as fh:
        khans = json.load(fh)["features"]
    khan_ids = [k["properties"]["id"] for k in khans]
    geoms = [shape(k["geometry"]) for k in khans]
    prepped = [prep(g) for g in geoms]
    tree = STRtree(geoms)

    def khan_of(lat, lng):
        p = Point(lng, lat)
        for idx in tree.query(p):
            if prepped[int(idx)].contains(p):
                return int(idx)
        return -1

    seen = {}
    for fam, body in FAMILIES.items():
        q = "[out:json][timeout:300];" + common.PP_AREA + "(" + body + ");out center tags;"
        print("family", fam, flush=True)
        data = common.overpass(q, timeout=400)
        n = 0
        for el in data.get("elements", []):
            key = f'{el["type"][0]}{el["id"]}'
            if key in seen:
                continue
            tags = el.get("tags") or {}
            sid = classify(tags, subs)
            if sid is None:
                continue
            lat = el.get("lat") if "lat" in el else (el.get("center") or {}).get("lat")
            lng = el.get("lon") if "lon" in el else (el.get("center") or {}).get("lon")
            if lat is None or lng is None:
                continue
            name = (tags.get("name:en") or tags.get("name") or tags.get("brand") or "").strip()[:60]
            seen[key] = [round(lat, 5), round(lng, 5), sub_index[sid], khan_of(lat, lng), name, key]
            n += 1
        print(f"  +{n} (total {len(seen)})", flush=True)
        time.sleep(common.DELAY_S)

    rows = sorted(seen.values(), key=lambda r: (r[2], r[0], r[1]))
    osm = [r[5] for r in rows]
    rows = [r[:5] for r in rows]
    counts = {}
    for r in rows:
        counts[subs[r[2]]["id"]] = counts.get(subs[r[2]]["id"], 0) + 1
    named = sum(1 for r in rows if r[4])
    out = {
        "manifest": {
            "source": "OpenStreetMap contributors (Overpass API)",
            "licence": "ODbL 1.0", "attribution": "(c) OpenStreetMap contributors",
            "retrieved": common.TODAY, "class": "open", "mode": "bundled",
            "taxonomy_version": tax["version"],
            "subs": [s["id"] for s in subs],
            "khans": khan_ids,
            "counts": counts, "total": len(rows), "named": named,
            "limitations": ("OSM coverage is contributor-generated and uneven; central khans are better mapped "
                            "than peripheral ones. A mapped place is not proof it is open, and absence is not "
                            "proof nothing exists. Counts are presence-of-data, not market size."),
        },
        "osm": osm,
        "rows": rows,
    }
    common.write_json("places.json", out)
    common.write_js("places.js", "places", out)
    print("places:", len(rows), "named:", named)
    for sid, c in sorted(counts.items(), key=lambda kv: -kv[1]):
        print(f"  {sid:16s}{c:6d}")
    outside = sum(1 for r in rows if r[3] < 0)
    print("outside any khan polygon:", outside)


if __name__ == "__main__":
    main()

"""Fetch the 14 Phnom Penh khan boundaries (OSM admin_level=6) -> open/khans.*"""
import sys

from shapely.geometry import LineString, mapping
from shapely.ops import polygonize, unary_union

import common


def rnd(o):
    if isinstance(o, float):
        return round(o, 5)
    if isinstance(o, (list, tuple)):
        return [rnd(x) for x in o]
    if isinstance(o, dict):
        return {k: rnd(v) for k, v in o.items()}
    return o


def main():
    q = ('[out:json][timeout:240];' + common.PP_AREA +
         'rel(area.pp)["boundary"="administrative"]["admin_level"="6"];out geom;')
    data = common.overpass(q)
    feats = []
    for el in data["elements"]:
        t = el.get("tags", {})
        lines = []
        for m in el.get("members", []):
            if m.get("type") == "way" and m.get("role") in ("outer", "") and m.get("geometry"):
                lines.append(LineString([(p["lon"], p["lat"]) for p in m["geometry"]]))
        polys = list(polygonize(unary_union(lines)))
        if not polys:
            print("WARN no polygon for", t.get("name:en"), file=sys.stderr)
            continue
        geom = unary_union(polys).simplify(0.0002, preserve_topology=True)
        name_en = (t.get("name:en") or t.get("name") or "").replace("Khan ", "").strip()
        c = geom.representative_point()
        feats.append({
            "type": "Feature",
            "properties": {
                "id": name_en.lower().replace(" ", "_"),
                "name": name_en,
                "name_km": t.get("name:km", ""),
                "osm_relation": el["id"],
                "lat": round(c.y, 5), "lng": round(c.x, 5),
                "bbox": [round(v, 5) for v in geom.bounds],
            },
            "geometry": rnd(mapping(geom)),
        })
    feats.sort(key=lambda f: f["properties"]["id"])
    fc = {"type": "FeatureCollection", "features": feats,
          "manifest": {"source": "OpenStreetMap contributors (Overpass API)",
                       "licence": "ODbL 1.0", "attribution": "(c) OpenStreetMap contributors",
                       "retrieved": common.TODAY, "class": "open", "mode": "bundled",
                       "definition": "boundary=administrative, admin_level=6 inside Phnom Penh",
                       "processing": "Outer ways polygonised, simplified 0.0002 deg (~22 m)",
                       "limitations": "OSM boundaries are contributor-maintained; not an official cadastral boundary."}}
    common.write_json("khans.json", fc)
    common.write_js("khans.js", "khans", fc)
    print(len(feats), "khans:", ", ".join(f["properties"]["name"] for f in feats))


if __name__ == "__main__":
    main()

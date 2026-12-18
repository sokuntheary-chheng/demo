"""Fetch real OSM geometry for the Where2Open layers (data-prep, not runtime).

Outputs (bundled into index.html so the app works offline):
  geo_points.json   - facility + competitor POIs within 1000 m of each site,
                      with coordinates, so per-radius counts are computed locally
  roads.json        - arterial road network (motorway/trunk/primary/secondary)
                      in the study bbox, simplified for bundling

All values carry ODbL attribution (c) OpenStreetMap contributors.
"""
import json
import math
import time
import urllib.parse
import urllib.request

import extract_pop

ENDPOINT = "https://overpass-api.de/api/interpreter"
RADIUS_M = 2000            # widest PRD analysis radius (FR-GEO-003: 500m / 1km / 2km)
DELAY_S = 3.0
RETRIES = 4

BBOX = "11.48,104.80,11.65,105.00"     # same study area as the prototype's live import

# Facilities: DATA_STRATEGY.md:1190 "nearby mapped commercial facilities"
FACILITY_TAGS = (
    'nwr(around:{r},{lat},{lng})["shop"];'
    'nwr(around:{r},{lat},{lng})["office"];'
    'nwr(around:{r},{lat},{lng})["craft"];'
    'nwr(around:{r},{lat},{lng})["amenity"="marketplace"];'
)
# Competitors: mapped food & drink outlets (the prototype's "direct rivals")
COMPETITOR_TAGS = (
    'nwr(around:{r},{lat},{lng})["amenity"~"cafe|restaurant|bar|fast_food|ice_cream|food_court"];'
    'nwr(around:{r},{lat},{lng})["shop"~"bakery|confectionery|cafe"];'
)


def post(query, timeout=90):
    body = urllib.parse.urlencode({"data": query}).encode()
    req = urllib.request.Request(
        ENDPOINT, data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded",
                 "User-Agent": "Where2Open-prototype-dataprep/1.0"})
    last = None
    for attempt in range(1, RETRIES + 1):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode())
        except Exception as e:                      # noqa: BLE001
            last = e
            if attempt < RETRIES:
                time.sleep(DELAY_S * attempt * 2)
    raise RuntimeError(f"Overpass failed: {last}")


def site_points():
    """POIs within RADIUS_M of each site, split into facility / competitor."""
    out = []
    sites = extract_pop.load_sites()
    for i, s in enumerate(sites):
        q = ("[out:json][timeout:60];\n(\n  "
             + FACILITY_TAGS.format(r=RADIUS_M, lat=s["lat"], lng=s["lng"])
             + "\n  "
             + COMPETITOR_TAGS.format(r=RADIUS_M, lat=s["lat"], lng=s["lng"])
             + "\n);\nout center;")
        data = post(q)
        fac, comp = [], []
        for el in data.get("elements", []):
            lat = el.get("lat") or (el.get("center") or {}).get("lat")
            lng = el.get("lon") or (el.get("center") or {}).get("lon")
            if lat is None or lng is None:
                continue
            tags = el.get("tags") or {}
            is_fac = ("shop" in tags or "office" in tags or "craft" in tags
                      or tags.get("amenity") == "marketplace")
            is_comp = (tags.get("amenity") in {"cafe", "restaurant", "bar",
                                               "fast_food", "ice_cream", "food_court"}
                       or tags.get("shop") in {"bakery", "confectionery", "cafe"})
            rec = {"lat": round(lat, 6), "lng": round(lng, 6)}
            if is_fac:
                fac.append(rec)
            elif is_comp:
                comp.append(rec)
        out.append({"id": s["id"], "facilities": fac, "competitors": comp})
        print(f"{i+1}/{len(sites)} {s['id']:20s} fac={len(fac):4d} comp={len(comp):4d}")
        if i < len(sites) - 1:
            time.sleep(DELAY_S)
    return out


def dist_m(a_lat, a_lng, b_lat, b_lng):
    m_lat = (a_lat - b_lat) * 110540.0
    m_lng = (a_lng - b_lng) * 111320.0 * math.cos(math.radians(a_lat))
    return math.hypot(m_lat, m_lng)


def roads():
    """Arterial roads in the study bbox, simplified."""
    q = ('[out:json][timeout:90];\n'
         f'way["highway"~"^(motorway|trunk|primary|secondary)$"]({BBOX});\n'
         'out geom;')
    data = post(q, timeout=120)
    lines = []
    for el in data.get("elements", []):
        geom = el.get("geometry") or []
        if len(geom) < 2:
            continue
        # simplify: round to 4 dp (~11 m) and drop near-duplicate points
        pts, prev = [], None
        for p in geom:
            pt = (round(p["lon"], 4), round(p["lat"], 4))
            if prev is None or pt != prev:
                pts.append(pt)
            prev = pt
        if len(pts) >= 2:
            lines.append({"cls": (el.get("tags") or {}).get("highway", ""), "p": pts})
    return lines


def main():
    pts = site_points()
    json.dump({"radius_m": RADIUS_M, "sites": pts,
               "licence": "ODbL 1.0", "attribution": "(c) OpenStreetMap contributors"},
              open("geo_points.json", "w"), separators=(",", ":"))

    rd = roads()
    json.dump({"roads": rd, "licence": "ODbL 1.0",
               "attribution": "(c) OpenStreetMap contributors"},
              open("roads.json", "w"), separators=(",", ":"))

    import os
    print("\ngeo_points.json", os.path.getsize("geo_points.json"), "bytes;",
          "roads.json", os.path.getsize("roads.json"), "bytes;",
          f"{len(rd)} road lines,",
          sum(len(r['p']) for r in rd), "points")


if __name__ == "__main__":
    main()

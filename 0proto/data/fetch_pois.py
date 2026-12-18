"""Fetch tagged OSM POIs for scoring + map layers (data-prep, not runtime).

DATA_STRATEGY.md 3.2 / 5.2 requires categories to stay separate:
  cat 1  direct coffee competitor : amenity=cafe, shop=coffee, shop=cafe
  cat 0  commercial facility      : shop=*, office=*, craft=*, amenity=marketplace
  cat 2  food & drink business    : restaurant / fast_food / bar / ice_cream / food_court

Scoring uses:
  Competition (C)         = cat 1 only   -- never restaurants (FR-SCORE-006)
  Commercial facilities (F) = cat 0 + cat 2

Output pois.json: deduplicated global point list, so index.html bundles one copy.
ODbL (c) OpenStreetMap contributors.
"""
import json
import time
import urllib.parse
import urllib.request

import extract_pop

ENDPOINT = "https://overpass-api.de/api/interpreter"
RADIUS_M = 2000
DELAY_S = 3.0
RETRIES = 5

TAG_Q = (
    'nwr(around:{r},{lat},{lng})["shop"];'
    'nwr(around:{r},{lat},{lng})["office"];'
    'nwr(around:{r},{lat},{lng})["craft"];'
    'nwr(around:{r},{lat},{lng})["amenity"~"^(cafe|restaurant|bar|fast_food'
    '|ice_cream|food_court|marketplace)$"];'
)

CAFE_AMENITY = {"cafe"}
CAFE_SHOP = {"coffee", "cafe"}
FOOD_AMENITY = {"restaurant", "bar", "fast_food", "ice_cream", "food_court"}


def post(query, timeout=120):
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


def classify(tags):
    """0 facility, 1 direct coffee competitor, 2 food & drink, None ignore."""
    if tags.get("amenity") in CAFE_AMENITY or tags.get("shop") in CAFE_SHOP:
        return 1
    if tags.get("shop") or tags.get("office") or tags.get("craft") \
            or tags.get("amenity") == "marketplace":
        return 0
    if tags.get("amenity") in FOOD_AMENITY:
        return 2
    return None


def main():
    sites = extract_pop.load_sites()
    points = {}          # (lat6, lng6) -> cat, first write wins
    for i, s in enumerate(sites):
        q = ("[out:json][timeout:90];\n(\n  "
             + TAG_Q.format(r=RADIUS_M, lat=s["lat"], lng=s["lng"])
             + ");\nout center;")
        data = post(q)
        seen = {1: 0, 0: 0, 2: 0}
        for el in data.get("elements", []):
            lat = el.get("lat") or (el.get("center") or {}).get("lat")
            lng = el.get("lon") or (el.get("center") or {}).get("lon")
            if lat is None or lng is None:
                continue
            cat = classify(el.get("tags") or {})
            if cat is None:
                continue
            key = (round(lat, 6), round(lng, 6))
            if key not in points:
                points[key] = cat
                seen[cat] += 1
        print(f"{i+1}/{len(sites)} {s['id']:20s} "
              f"fac={seen[0]:4d} cafe={seen[1]:4d} food={seen[2]:4d}", flush=True)
        if i < len(sites) - 1:
            time.sleep(DELAY_S)

    rows = sorted((lat, lng, cat) for (lat, lng), cat in points.items())
    out = {
        "licence": "ODbL 1.0",
        "attribution": "(c) OpenStreetMap contributors",
        "retrieved": "2026-11-21",
        "counts": {
            "facility": sum(1 for r in rows if r[2] == 0),
            "cafe": sum(1 for r in rows if r[2] == 1),
            "food": sum(1 for r in rows if r[2] == 2),
        },
        "points": rows,
    }
    with open("pois.json", "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    print("pois.json", len(rows), "unique points", out["counts"])


if __name__ == "__main__":
    main()

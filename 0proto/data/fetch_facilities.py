"""Derive real OSM commercial-facility counts for the 8 candidate sites.

Source  : OpenStreetMap via the public Overpass API (no API key).
Facility definition (DATA_STRATEGY.md:1190 "Nearby mapped commercial
facilities"; PROJECT_BRIEF.md:50 "offices, markets, or shopping facilities"):
    shop=* | office=* | craft=* | amenity=marketplace
Catchment: 500 m radius, identical to the WorldPop population catchment.

The counts are BUNDLED so the application keeps working offline; this script
is a data-preparation step, not a runtime dependency.

Output: facility_counts.json
"""
import json
import time
import urllib.parse
import urllib.request

import extract_pop

ENDPOINT = "https://overpass-api.de/api/interpreter"
RADIUS_M = 500
DELAY_S = 3.0          # Overpass etiquette: shared community infrastructure
RETRIES = 3

FACILITY_FILTER = (
    'nwr(around:{r},{lat},{lng})["shop"];'
    'nwr(around:{r},{lat},{lng})["office"];'
    'nwr(around:{r},{lat},{lng})["craft"];'
    'nwr(around:{r},{lat},{lng})["amenity"="marketplace"];'
)


def query(lat, lng):
    ql = ("[out:json][timeout:60];\n(\n  "
          + FACILITY_FILTER.format(r=RADIUS_M, lat=lat, lng=lng)
          + "\n);\nout count;")
    body = urllib.parse.urlencode({"data": ql}).encode()
    req = urllib.request.Request(
        ENDPOINT, data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded",
                 "User-Agent": "Where2Open-prototype-dataprep/1.0"})
    last = None
    for attempt in range(1, RETRIES + 1):
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                data = json.loads(resp.read().decode())
            # Overpass "out count" returns:
            #   {"type":"count","tags":{"nodes":"150","ways":"13","total":"163"}}
            for item in data.get("elements", []):
                tags = item.get("tags") or {}
                if "total" in tags:
                    return int(tags["total"])
            raise RuntimeError("no count in Overpass response: "
                               + json.dumps(data)[:200])
        except Exception as e:                     # noqa: BLE001 - reported below
            last = e
            if attempt < RETRIES:
                time.sleep(DELAY_S * attempt * 2)  # back off on 504/busy
    raise RuntimeError(f"Overpass failed after {RETRIES} attempts: {last}")


def main():
    sites = extract_pop.load_sites()
    results = []
    for i, s in enumerate(sites):
        n = query(s["lat"], s["lng"])
        results.append({"id": s["id"], "name": s["name"],
                        "lat": s["lat"], "lng": s["lng"],
                        "facilities_500m": n})
        print(f"{i+1}/{len(sites)} {s['id']:22s} {n:5d} facilities within {RADIUS_M} m")
        if i < len(sites) - 1:
            time.sleep(DELAY_S)

    out = {
        "factor": "facilities",
        "provenance": {
            "mode": "bundled",
            "source": "OpenStreetMap contributors",
            "endpoint": ENDPOINT,
            "licence": "ODbL 1.0",
            "attribution": "© OpenStreetMap contributors",
            "definition": "Elements tagged shop=*, office=*, craft=*, or amenity=marketplace",
            "processing": (f"Overpass around:{RADIUS_M} query per site centre; "
                           f"element count returned, no geometry stored"),
            "catchment_radius_m": RADIUS_M,
            "retrieved": time.strftime("%Y-%m-%d"),
            "limitations": (
                "OSM coverage is contributor-generated and uneven: commercial "
                "facilities in well-mapped central districts are more complete "
                "than in peripheral districts. Counts are presence-of-data, "
                "not a measure of commercial quality or footfall."),
        },
        "sites": results,
    }
    with open("facility_counts.json", "w") as f:
        json.dump(out, f, indent=2)

    vals = [r["facilities_500m"] for r in results]
    print(f"\nmin={min(vals)} max={max(vals)} total={sum(vals)}")
    if all(v == 0 for v in vals):
        raise SystemExit("BLOCKER: every site returned 0 facilities — "
                         "Overpass likely rate-limited or unreachable; "
                         "not writing fabricated values.")
    print("wrote facility_counts.json")


if __name__ == "__main__":
    main()

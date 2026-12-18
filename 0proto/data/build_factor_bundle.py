"""Assemble the multi-radius scoring bundle for embedding in index.html.

Inputs
  pop_multi.json      WorldPop catchment population at 500/1000/2000 m  (REAL)
  geo_points.json     OSM facility + competitor POIs within 2000 m       (REAL)
  population_dataset.json  heatmap grid + WorldPop provenance
  accessibility.json  hand-authored synthetic accessibility per site     (SYNTHETIC)

Outputs
  factor_bundle.json / factor_bundle.js

Factor provenance per DATA_STRATEGY.md §15:
  Population      25%  WorldPop          bundled  REAL
  Target          25%  demographics[]    hand-written  SYNTHETIC (lives in RAW_SITES)
  Competition     20%  OSM POI counts    bundled  REAL
  Accessibility   15%  hand-authored     synthetic
  Facilities      15%  OSM POI counts    bundled  REAL

FR-SCORE-006: competition uses a documented inverted-U interpretation
(market demand vs. saturation), NOT "fewer is always better".
"""
import json
import math
import os

RADII = ("500", "1000", "2000")

# --- fixed normalisation bounds (documented, stable when sites are added) ---
# log1p scaling between these reference values; chosen to span observed
# Phnom Penh ranges at each radius so no single site dominates (DATA_STRATEGY §15.1).
POP_BOUNDS = {"500": (2000, 30000), "1000": (10000, 130000), "2000": (60000, 400000)}
FAC_BOUNDS = {"500": (10, 200), "1000": (40, 700), "2000": (120, 2500)}

# Competition interpretation (FR-SCORE-006). Inverted-U over log1p(count):
# centre = reference density of "healthy market activity" at that radius,
# sigma = spread. Both near-zero (no demand signal) and heavy saturation score lower.
COMP_REF = {"500": 12, "1000": 35, "2000": 90}
COMP_SIGMA = {"500": 1.15, "1000": 1.15, "2000": 1.15}

# Hand-authored synthetic accessibility (0-100) with documented definitions.
ACCESSIBILITY = {
    "bkk1-st282":     (88, "Two classified roads meet; wide footways, signalised crossing"),
    "ttp-st155":      (72, "Market grid with high connectivity but narrow, congested lanes"),
    "tk-st315":       (74, "Avenue frontage; moderate junction density"),
    "riverside-st178": (90, "Quay boulevard, wide promenade, low barrier to river side"),
    "kohpich-elysee": (62, "Island access limited to a small number of bridge choke-points"),
    "norodom-st240":  (92, "Major boulevard, highest road classification in study area"),
    "sensok-st1003":  (48, "Peripheral corridor; partial pavement, few formal crossings"),
    "bkk1-st57":      (68, "Quiet side street; good connectivity but low road class"),
}


def log_norm(v, lo, hi):
    x = 100.0 * (math.log1p(max(v, 0)) - math.log1p(lo)) / (math.log1p(hi) - math.log1p(lo))
    return int(round(max(0.0, min(100.0, x))))


def comp_score(count, radius):
    """FR-SCORE-006 inverted-U: competition read as demand AND saturation."""
    ref, sigma = COMP_REF[radius], COMP_SIGMA[radius]
    d = (math.log1p(count) - math.log1p(ref)) / sigma
    return int(round(max(0.0, min(100.0, 100.0 * math.exp(-0.5 * d * d)))))


def haversine_m(a_lat, a_lng, b_lat, b_lng):
    m_lat = (a_lat - b_lat) * 110540.0
    m_lng = (a_lng - b_lng) * 111320.0 * math.cos(math.radians(a_lat))
    return math.hypot(m_lat, m_lng)


def main():
    pop = {r["id"]: r["pop"] for r in json.load(open("pop_multi.json"))}
    geo = json.load(open("geo_points.json"))
    pdata = json.load(open("population_dataset.json"))
    geo_sites = {s["id"]: s for s in geo["sites"]}

    import re
    html = open("/mnt/d/demo/0proto/index.html", encoding="utf-8").read()
    seg = html[html.index("const RAW_SITES = ["):
               html.index("// ==================== 2. APPLICATION STATE")]
    order = re.findall(r'id:\s*"([^"]+)"', seg)
    coords = {}
    for m in re.finditer(r'id:\s*"([^"]+)".*?lat:\s*([-\d.]+),\s*lng:\s*([-\d.]+)', seg, re.S):
        coords[m.group(1)] = (float(m.group(2)), float(m.group(3)))

    sites = []
    for sid in order:
        if sid not in coords:
            raise SystemExit("RAW_SITES missing coords for " + sid)
        lat, lng = coords[sid]
        g = geo_sites.get(sid)
        if g is None:
            raise SystemExit("geo_points missing site " + sid)

        counts = {}
        for r in RADII:
            ri = int(r)
            fac = sum(1 for p in g["facilities"]
                      if haversine_m(lat, lng, p["lat"], p["lng"]) <= ri)
            comp = sum(1 for p in g["competitors"]
                       if haversine_m(lat, lng, p["lat"], p["lng"]) <= ri)
            counts[r] = {"fac": fac, "comp": comp}

        acc, acc_note = ACCESSIBILITY[sid]
        row = {"id": sid, "lat": lat, "lng": lng, "accessibility": acc,
               "accessibility_note": acc_note, "radius": {}}
        for r in RADII:
            p = pop[sid][r]
            c = counts[r]
            row["radius"][r] = {
                "population": p,
                "fac": c["fac"],
                "comp": c["comp"],
                "p_score": log_norm(p, *POP_BOUNDS[r]),
                "f_score": log_norm(c["fac"], *FAC_BOUNDS[r]),
                "c_score": comp_score(c["comp"], r),
            }
        sites.append(row)

    bundle = {
        "version": 2,
        "radii": [int(r) for r in RADII],
        "default_radius": 500,
        "sites": sites,
        "grid": pdata["grid"],
        "bounds": {"population": POP_BOUNDS, "facilities": FAC_BOUNDS,
                   "competition_ref": COMP_REF, "competition_sigma": COMP_SIGMA},
        "weights": {"population": 0.25, "target": 0.25, "competition": 0.20,
                    "accessibility": 0.15, "facilities": 0.15},
        "provenance": {
            "population": {
                "label": "WorldPop", "mode": "bundled", "data": "real",
                "source": "WorldPop, University of Southampton",
                "dataset": "khm_ppp_2020.tif (2020 vintage)",
                "resolution": "3 arc-second (~100 m)",
                "vintage": 2020,
                "licence": "CC BY 4.0",
                "attribution": "WorldPop (www.worldpop.org)",
                "method": "Sum of valid cell values inside the selected analysis radius; nodata masked",
                "normalisation": "log1p scaled on fixed documented bounds per radius",
            },
            "target": {
                "label": "Target Customer Proximity", "mode": "synthetic", "data": "synthetic",
                "source": "Prototype hand-written concept-fit percentages (demographics table)",
                "licence": "n/a (synthetic demo value)",
                "method": "Looked up by selected business concept; no matching key => factor MISSING",
                "normalisation": "Already a 0-100 fit percentage",
            },
            "competition": {
                "label": "Competition", "mode": "bundled", "data": "real",
                "source": "OpenStreetMap contributors",
                "endpoint": "Overpass API", "licence": "ODbL 1.0",
                "attribution": "© OpenStreetMap contributors",
                "method": ("Count of mapped food & drink outlets inside the selected radius; "
                           "scored with an INVERTED-U interpretation (FR-SCORE-006): both near-zero "
                           "competitors (no demand signal) and heavy saturation score lower"),
                "normalisation": "Gaussian over log1p(count) centred on the documented reference density",
            },
            "accessibility": {
                "label": "Accessibility", "mode": "synthetic", "data": "synthetic",
                "source": "Hand-authored for prototype demonstration",
                "licence": "n/a (synthetic demo value)",
                "method": ("0-100 composite of road classification serving the frontage, junction "
                           "connectivity, physical barriers, and pedestrian infrastructure"),
                "normalisation": "Direct 0-100 rating per site",
                "limitations": ("Synthetic demonstration value NOT derived from road geometry; "
                                "must be replaced by a real OSM road derivation before production"),
            },
            "facilities": {
                "label": "Commercial Facilities", "mode": "bundled", "data": "real",
                "source": "OpenStreetMap contributors",
                "endpoint": "Overpass API", "licence": "ODbL 1.0",
                "attribution": "© OpenStreetMap contributors",
                "method": "Count of shop/office/craft/marketplace elements inside the selected radius",
                "normalisation": "log1p scaled on fixed documented bounds per radius",
            },
        },
        "osm": {"licence": geo.get("licence"), "attribution": geo.get("attribution")},
    }

    if "roads" in geo:
        bundle["roads"] = geo["roads"]

    json.dump(bundle, open("factor_bundle.json", "w"), separators=(",", ":"))
    js = "const FACTOR_BUNDLE = " + json.dumps(bundle, separators=(",", ":")) + ";\n"
    open("factor_bundle.js", "w").write(js)

    print("factor_bundle.json", os.path.getsize("factor_bundle.json"), "bytes")
    print(f"\n{'site':18s} " + " ".join(f"{r+'m':>22s}" for r in RADII))
    for s in sites:
        cells = []
        for r in RADII:
            d = s["radius"][r]
            cells.append(f"P{d['p_score']:3d} C{d['c_score']:3d} F{d['f_score']:3d}")
        print(f"{s['id']:18s} " + " ".join(f"{c:>22s}" for c in cells))
    for r in RADII:
        print(f"\nradius {r}m:")
        for k in ("p_score", "c_score", "f_score"):
            vals = [s["radius"][r][k] for s in sites]
            print(f"  {k:9s} {vals} distinct={len(set(vals))}")


if __name__ == "__main__":
    main()

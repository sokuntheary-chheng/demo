#!/usr/bin/env python3
"""Rebuild factor_bundle.json from the new POI set (pois.json)."""
import json, math, re, os

pois = json.load(open("/mnt/d/demo/0proto/data/pois.json"))
t = open("/mnt/d/demo/0proto/index.html", encoding="utf-8").read()
seg = t[t.index("const RAW_SITES = ["):t.index("// ==================== 2. APPLICATION STATE")]
order = [m.group(1) for m in re.finditer(r'id:\s*"([^"]+)"', seg)]
truth = {}
for m in re.finditer(r'id:\s*"([^"]+)".*?lat:\s*([-\d.]+),\s*lng:\s*([-\d.]+)', seg, re.S):
    truth[m.group(1)] = (float(m.group(2)), float(m.group(3)))

RADII = ("500", "1000", "2000")

def log_norm(v, lo, hi):
    x = 100.0 * (math.log1p(max(v, 0)) - math.log1p(lo)) / (math.log1p(hi) - math.log1p(lo))
    return int(round(max(0.0, min(100.0, x))))

def comp_score(count, radius):
    ref = {"500":12,"1000":35,"2000":90}[radius]
    sigma = 1.15
    d = (math.log1p(count) - math.log1p(ref)) / sigma
    # inverted-U: both near-zero and high saturation score lower
    # exp(-0.5 * d^2) gives centre at ref, tapering off both sides
    val = math.exp(-0.5 * d * d)
    return int(round(max(0.0, min(100.0, 100.0 * val))))

def haversine_m(a_lat, a_lng, b_lat, b_lng):
    m_lat = (a_lat - b_lat) * 110540.0
    m_lng = (a_lng - b_lng) * 111320.0 * math.cos(math.radians(a_lat))
    return math.hypot(m_lat, m_lng)

pop_data = json.load(open("/mnt/d/demo/0proto/data/pop_multi.json"))
# Build a dict keyed by site id for easy lookup
pop_by_id = {p["id"]: p["pop"] for p in pop_data}
sites_rows = []

for sid in order:
    lat, lng = truth[sid]
    row = {"id": sid}
    for r in RADII:
        ri = int(r)
        c = sum(1 for p in pois["points"] if p[2]==1 and haversine_m(lat,lng,p[0],p[1])<=ri)
        f = sum(1 for p in pois["points"] if p[2]!=1 and haversine_m(lat,lng,p[0],p[1])<=ri)
        p = pop_by_id[sid][r]
        pn = log_norm(p, 2000, 30000) if ri==500 else log_norm(p, 10000, 130000) if ri==1000 else log_norm(p, 60000, 400000)
        fc = log_norm(f, 10, 200) if ri==500 else log_norm(f, 40, 700) if ri==1000 else log_norm(f, 120, 2500)
        cs = comp_score(c, r)
        row[r] = {"population": p, "p_score": pn, "fac": f, "f_score": fc, "comp": c, "c_score": cs}
    sites_rows.append(row)

bundle = {
    "version": 2,
    "radii": [500, 1000, 2000],
    "default_radius": 500,
    "sites": sites_rows,
    "weights": {"population": 0.25, "target": 0.25, "competition": 0.20,
                "accessibility": 0.15, "facilities": 0.15},
    "provenance": {},
    "osm": {"licence": "ODbL 1.0", "attribution": "(c) OpenStreetMap contributors"},
}

with open("/mnt/d/demo/0proto/data/factor_bundle.json", "w") as fh:
    json.dump(bundle, fh, separators=(",", ":"))
js = "const FACTOR_BUNDLE = " + json.dumps(bundle, separators=(",", ":")) + ";\n"
open("/mnt/d/demo/0proto/data/factor_bundle.js", "w").write(js)
print("Written", os.path.getsize("/mnt/d/demo/0proto/data/factor_bundle.json"), "bytes JSON,",
      os.path.getsize("/mnt/d/demo/0proto/data/factor_bundle.js"), "bytes JS")

for s in sites_rows:
    cells = []
    for r in RADII:
        d = s[r]
        cells.append("%d,%d,%d" % (d["p_score"], d["c_score"], d["f_score"]))
    print("%-18s %s" % (s["id"], " 500m:" + cells[0] + " 1000m:" + cells[1] + " 2000m:" + cells[2]))
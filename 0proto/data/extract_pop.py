"""WorldPop catchment extraction for the 8 Where2Open candidate sites.

Source : khm_ppp_2020.tif (WorldPop, CC BY 4.0, cite www.worldpop.org)
Method : sum WorldPop 100 m cell populations inside a 500 m radius circle
         around each candidate site centre.
Why 500 m : matches the smallest analysis radius offered by the PRD (FR-GEO-003)
         and is a defensible walk-catchment for a café/retail site.
Output : pop_raw.json  (raw catchment population, no normalisation applied here)
"""
import json
import math

import numpy as np
import rasterio
from rasterio.windows import from_bounds

SRC = "khm_ppp_2020.tif"
OUT = "pop_raw.json"
RADIUS_M = 500.0
M_PER_DEG_LAT = 110540.0

# Site coordinates are read from the prototype so this script can never drift
# from RAW_SITES (single source of truth).
SITES = [
    "bkk1-st282", "ttp-st155", "tk-st315", "riverside-st178",
    "kohpich-elysee", "norodom-st240", "sensok-st1003", "bkk1-st57",
]


def load_sites():
    html = open("/mnt/d/demo/0proto/index.html", encoding="utf-8").read()
    seg = html[html.index("const RAW_SITES = ["):
               html.index("// ==================== 2. APPLICATION STATE")]
    import re
    sites = {}
    for m in re.finditer(
            r'id:\s*"([^"]+)".*?name:\s*"([^"]+)".*?district:\s*"([^"]+)"'
            r'.*?lat:\s*([-\d.]+),\s*lng:\s*([-\d.]+)', seg, re.S):
        sites[m.group(1)] = {
            "id": m.group(1), "name": m.group(2), "district": m.group(3),
            "lat": float(m.group(4)), "lng": float(m.group(5)),
        }
    missing = [s for s in SITES if s not in sites]
    if missing:
        raise SystemExit("RAW_SITES missing: %s" % ", ".join(missing))
    return [sites[s] for s in SITES]


def main():
    sites = load_sites()
    results = []
    with rasterio.open(SRC) as ds:
        if ds.nodata is None:
            raise SystemExit("raster has no nodata value; cannot mask safely")
        fill = ds.nodata

        for s in sites:
            m_per_deg_lng = 111320.0 * math.cos(math.radians(s["lat"]))
            pad = (RADIUS_M / M_PER_DEG_LAT) * 1.05
            win = from_bounds(s["lng"] - pad, s["lat"] - pad,
                              s["lng"] + pad, s["lat"] + pad,
                              ds.transform).round_offsets().round_lengths()
            arr = ds.read(1, window=win, boundless=True, fill_value=fill)
            if arr.size == 0:
                raise SystemExit("empty window for " + s["id"])

            # Mask nodata explicitly (read_masks has no fill_value kwarg).
            valid = np.isfinite(arr) & (arr != fill) & (arr >= 0)
            a = np.where(valid, arr.astype("float64"), 0.0)

            rows, cols = a.shape
            # Pixel CENTRES must use absolute raster indices (window.col_off/row_off),
            # not window-relative ones — using relative indices reads the wrong
            # longitude entirely.
            xs = np.array([
                ds.transform * (win.col_off + c + 0.5, win.row_off + 0.5)
                for c in range(cols)
            ])[:, 0]
            ys = np.array([
                ds.transform * (win.col_off + 0.5, win.row_off + r + 0.5)
                for r in range(rows)
            ])[:, 1]

            dlng = (xs - s["lng"]) * m_per_deg_lng
            dlat = (ys - s["lat"]) * M_PER_DEG_LAT
            dist = np.sqrt(dlng[None, :] ** 2 + dlat[:, None] ** 2)
            inside = dist <= RADIUS_M

            pop = float(a[inside].sum())
            n_cells = int(inside.sum())
            n_valid = int(valid[inside].sum())
            if n_cells == 0:
                raise SystemExit("no catchment cells for " + s["id"])

            results.append({
                "id": s["id"],
                "name": s["name"],
                "district": s["district"],
                "lat": s["lat"],
                "lng": s["lng"],
                "population_500m": round(pop, 1),
                "catchment_cells": n_cells,
                "valid_cells": n_valid,
                "nodata_cells": n_cells - n_valid,
                "min_cell": round(float(a[inside][a[inside] > 0].min()), 2)
                            if (a[inside] > 0).any() else 0.0,
                "max_cell": round(float(a[inside].max()), 2),
            })

    if any(r["population_500m"] < 0 for r in results):
        raise SystemExit("negative population produced — nodata not masked")

    json.dump(results, open(OUT, "w"), indent=2)
    print(f"{'site':22s} {'pop@500m':>9s} {'cells':>5s} {'valid':>5s} {'nodata':>6s} {'maxcell':>8s}")
    for r in results:
        print(f"{r['id']:22s} {r['population_500m']:9.1f} {r['catchment_cells']:5d} "
              f"{r['valid_cells']:5d} {r['nodata_cells']:6d} {r['max_cell']:8.1f}")
    pops = [r["population_500m"] for r in results]
    print(f"\nmin={min(pops):.0f} max={max(pops):.0f} "
          f"median={float(np.median(pops)):.0f}  all_positive={all(p > 0 for p in pops)}")
    print("wrote", OUT)


if __name__ == "__main__":
    main()

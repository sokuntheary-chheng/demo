"""WorldPop catchment population at the three PRD-approved radii (FR-GEO-003).

For each candidate site, sum WorldPop cell populations inside circles of
500 m, 1000 m and 2000 m radius. Raw values only (normalisation happens in
build_factor_bundle.py) so the three radii share one documented transform.

Output: pop_multi.json
"""
import json
import math

import numpy as np
import rasterio
from rasterio.windows import from_bounds

import extract_pop

SRC = "khm_ppp_2020.tif"
OUT = "pop_multi.json"
RADII_M = (500, 1000, 2000)
M_PER_DEG_LAT = 110540.0


def main():
    sites = extract_pop.load_sites()
    results = []
    with rasterio.open(SRC) as ds:
        if ds.nodata is None:
            raise SystemExit("raster has no nodata value")
        fill = ds.nodata
        for s in sites:
            m_per_deg_lng = 111320.0 * math.cos(math.radians(s["lat"]))
            row = {"id": s["id"], "lat": s["lat"], "lng": s["lng"], "pop": {}}
            for r in RADII_M:
                pad = (r / M_PER_DEG_LAT) * 1.05
                win = from_bounds(s["lng"] - pad, s["lat"] - pad,
                                  s["lng"] + pad, s["lat"] + pad,
                                  ds.transform).round_offsets().round_lengths()
                arr = ds.read(1, window=win, boundless=True, fill_value=fill)
                valid = np.isfinite(arr) & (arr != fill) & (arr >= 0)
                a = np.where(valid, arr.astype("float64"), 0.0)

                rows, cols = a.shape
                xs = np.array([ds.transform * (win.col_off + c + 0.5, win.row_off + 0.5)
                               for c in range(cols)])[:, 0]
                ys = np.array([ds.transform * (win.col_off + 0.5, win.row_off + rr + 0.5)
                               for rr in range(rows)])[:, 1]
                dlng = (xs - s["lng"]) * m_per_deg_lng
                dlat = (ys - s["lat"]) * M_PER_DEG_LAT
                dist = np.sqrt(dlng[None, :] ** 2 + dlat[:, None] ** 2)
                inside = dist <= r
                pop = float(a[inside].sum())
                if pop < 0:
                    raise SystemExit("negative population (nodata not masked)")
                row["pop"][str(r)] = round(pop, 1)
            results.append(row)
            print(f"{s['id']:20s} " + "  ".join(
                f"{r}m={row['pop'][str(r)]:>9.0f}" for r in RADII_M))

    json.dump(results, open(OUT, "w"), indent=2)
    print("wrote", OUT)


if __name__ == "__main__":
    main()

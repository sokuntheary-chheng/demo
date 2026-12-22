"""Aggregate the WorldPop 2020 raster (khm_ppp_2020.tif) to a ~220 m grid for Phnom Penh.

Output bundles/popgrid.json: sparse cells that answer "population within R metres of any
point" without shipping the 100 MB raster. Cell centre inside the circle counts.
Put the raster at data/pipeline/cache/khm_ppp_2020.tif first (WorldPop, not stored in git).

Validation: compares against the per-site sums in packages/scoring/test/vectors/pop_multi.json.
"""
import json
import math
import os

import numpy as np
import rasterio
from rasterio.windows import from_bounds

import common

SRC = os.path.normpath(os.path.join(common.HERE, "..", "cache", "khm_ppp_2020.tif"))
BBOX = (104.72, 11.38, 105.08, 11.72)   # W, S, E, N  (covers all 14 khans)
STEP = 0.002                            # degrees, ~221 m N-S

def main():
    with rasterio.open(SRC) as ds:
        nodata = ds.nodata
        win = from_bounds(*BBOX, ds.transform).round_offsets().round_lengths()
        arr = ds.read(1, window=win).astype("float64")
        tr = ds.window_transform(win)
    valid = np.isfinite(arr) & (arr >= 0)
    if nodata is not None:
        valid &= arr != nodata
    arr = np.where(valid, arr, 0.0)
    rows, cols = arr.shape
    xs = tr.c + (np.arange(cols) + 0.5) * tr.a
    ys = tr.f + (np.arange(rows) + 0.5) * tr.e

    ncols = int(math.ceil((BBOX[2] - BBOX[0]) / STEP))
    nrows = int(math.ceil((BBOX[3] - BBOX[1]) / STEP))
    ci = np.clip(((xs - BBOX[0]) / STEP).astype(int), 0, ncols - 1)
    ri = np.clip(((ys - BBOX[1]) / STEP).astype(int), 0, nrows - 1)
    grid = np.zeros((nrows, ncols))
    np.add.at(grid, (ri[:, None].repeat(cols, 1), ci[None, :].repeat(rows, 0)), arr)

    total_raster = float(arr.sum())
    cells = []
    for r, c in zip(*np.nonzero(grid >= 0.5)):
        cells.append([int(c), int(r), round(float(grid[r, c]), 1)])
    total_grid = sum(v for _, _, v in cells)
    print(f"raster window sum {total_raster:,.0f}  grid sum {total_grid:,.0f}  cells {len(cells)}")

    out = {
        "manifest": {
            "source": "WorldPop (Cambodia 2020, 100 m, UN-adjusted, people per pixel)",
            "licence": "CC BY 4.0", "attribution": "WorldPop (www.worldpop.org)",
            "reference_year": 2020, "class": "open", "mode": "bundled",
            "processing": f"Pixel centres binned into {STEP} deg cells and summed (sparse, >=0.5 people).",
            "limitations": ("Modelled estimate of residents, not real-time foot traffic or customers. "
                            "Reference year 2020."),
            "total_people_in_grid": round(total_grid),
        },
        "origin": [BBOX[0], BBOX[1]], "step": STEP, "cols": ncols, "rows": nrows,
        "cells": cells,
    }
    common.write_json("popgrid.json", out)

    # validate against the earlier per-site circle sums
    ref_path = os.path.normpath(os.path.join(common.HERE, "..", "..", "..", "packages", "scoring", "test", "vectors", "pop_multi.json"))
    ref = json.load(open(ref_path, encoding="utf-8"))
    print("validation vs pop_multi.json (grid / reference):")
    for site in ref:
        line = []
        for r in (500, 1000, 2000):
            mlat = 110540.0
            mlng = 111320.0 * math.cos(math.radians(site["lat"]))
            tot = 0.0
            for c, rr, v in cells:
                cx = BBOX[0] + (c + 0.5) * STEP
                cy = BBOX[1] + (rr + 0.5) * STEP
                if math.hypot((cx - site["lng"]) * mlng, (cy - site["lat"]) * mlat) <= r:
                    tot += v
            line.append(f"{r}m {tot / site['pop'][str(r)]:.2f}")
        print(f"  {site['id']:18s} " + "  ".join(line))


if __name__ == "__main__":
    main()

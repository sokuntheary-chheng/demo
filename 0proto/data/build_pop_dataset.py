"""Build the bundled WorldPop population dataset for Where2Open.

Produces population_dataset.json containing:
  - per-site catchment population + normalised 0-100 Population score
  - a downsampled population grid for the map heatmap
  - complete provenance (source, vintage, resolution, licence, method, hash)

Normalisation follows DATA_STRATEGY.md §15.1 ("capped or logarithmic
transformation so that extremely high population estimates do not dominate"),
using documented fixed bounds so scores stay stable when sites are added.
"""
import datetime
import hashlib
import json
import math

import numpy as np
import rasterio
from rasterio.windows import from_bounds

import extract_pop  # reuse site loader + constants

SRC = "khm_ppp_2020.tif"
OUT = "population_dataset.json"
RADIUS_M = extract_pop.RADIUS_M

# Documented normalisation bounds (people per 500 m catchment).
POP_MIN_REF = 1000.0
POP_MAX_REF = 30000.0

# Heatmap grid: downsample the source by BLOCK x BLOCK cells.
BLOCK = 5                      # 0.0008333 deg -> 0.0041667 deg (~440 m)
STUDY_BBOX = {"west": 104.80, "south": 11.48, "east": 105.00, "north": 11.65}


def population_score(pop):
    """Log-scaled 0-100 with fixed reference bounds, clamped."""
    lo, hi = math.log1p(POP_MIN_REF), math.log1p(POP_MAX_REF)
    v = 100.0 * (math.log1p(pop) - lo) / (hi - lo)
    return int(round(max(0.0, min(100.0, v))))


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def build_grid(ds):
    """Downsample the study-area window into a compact density grid."""
    win = from_bounds(STUDY_BBOX["west"], STUDY_BBOX["south"],
                      STUDY_BBOX["east"], STUDY_BBOX["north"],
                      ds.transform).round_offsets().round_lengths()
    fill = ds.nodata
    arr = ds.read(1, window=win, boundless=True, fill_value=fill)
    valid = np.isfinite(arr) & (arr != fill) & (arr >= 0)
    a = np.where(valid, arr.astype("float64"), 0.0)

    rows = (a.shape[0] // BLOCK) * BLOCK
    cols = (a.shape[1] // BLOCK) * BLOCK
    a = a[:rows, :cols]
    grid = a.reshape(rows // BLOCK, BLOCK, cols // BLOCK, BLOCK).sum(axis=(1, 3))

    # cell centre of grid[0,0] in lon/lat
    x0, y0 = ds.transform * (win.col_off + BLOCK / 2, win.row_off + BLOCK / 2)
    x1, _ = ds.transform * (win.col_off + BLOCK * 1.5, win.row_off + BLOCK / 2)
    _, y1 = ds.transform * (win.col_off + BLOCK / 2, win.row_off + BLOCK * 1.5)

    return {
        "origin": [round(x0, 6), round(y0, 6)],   # [lon, lat] of cell (0,0) centre
        "step": [round(x1 - x0, 6), round(y1 - y0, 6)],
        "cols": int(grid.shape[1]),
        "rows": int(grid.shape[0]),
        "values": [int(round(v)) for v in grid.flatten().tolist()],
        "max": int(round(float(grid.max()))),
        "unit": "people per grid cell (~440 m)",
    }


def main():
    raw = json.load(open("pop_raw.json"))
    sites = extract_pop.load_sites()
    coords = {s["id"]: s for s in sites}

    with rasterio.open(SRC) as ds:
        grid = build_grid(ds)

    out_sites = []
    for r in raw:
        pop = r["population_500m"]
        out_sites.append({
            "id": r["id"],
            "population_500m": pop,
            "score": population_score(pop),
            "catchment_cells": r["catchment_cells"],
            "nodata_cells": r["nodata_cells"],
            "lat": coords[r["id"]]["lat"],
            "lng": coords[r["id"]]["lng"],
        })

    dataset = {
        "factor": "population",
        "provenance": {
            "mode": "bundled",
            "source": "WorldPop, University of Southampton",
            "dataset": "khm_ppp_2020.tif (Global 2000-2020, 2020 vintage)",
            "url": "https://data.worldpop.org/GIS/Population/Global_2000_2020/2020/KHM/khm_ppp_2020.tif",
            "metadata_url": "https://data.worldpop.org/GIS/Population/Global_2000_2020/2020/KHM/khm_ppp_2020_metadata.html",
            "vintage": 2020,
            "resolution": "3 arc-second (~100 m at equator; ~91 m x 92 m at Phnom Penh)",
            "crs": "EPSG:4326",
            "licence": "CC BY 4.0",
            "attribution": "WorldPop (www.worldpop.org)",
            "method": ("Random Forest dasymetric mapping (Stevens et al. 2015) "
                       "disaggregating census/administrative unit counts to 100 m cells"),
            "processing": (f"Sum of valid cell values inside a {int(RADIUS_M)} m radius "
                           f"circle around each candidate site centre; nodata (-99999) masked"),
            "normalisation": (f"log1p scaled between fixed bounds {POP_MIN_REF:.0f} and "
                              f"{POP_MAX_REF:.0f} people per {int(RADIUS_M)} m catchment, "
                              f"clamped 0-100 (DATA_STRATEGY.md §15.1)"),
            "catchment_radius_m": RADIUS_M,
            "sha256": sha256(SRC),
            "retrieved": datetime.date.today().isoformat(),
            "limitations": (
                "Modelled estimate, not a census count. WorldPop disaggregates "
                "administrative-unit totals using covariates; values are indicative "
                "population distribution, not measured residents. No nighttime or "
                "seasonal variation is represented."),
        },
        "normalisation": {"min_ref": POP_MIN_REF, "max_ref": POP_MAX_REF, "transform": "log1p"},
        "sites": out_sites,
        "grid": grid,
    }

    json.dump(dataset, open(OUT, "w"), separators=(",", ":"))
    import os
    print("wrote", OUT, os.path.getsize(OUT), "bytes")
    print(f"\n{'site':22s} {'pop@500m':>9s} {'score':>6s}")
    for s in sorted(out_sites, key=lambda x: -x["score"]):
        print(f"{s['id']:22s} {s['population_500m']:9.1f} {s['score']:6d}")
    scores = [s["score"] for s in out_sites]
    print(f"\nscore range {min(scores)}-{max(scores)} | distinct={len(set(scores))} of {len(scores)}")
    print(f"grid {grid['cols']}x{grid['rows']} = {len(grid['values'])} cells, max={grid['max']}")


if __name__ == "__main__":
    main()

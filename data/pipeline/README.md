# data/pipeline: offline data loading (Python)

Loads the open datasets into the PostGIS tables that Prisma created. **Python only inserts rows; it never runs DDL** (ADR-0004). NestJS never calls Python at request time.

## What it loads

Source: the bundles in `data/pipeline/bundles/` (retrieved 2026-11-24 from OpenStreetMap and derived from the WorldPop 2020 raster).

| Dataset | Table | Rows | Licence |
|---|---|---|---|
| `places` | `points_of_interest` | 9,351 | ODbL 1.0 |
| `khan_boundaries` | `geographic_areas` (14 khans under a "Phnom Penh" city row) | 14 | ODbL 1.0 |
| `major_roads` | `road_segments` | 2,478 | ODbL 1.0 |
| `population_grid_2020` | `population_grid_cells` | 29,753 | CC BY 4.0 |

Each dataset gets a `data_sources` row, a `dataset_versions` row (licence, retrieval date, SHA-256 of the bundle file, limitations, `data_mode = bundled`) and an `import_jobs` row with counts. The places dataset also stores the place taxonomy (40 sub-categories) in its version `metadata`.

## Run it

```
cd data/pipeline
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements-dev.txt     # Linux/macOS: .venv/bin/python
docker compose up -d db                                          # from the repo root
cd ../../apps/api && pnpm db:migrate && pnpm db:seed && cd ../../data/pipeline
.venv/Scripts/python load_bundles.py            # loads what is missing, skips what is already loaded
.venv/Scripts/python load_bundles.py --force    # deletes and reloads each dataset
.venv/Scripts/python -m pytest                  # transform tests (no database needed)
```

`DATABASE_URL` comes from the environment or the root `.env`. The script exits non-zero when a loaded row count differs from the bundle's manifest by more than 1%.

## Things to know

- **`subcategory` holds the taxonomy sub id** (`cafe`, `school`, ...) and `category` the parent (`food`, `education`, ...). The business types in `business_categories` list sub ids in `competitor_categories` and `driver_categories`, so spatial queries filter on `subcategory`.
- **Road ids:** the bundle did not keep OSM way ids. `road_segments.source_element_id` is a **negative ordinal** (never a real OSM id) and `source_tags.osmIdRetained` is `false`. A refresh that keeps OSM ids will replace these rows.
- **Population cells** are 0.002 degree squares (about 220 m), only those with at least 0.5 people. An absent cell means below 0.5 people or no data, not a measured zero. Query population with area-weighted intersection (see below).
- **WorldPop retrieval date:** the bundle does not record one, so `retrieved_at` is the bundle build date (2026-11-24). The population dataset label is `2020-100m`.
- OSM place coverage is uneven and a mapped place is not proof it is open. The limitations text is stored on each dataset version and must be shown with results.

## Spatial results checked against 0proto (point BKK1 11.5528, 104.9255)

| Measure | 0proto (JS) | PostGIS | Note |
|---|---|---|---|
| Khan | Boeng Keng Kang | Boeng Keng Kang | same |
| Cafes within 1 km | 116 | 117 | geodesic vs planar distance; one place on the edge |
| Residents within 1 km | 66,809 | 66,243 (area-weighted) | 0.85% apart |
| Residents within 1 km | | 69,984 (cell centroid in buffer) | 4.7% high; do not use this method |

## Refresh scripts (decision D-26, D-69)

The scripts that re-download from Overpass and rebuild the bundles live in `data/pipeline/refresh/` (`fetch_places.py`, `fetch_khans.py`, `fetch_roads.py`, `build_popgrid.py`, `emit_taxonomy.py`, shared `common.py` and `taxonomy.json`). They write the bundle files this loader reads into `data/pipeline/bundles/`. They were moved from the removed `0proto/` folder on 2026-12-22 and only syntax-checked: they need network access (Overpass) or the WorldPop raster `khm_ppp_2020.tif`, which is not stored in git (put it in `data/pipeline/cache/`, and see the 2026-12-22 note in `04_STATE.md`). Run them from `data/pipeline/refresh/`. A changed bundle file changes its SHA-256, so the loader will treat it as a new version.

Not ported: the older Overpass client with disk cache in `legacy/api/app/services/`, and the prototype debug scripts (`dbg*.py`, `probe_*.py`), which stay in git history at `85654a7`.

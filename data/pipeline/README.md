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

Run everything in WSL (AGENTS.md rule 12), never with Windows Python.

```
cd data/pipeline
python -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
docker compose up -d db                                          # from the repo root
cd ../../apps/api && pnpm db:migrate && pnpm db:seed && cd ../../data/pipeline
.venv/bin/python load_bundles.py            # loads what is missing, skips what is already loaded
.venv/bin/python load_bundles.py --force    # deletes and reloads each dataset
.venv/bin/python -m pytest                  # transform tests (no database needed)
```

`DATABASE_URL` comes from the environment or the root `.env`. The script exits non-zero when a loaded row count differs from the bundle's manifest by more than 1%.

## Run order for a full database

Run from `data/pipeline/` in WSL with `.venv/bin/python`. Every loader is idempotent: a second run says "nothing to do". Runs against Neon belong to the owner (AGENTS.md rules 14 and 15): use the direct URL (`DATABASE_URL="$HOSTED"`) and never print it.

| # | Step | Command | Needs |
|---|---|---|---|
| 1 | Schema | `cd apps/api && pnpm exec prisma migrate deploy` | Prisma creates every table, including `sangkats` (`20261222120000_sangkats`) and the places columns `khan_code` and `sangkat_pcode` (`20261222140000_poi_sangkat_codes`). Python never creates schema. |
| 2 | Base datasets | `.venv/bin/python load_bundles.py` | step 1 and `pnpm db:seed` |
| 3 | Water layer (optional) | `.venv/bin/python load_water.py` | step 1; uses `cache/water.json` or fetches from Overpass |
| 4 | Sangkat boundaries | `.venv/bin/python load_sangkats.py` | step 1; also step 2 if the WorldPop version should be recorded in the metadata |
| 5 | Tag places with their sangkat | `.venv/bin/python load_poi_sangkats.py` | steps 2 and 4 |
| 6 | Small streets for the map (D-71) | `.venv/bin/python load_streets.py` | steps 1 and 4 (the sangkats define the boundary rule) |
| 7 | Clean CSV export and quality report | `.venv/bin/python export_clean_csv.py` | all of the above; read only |

## Street network (D-71) and clean CSV export

`bundles/streets.json` holds 39,496 OSM ways (residential, unclassified, living_street, pedestrian, service without driveway, parking_aisle and drive-through), retrieved 2026-12-23, ODbL 1.0. `load_streets.py` stores them as their own dataset `street_network` in `road_segments`, so the five scoring classes in `major_roads` are never touched: streets are for map display only. A way is kept when at least 50% of its length lies inside the 105 sangkats (39,021 kept, 475 dropped). Flags: `--dry-run` (read only), `--check` (read only, 7 checks), `--force` (local only), `--allow-remote` (required for Neon). Everything runs in one transaction and rolls back if a check fails. `refresh/fetch_streets.py` rebuilds the bundle from Overpass, or from an earlier raw file with `--scratch`.

`export_clean_csv.py` (read only) writes `data/export/clean_csv/`: `places_clean.csv`, `sangkats_clean.csv`, `population_cells_clean.csv`, `roads_major_clean.csv`, `streets_small_clean.csv`, `datasets_provenance.csv`, `data_quality_checks.csv` and `data_quality_report.md`. Every row carries source, licence, retrieval date and data class. Rules (`w2o_pipeline/clean.py`, also applied to the database by `load_poi_sangkats.py`): drop places with no location, outside the sanity box or outside every sangkat, and exact duplicates (same sub-category, same name, same 11 m cell); nothing is repaired or guessed, and every drop is counted in the report. Compare local and Neon by running it against each database into two folders and diffing `data_quality_checks.csv` and the row counts.

## Sangkat layer (D-60 to D-68, ADR-0010)

**Inputs** live in `data/pipeline/sangkats/` (tracked in git, so a clone already has them; the folder was called `data2/` until 2026-12-24):

- `sangkat_boundaries_for_database.geojson`: 105 sangkats with population. If it is missing, check the folder with `python3 -I scripts/validate_data2.py data/pipeline/sangkats` (32 checks), then build it with `python3 -I scripts/build_sangkat_geojson.py data/pipeline/sangkats`. The builder refuses to overwrite an existing file unless you add `--force`. Run both from the repo root.
- `cleaned_locations.json`: used only by `load_poi_sangkats.py`, for the inferred segment tags.

**`load_sangkats.py`** fills the `sangkats` table (105 rows, population 2,585,775, 1,803 mapped places) and writes its own `data_sources`, `dataset_versions` (`sangkat_boundaries`) and `import_jobs` rows.

| Command | What it does |
|---|---|
| `load_sangkats.py --dry-run` | Read only. Tests the geometries and says what a real run would do. |
| `load_sangkats.py` | Loads into a **local** database; does nothing if the same file is already loaded. |
| `load_sangkats.py --licence "<licence>"` | Required for any database that is not local. The licence is stored on the source and on the version. Use the text from the source page (the owner gave CC BY-IGO, D-64). |
| `load_sangkats.py --check` | Read only. Runs the 9 post-load checks on the loaded rows. Allowed on any database. |
| `load_sangkats.py --force` | Local only. Deletes this version's rows and reloads. Refused on any other database. |

**`load_poi_sangkats.py`** sets `sangkat_pcode` and `khan_code` on the existing places by `ST_Covers` against `sangkats`: 9,336 of 9,351 places are tagged, and the 15 outside every sangkat stay NULL. For the 1,779 places that the sangkat dataset also lists, it stores the inferred segment in `source_tags` (and `data2_category` on the 140 where it differs). It never changes `category`, `subcategory` or the location; a hash of everything scoring reads is compared across the tagging.

The same run then **cleans the places** with the rules of `w2o_pipeline/clean.py`: a place outside every sangkat, or a later duplicate, stays in the table with `is_active = false` (17 duplicates and 15 outside on the 2026-11-24 bundle). The API reads active places only. When a flag changes, the cached place rows in `city_references` are deleted, so run `references:build` (or restart the API) afterwards. `--check` also verifies the flags. Run this step again after any `load_bundles.py --force`.

| Command | What it does |
|---|---|
| `load_poi_sangkats.py --dry-run` | Read only. Counts what would be tagged and reports places that lie in two sangkats (must be 0). |
| `load_poi_sangkats.py` | Tags the places in a **local** database; does nothing if already tagged. |
| `load_poi_sangkats.py --allow-remote` | Required for a real run on a database that is not local. |
| `load_poi_sangkats.py --check` | Read only. Runs the 9 post-load checks. Allowed on any database. |

**Safety rules in both loaders.** Only a loopback host counts as local; anything unclear counts as remote. Each real run is one transaction, so if a check fails nothing is kept. They refuse to run when the expected totals do not match (105 sangkats, 2,585,775 residents, 1,803 mapped places, 9,351 places). The provenance of the tagging is stored in the sangkat version metadata (`poiTagging`). No `import_jobs` row is added under `places`, because `/datasets` reads its row count from the latest job.

**Example, local database**

```
cd data/pipeline
.venv/bin/python load_sangkats.py --dry-run
.venv/bin/python load_sangkats.py
.venv/bin/python load_poi_sangkats.py --dry-run
.venv/bin/python load_poi_sangkats.py
.venv/bin/python load_sangkats.py --check && .venv/bin/python load_poi_sangkats.py --check
```

The loaders read `DATABASE_URL` from the environment or the root `.env`. For the local Docker database, set it explicitly in the command (see `.env.example`).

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

# Where2Open dataset: Phnom Penh locations and sangkats

Built 2026-12-21 from the team's OpenStreetMap export (19 Dec 2026), OCHA COD-AB sangkat boundaries and
the WorldPop 2020 grid the website already uses. All coordinates are WGS 84 (EPSG:4326), as [longitude, latitude].
Text is UTF-8 (Khmer included).

## Files

| File | What it is | Rows |
|---|---|---|
| `cleaned_locations.json` | GeoJSON points: kept locations in Phnom Penh | 1,803 |
| `locations_outside_phnom_penh.json` | GeoJSON points that fall in no sangkat (kept apart, not deleted) | 78 |
| `updated_phnom_penh_sangkats.geojson` | GeoJSON polygons: sangkats with population, density, data coverage | 105 |
| `population_data.csv` | The same sangkat figures as a table (no geometry) | 105 |
| `competitor_analysis.json` | For each location: same-category places within 250 m / 500 m / 1 km | 1,803 |
| `data_quality_report.json` | What was checked, removed and why | |
| `sangkat_boundaries_for_database.geojson` | Sangkat polygons in the format `load_sangkats.py` loads into PostGIS | 105 |

## Keys for joining

- Sangkat: `sangkat_pcode` in locations = `pcode` in the sangkat files (e.g. `KHM.012.013.001`). Always join on this.
- Khan: `khan_code` (e.g. `boeng_keng_kang`), the same codes as the website's `geographic_areas.code` for khans.
- Location: `osm_id` (e.g. `node/182564`, `way/171309638`), unique.
- Do not join on names: spellings differ between sources.

## Location fields (`cleaned_locations.json`, `properties`)

| Field | Meaning |
|---|---|
| `osm_id` | OpenStreetMap id, unique |
| `display_name` | real name (English, else local, else Khmer); if none: `Unnamed <type> (OSM <id>)` |
| `name`, `name_en`, `name_km` | names as mapped in OSM, null when absent |
| `name_is_fallback` | true when `display_name` is a label, not a real name (235 rows) |
| `category` | standard type: cafe, school, university, office, government, embassy, marketplace, supermarket, convenience, hospital, ... |
| `category_basis` | the OSM tag it came from, e.g. `amenity=cafe` |
| `segment` | list of customer groups the place draws (Students, Office workers, Shoppers, ...); empty for cafés etc. |
| `segment_inferred` | true: the segment is inferred from the type of place, not measured |
| `khan_code`, `sangkat_pcode`, `sangkat`, `sangkat_km` | where the point is |
| `road_distance_m`, `near_big_road`, `nearest_big_road`, `road_tier` | **null for now** (see below) |
| `osm_tags` | all original OSM tags |

## Sangkat fields (`updated_phnom_penh_sangkats.geojson` / `population_data.csv`)

`pcode`, `sangkat`, `sangkat_km`, `khan_code`, `nis_code` (null for Boeng Thum and Prateah Lang: not verified),
`area_km2`, `population`, `population_density` (people per km2), `population_year` (2020), `population_source`,
`mapped_places`, `places_per_km2`, `data_coverage` (High / Medium / Low), `segments` (GeoJSON only).

Data coverage rule: High = at least 30 mapped places and 10 per km2; Medium = at least 10 places or 3 per km2;
otherwise Low. It measures how much OSM data exists, not how many businesses exist.

## Loading into PostgreSQL / PostGIS

The website already stores places and areas in PostGIS. Two ways:

1. Sangkat boundaries into the website database (recommended, already written):
   `cd data/pipeline && python load_sangkats.py` (after `load_bundles.py`), using the repo patch.
2. Quick import of any file for exploration, with GDAL:
   ```
   ogr2ogr -f PostgreSQL PG:"$DATABASE_URL" cleaned_locations.json -nln w2o_locations -lco GEOMETRY_NAME=geom
   ogr2ogr -f PostgreSQL PG:"$DATABASE_URL" updated_phnom_penh_sangkats.geojson -nln w2o_sangkats -nlt MULTIPOLYGON
   ```
   Measure distances with `geography` (or transform to EPSG:32648), never in degrees.

## Limits (say these when you use the data)

- **Road fields are empty** until `python process_data.py` runs on a computer with internet. The old values were
  measured to road centre points and were wrong outside the city centre. Do not reuse them.
- OSM is incomplete, mostly in outer khans; 9 sangkats have no locations. Missing means "not mapped", not "does not exist".
- Segments are inferred from the type of place. There are no ratings or reviews (OSM has none).
- Population is a WorldPop 2020 model estimate, not a census count.

## Licences and credit

- Places: (c) OpenStreetMap contributors, ODbL 1.0. A published copy of this data must stay under ODbL.
- Population: WorldPop (www.worldpop.org), CC BY 4.0.
- Sangkat boundaries: OCHA COD-AB Cambodia (HDX, cod-ab-khm). Check the licence on that page before redistributing.

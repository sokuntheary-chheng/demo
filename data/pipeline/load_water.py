"""Fetches OSM water polygons for Phnom Penh (once) and loads them into water_bodies.

    python load_water.py            # use cache/water.json if it exists, fetch it if not, load what is missing
    python load_water.py --fetch    # fetch again from Overpass first
    python load_water.py --force    # delete and reload the rows
"""

from __future__ import annotations

import argparse
import json
import sys

import psycopg

from w2o_pipeline import water
from w2o_pipeline.config import database_url


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="download again even if the cache exists")
    parser.add_argument("--force", action="store_true", help="delete and reload the rows")
    args = parser.parse_args()

    if args.fetch or not water.CACHE_FILE.is_file():
        print("Fetching water polygons from Overpass (can take a minute)...")
        data = water.fetch()
        water.CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
        water.CACHE_FILE.write_text(json.dumps(data), encoding="utf-8")
    data = json.loads(water.CACHE_FILE.read_text(encoding="utf-8"))
    features = water.parse(data)
    print(f"Parsed {len(features)} water features from {water.CACHE_FILE.name}")

    with psycopg.connect(database_url()) as conn:
        status, inserted = water.load(conn, features, water.CACHE_FILE, force=args.force)
    print(f"{status}: {inserted} water bodies")
    return 0


if __name__ == "__main__":
    sys.exit(main())

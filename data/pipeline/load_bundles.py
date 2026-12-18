"""Load the bundled open datasets into PostGIS. Run from this folder: python load_bundles.py [--force]."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import psycopg

from w2o_pipeline import config, loader


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle-dir", type=Path, default=config.DEFAULT_BUNDLE_DIR)
    parser.add_argument("--force", action="store_true", help="delete and reload datasets that were already imported")
    args = parser.parse_args()

    with psycopg.connect(config.database_url()) as conn:
        results = loader.load_all(conn, args.bundle_dir, config.REPO_ROOT, force=args.force)

    print(f"{'dataset':24s}{'status':10s}{'rows':>9s}{'expected':>10s}")
    for r in results:
        print(f"{r.dataset:24s}{r.status:10s}{r.inserted:>9d}{r.expected if r.expected is not None else '':>10}")
    bad = [r.dataset for r in results if not r.ok]
    if bad:
        print("Row counts differ from the bundle by more than 1%: " + ", ".join(bad), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

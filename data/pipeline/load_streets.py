"""Loads the small streets (D-63) into road_segments as the dataset `street_network`. Inserts only; Prisma owns the schema.

    python load_streets.py --dry-run         # read-only: what a real run would do
    python load_streets.py                   # load into a LOCAL database; does nothing if already loaded
    python load_streets.py --allow-remote    # required for any database that is not local (Neon)
    python load_streets.py --check           # read-only: run the post-load checks on what is loaded
    python load_streets.py --force           # local only: delete this version's rows and reload

Needs the sangkats first (they define the Phnom Penh boundary). The whole load is one transaction: if any check fails,
nothing is kept. The streets are for map display only; the score keeps reading major_roads.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import psycopg

from w2o_pipeline import config, streets

DEFAULT_SOURCE = config.DEFAULT_BUNDLE_DIR / "streets.json"


def print_results(results: list[tuple[bool, str, str]]) -> bool:
    for ok, name, detail in results:
        print(f"[{'PASS' if ok else 'FAIL'}] {name}: {detail}")
    return all(ok for ok, _, _ in results)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--dry-run", action="store_true", help="read only; writes nothing")
    parser.add_argument("--check", action="store_true", help="read only; run the post-load checks on the loaded rows")
    parser.add_argument("--force", action="store_true", help="local only: delete this version's rows and load again")
    parser.add_argument("--allow-remote", action="store_true", help="allow a real load into a database that is not local")
    args = parser.parse_args()

    url = config.database_url()
    kind = streets.target_kind(url)
    read_only = args.dry_run or args.check
    print(f"target: {kind} database" + (" (read only)" if read_only else ""))
    try:
        with psycopg.connect(url) as conn:
            if args.check:
                return 0 if print_results(streets.check_loaded(conn)) else 1
            if not args.source.is_file():
                print(f"Bundle not found: {args.source}", file=sys.stderr)
                return 1
            bundle = streets.bundles.read_bundle(args.source)
            if args.dry_run:
                for line in streets.dry_run(conn, args.source, bundle, kind, args.force):
                    print(line)
                return 0
            outcome = streets.load(conn, args.source, config.REPO_ROOT, bundle, force=args.force, kind=kind, allow_remote=args.allow_remote)
    except streets.Refused as refusal:
        print(f"REFUSED: {refusal}", file=sys.stderr)
        return 2
    except streets.ChecksFailed as failed:
        print_results(failed.results)
        print("Post-load checks failed. The transaction was rolled back; nothing was kept.", file=sys.stderr)
        return 1
    except psycopg.OperationalError:
        print(f"Could not connect to the {kind} database. Check DATABASE_URL (it is not printed here).", file=sys.stderr)
        return 1

    if outcome.status == "skipped":
        print("Already loaded: nothing to do.")
        return 0
    print(f"loaded {outcome.inserted} streets, {outcome.dropped} left out (outside the boundary, or no length)")
    return 0 if print_results(outcome.results or []) else 1


if __name__ == "__main__":
    raise SystemExit(main())

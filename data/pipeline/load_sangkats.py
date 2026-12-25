"""Loads the sangkat boundaries with population into the `sangkats` table (D-60). Inserts only; Prisma owns the schema.

    python load_sangkats.py --dry-run                 # read-only: what a real run would do
    python load_sangkats.py                           # load into a LOCAL database; does nothing if already loaded
    python load_sangkats.py --licence "<licence>"     # required for any database that is not local (Neon)
    python load_sangkats.py --check                   # read-only: run the post-load checks on what is loaded
    python load_sangkats.py --force                   # local only: delete this version's rows and reload

The whole load is one transaction: if any post-load check fails, nothing is kept.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import psycopg

from w2o_pipeline import config, sangkats

DEFAULT_SOURCE = config.REPO_ROOT / "data" / "pipeline" / "sangkats" / "sangkat_boundaries_for_database.geojson"


def print_results(results: list[tuple[bool, str, str]]) -> bool:
    for ok, name, detail in results:
        print(f"[{'PASS' if ok else 'FAIL'}] {name}: {detail}")
    return all(ok for ok, _, _ in results)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--licence", help="licence of the boundary data, as stated on its source page; required for non-local databases")
    parser.add_argument("--dry-run", action="store_true", help="read only; writes nothing")
    parser.add_argument("--check", action="store_true", help="read only; run the post-load checks on the loaded rows")
    parser.add_argument("--force", action="store_true", help="local only: delete this version's rows and load again")
    args = parser.parse_args()

    if not args.source.is_file():
        print(f"Source file not found: {args.source}", file=sys.stderr)
        return 1
    data = sangkats.read_source(args.source)

    url = config.database_url()
    kind = sangkats.target_kind(url)
    read_only = args.dry_run or args.check
    print(f"target: {kind} database" + (" (read only)" if read_only else ""))
    if kind != "local" and not read_only and not args.licence:
        print("REFUSED: this is not a local database and no --licence was given. Nothing was changed.", file=sys.stderr)
        return 2
    if args.force and kind != "local":
        print("REFUSED: --force is only allowed on a local database. Nothing was changed.", file=sys.stderr)
        return 2
    if args.force and not read_only:
        print("WARNING: --force deletes the sangkats rows of this dataset version before loading again.")

    try:
        with psycopg.connect(url) as conn:
            if args.check:
                return 0 if print_results(sangkats.check_loaded(conn, data)) else 1
            if args.dry_run:
                for line in sangkats.dry_run(conn, args.source, data, kind, args.force):
                    print(line)
                return 0
            outcome = sangkats.load(conn, args.source, config.REPO_ROOT, data, licence=args.licence, force=args.force, kind=kind)
    except sangkats.Refused as refusal:
        print(f"REFUSED: {refusal}", file=sys.stderr)
        return 2
    except sangkats.ChecksFailed as failed:
        print_results(failed.results)
        print("Post-load checks failed. The transaction was rolled back; nothing was kept.", file=sys.stderr)
        return 1
    except psycopg.OperationalError:
        print(f"Could not connect to the {kind} database. Check DATABASE_URL (it is not printed here).", file=sys.stderr)
        return 1

    if outcome.status == "skipped":
        print("Already loaded with the same file checksum: nothing to do.")
        return 0
    print(f"loaded {outcome.inserted} sangkats")
    return 0 if print_results(outcome.results or []) else 1


if __name__ == "__main__":
    raise SystemExit(main())

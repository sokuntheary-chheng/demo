"""Tags the existing places with sangkat_pcode and khan_code (D-60, option A). Updates rows only; Prisma owns the schema.

    python load_poi_sangkats.py --dry-run          # read-only: what a real run would change
    python load_poi_sangkats.py                    # local database: tag the places; does nothing if already tagged
    python load_poi_sangkats.py --allow-remote     # required for any database that is not local (Neon)
    python load_poi_sangkats.py --check            # read-only: run the post-load checks on the current state

Needs the sangkats loaded first (load_sangkats.py). The whole run is one transaction: if any check fails, nothing is kept.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import psycopg

from w2o_pipeline import config, poi_sangkats, sangkats

DEFAULT_SOURCE = config.REPO_ROOT / "data" / "pipeline" / "sangkats" / "cleaned_locations.json"


def print_results(results: list[tuple[bool, str, str]]) -> bool:
    for ok, name, detail in results:
        print(f"[{'PASS' if ok else 'FAIL'}] {name}: {detail}")
    return all(ok for ok, _, _ in results)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE, help="sangkats/cleaned_locations.json (inferred segments)")
    parser.add_argument("--dry-run", action="store_true", help="read only; writes nothing")
    parser.add_argument("--check", action="store_true", help="read only; run the post-load checks")
    parser.add_argument("--allow-remote", action="store_true", help="allow a real run on a database that is not local")
    args = parser.parse_args()

    if not args.source.is_file():
        print(f"Source file not found: {args.source}", file=sys.stderr)
        return 1
    data2 = poi_sangkats.read_data2(args.source)

    url = config.database_url()
    kind = sangkats.target_kind(url)
    read_only = args.dry_run or args.check
    print(f"target: {kind} database" + (" (read only)" if read_only else ""))
    if kind != "local" and not read_only and not args.allow_remote:
        print("REFUSED: this is not a local database and --allow-remote was not given. Nothing was changed.", file=sys.stderr)
        return 2

    try:
        with psycopg.connect(url) as conn:
            if args.check:
                return 0 if print_results(poi_sangkats.check_loaded(conn, data2)) else 1
            if args.dry_run:
                for line in poi_sangkats.dry_run(conn, data2):
                    print(line)
                return 0
            outcome = poi_sangkats.apply(conn, data2)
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

    if outcome.status == "unchanged":
        print("Already tagged and nothing differs: nothing to do.")
    else:
        print(f"places tagged or retagged: {outcome.tagged_changed:,}; stale tags cleared: {outcome.cleared:,}; places with new segment tags: {outcome.tags_changed:,}; places switched on or off by cleaning: {outcome.cleaned:,}")
    return 0 if print_results(outcome.results or []) else 1


if __name__ == "__main__":
    raise SystemExit(main())

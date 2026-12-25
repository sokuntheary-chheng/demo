"""Tags the existing places with their sangkat (D-60, option A): sets `sangkat_pcode` and `khan_code` on every place of the
current `places` dataset by a spatial join against `sangkats`, and stores the inferred customer segments from data2 in `source_tags`.

After tagging it applies the cleaning rules of `clean.py`: a place the rules drop is kept but set `is_active = false`, and the
cached city references computed from the places are deleted so the API recomputes them.

Prisma owns the schema, so this module only changes rows. It never changes category, subcategory, location or any dataset
version of the places, and it adds no import job under the places version (the API reads the row count from the latest job).
A run is one transaction: the updates and the post-load checks commit together, and a failed check rolls everything back.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import psycopg

from . import bundles, clean
from .sangkats import ChecksFailed, Refused

PLACES = "places"
SANGKATS = "sangkat_boundaries"
SEGMENT_SOURCE = "data/pipeline/sangkats/cleaned_locations.json"
EXPECTED_PLACES = 9_351
EXPECTED_TAGGED = 9_336
EXPECTED_UNTAGGED = 15
EXPECTED_DATA2_MATCHED = 1_779

Check = tuple[bool, str, str]


@dataclass
class Data2Place:
    element_type: str
    element_id: int
    pcode: str
    category: str
    tags: dict[str, Any]


@dataclass
class Outcome:
    status: str
    tagged_changed: int = 0
    cleared: int = 0
    tags_changed: int = 0
    cleaned: int = 0
    results: list[Check] | None = None


def parse_osm_id(osm_id: str) -> tuple[str, int]:
    """'node/182564' -> ('node', 182564)."""
    kind, _, number = osm_id.partition("/")
    if kind not in ("node", "way", "relation") or not number.isdigit():
        raise ValueError(f"Not an OSM id: {osm_id!r}")
    return kind, int(number)


def read_data2(path: Path) -> list[Data2Place]:
    sha = bundles.sha256_of(path)[:16]
    out = []
    for feature in json.loads(path.read_text(encoding="utf-8"))["features"]:
        p = feature["properties"]
        kind, number = parse_osm_id(p["osm_id"])
        out.append(
            Data2Place(
                kind, number, p["sangkat_pcode"], p["category"],
                {
                    "segment": p.get("segment") or [],
                    "segment_inferred": bool(p.get("segment_inferred")),
                    "segment_source": SEGMENT_SOURCE,
                    "segment_source_sha256": sha,
                    "data2_category": p["category"],
                },
            )
        )
    return out


def _current_version(cur: psycopg.Cursor, name: str) -> str:
    cur.execute(
        """SELECT v.id FROM dataset_versions v
             JOIN import_jobs j ON j.dataset_version_id = v.id AND j.status = 'completed'
            WHERE v.dataset_name = %s ORDER BY v.retrieved_at DESC, j.completed_at DESC LIMIT 1""",
        (name,),
    )
    row = cur.fetchone()
    if row is None:
        raise Refused(f"the {name} dataset is not loaded")
    return str(row[0])


def inactive_ids(rows: list[dict[str, Any]]) -> set[str]:
    """Ids of the places the cleaning rules drop. `rows` must be sorted by OSM id so the first duplicate is kept."""
    kept, _ = clean.clean_places(rows)
    return {r["id"] for r in rows} - {r["id"] for r in kept}


def _cleaning_plan(cur: psycopg.Cursor, places: str) -> tuple[set[str], set[str]]:
    """(ids the rules drop, ids currently inactive)."""
    cur.execute(
        """SELECT id::text, name, category, subcategory, ST_Y(location::geometry), ST_X(location::geometry), sangkat_pcode, is_active
             FROM points_of_interest WHERE dataset_version_id = %s::uuid
            ORDER BY source_element_type, source_element_id""",
        (places,),
    )
    keys = ("id", "name", "category", "subcategory", "lat", "lng", "sangkat_pcode", "is_active")
    rows = [dict(zip(keys, r)) for r in cur.fetchall()]
    return inactive_ids(rows), {r["id"] for r in rows if not r["is_active"]}


def clean_loaded(cur: psycopg.Cursor, places: str) -> int:
    """Sets `is_active` from the cleaning rules. Returns how many places changed."""
    drop, inactive = _cleaning_plan(cur, places)
    changed = drop ^ inactive
    if not changed:
        return 0
    cur.execute("UPDATE points_of_interest SET is_active = NOT (id = ANY(%s::uuid[])) WHERE id = ANY(%s::uuid[])", (list(drop), list(changed)))
    cur.execute("DELETE FROM city_references WHERE dataset_versions ->> 'places' = %s", (places,))
    return len(changed)


def cleaning_check(cur: psycopg.Cursor, places: str) -> Check:
    drop, inactive = _cleaning_plan(cur, places)
    return (drop == inactive, "inactive places are exactly the ones the cleaning rules drop", f"{len(inactive):,} inactive, {len(drop):,} expected")


def versions(cur: psycopg.Cursor) -> tuple[str, str]:
    places, sangkats = _current_version(cur, PLACES), _current_version(cur, SANGKATS)
    cur.execute("SELECT count(*) FROM sangkats WHERE dataset_version_id = %s::uuid", (sangkats,))
    if cur.fetchone()[0] == 0:
        raise Refused("the sangkats table has no rows for the current sangkat dataset version")
    return places, sangkats


def snapshot(cur: psycopg.Cursor, places: str) -> str:
    """Hash of everything scoring reads. It must be identical before and after."""
    cur.execute(
        """SELECT count(*), md5(string_agg(id::text || '|' || coalesce(category, '') || '|' || coalesce(subcategory, '') || '|' ||
                                             coalesce(ST_AsText(location::geometry), '') || '|' || is_active::text, ',' ORDER BY id))
             FROM points_of_interest WHERE dataset_version_id = %s::uuid""",
        (places,),
    )
    count, digest = cur.fetchone()
    return f"{count}:{digest}"


def overlaps(cur: psycopg.Cursor, places: str, sangkats: str) -> int:
    cur.execute(
        """SELECT count(*) FROM (SELECT p.id FROM points_of_interest p
                 JOIN sangkats s ON s.dataset_version_id = %s::uuid AND ST_Covers(s.boundary, p.location::geometry)
                WHERE p.dataset_version_id = %s::uuid GROUP BY p.id HAVING count(*) > 1) t""",
        (sangkats, places),
    )
    return cur.fetchone()[0]


def plan(cur: psycopg.Cursor, places: str, sangkats: str) -> dict[str, int]:
    cur.execute(
        """SELECT count(*),
                  count(*) FILTER (WHERE c.pcode IS NOT NULL),
                  count(*) FILTER (WHERE c.pcode IS NULL),
                  count(*) FILTER (WHERE c.pcode IS NOT NULL AND (p.sangkat_pcode IS DISTINCT FROM c.pcode OR p.khan_code IS DISTINCT FROM c.khan_code)),
                  count(*) FILTER (WHERE c.pcode IS NULL AND (p.sangkat_pcode IS NOT NULL OR p.khan_code IS NOT NULL))
             FROM points_of_interest p
             LEFT JOIN LATERAL (SELECT s.pcode, s.khan_code FROM sangkats s
                                 WHERE s.dataset_version_id = %s::uuid AND ST_Covers(s.boundary, p.location::geometry) LIMIT 1) c ON true
            WHERE p.dataset_version_id = %s::uuid""",
        (sangkats, places),
    )
    total, inside, outside, to_tag, to_clear = cur.fetchone()
    return {"places": total, "inside": inside, "outside": outside, "to_tag": to_tag, "to_clear": to_clear}


def _data2_arrays(data2: list[Data2Place]) -> tuple[list[str], list[int], list[str]]:
    return [d.element_type for d in data2], [d.element_id for d in data2], [d.pcode for d in data2]


def run_checks(cur: psycopg.Cursor, places: str, sangkats: str, data2: list[Data2Place], before: str | None) -> list[Check]:
    cur.execute(
        """SELECT count(*), count(*) FILTER (WHERE sangkat_pcode IS NOT NULL), count(*) FILTER (WHERE sangkat_pcode IS NULL),
                  count(*) FILTER (WHERE (sangkat_pcode IS NULL) <> (khan_code IS NULL))
             FROM points_of_interest WHERE dataset_version_id = %s::uuid""",
        (places,),
    )
    total, tagged, untagged, half = cur.fetchone()

    cur.execute(
        """SELECT count(*) FROM points_of_interest p
             LEFT JOIN LATERAL (SELECT s.pcode, s.khan_code FROM sangkats s
                                 WHERE s.dataset_version_id = %s::uuid AND ST_Covers(s.boundary, p.location::geometry) LIMIT 1) c ON true
            WHERE p.dataset_version_id = %s::uuid AND (p.sangkat_pcode IS DISTINCT FROM c.pcode OR p.khan_code IS DISTINCT FROM c.khan_code)""",
        (sangkats, places),
    )
    disagree = cur.fetchone()[0]

    cur.execute("SELECT count(*) FROM points_of_interest WHERE dataset_version_id <> %s::uuid AND sangkat_pcode IS NOT NULL", (places,))
    other_versions = cur.fetchone()[0]

    types, ids, pcodes = _data2_arrays(data2)
    cur.execute(
        """SELECT count(*), count(*) FILTER (WHERE p.sangkat_pcode IS DISTINCT FROM d.pc)
             FROM unnest(%s::text[], %s::bigint[], %s::text[]) AS d(t, i, pc)
             JOIN points_of_interest p ON p.dataset_version_id = %s::uuid AND p.source_element_type = d.t::"ElementType" AND p.source_element_id = d.i""",
        (types, ids, pcodes, places),
    )
    matched, mismatched = cur.fetchone()

    sha = data2[0].tags["segment_source_sha256"] if data2 else ""
    cur.execute(
        "SELECT count(*) FROM points_of_interest WHERE dataset_version_id = %s::uuid AND source_tags ->> 'segment_source_sha256' = %s",
        (places, sha),
    )
    with_segment = cur.fetchone()[0]
    after = snapshot(cur, places)

    results = [
        (total == EXPECTED_PLACES, f"{EXPECTED_PLACES:,} places in the dataset", f"{total:,}"),
        (tagged == EXPECTED_TAGGED, f"{EXPECTED_TAGGED:,} places tagged with a sangkat", f"{tagged:,}"),
        (untagged == EXPECTED_UNTAGGED, f"{EXPECTED_UNTAGGED} places outside every sangkat stay NULL", f"{untagged}"),
        (disagree == 0, "every tag equals the spatial join (pcode and khan_code); no stale tag", f"{disagree} differ"),
        (half == 0, "sangkat_pcode and khan_code are set together or not at all", f"{half} half-set"),
        (other_versions == 0, "no place of another dataset version was tagged", f"{other_versions} tagged"),
        (matched == EXPECTED_DATA2_MATCHED, f"{EXPECTED_DATA2_MATCHED:,} data2 places found by OSM id", f"{matched:,}"),
        (mismatched == 0, "data2 sangkat_pcode equals the tag on every matched place", f"{mismatched} differ"),
        (with_segment == matched, "every matched place carries the inferred segment tags", f"{with_segment:,} of {matched:,}"),
    ]
    if before is not None:
        results.append((before == after, "category, subcategory, location and is_active are unchanged", "identical" if before == after else "CHANGED"))
    return results


def check_loaded(conn: psycopg.Connection, data2: list[Data2Place]) -> list[Check]:
    conn.read_only = True
    with conn.transaction(), conn.cursor() as cur:
        places, sangkats = versions(cur)
        return run_checks(cur, places, sangkats, data2, None) + [cleaning_check(cur, places)]


def dry_run(conn: psycopg.Connection, data2: list[Data2Place]) -> list[str]:
    conn.read_only = True
    with conn.transaction(), conn.cursor() as cur:
        places, sangkats = versions(cur)
        p = plan(cur, places, sangkats)
        types, ids, pcodes = _data2_arrays(data2)
        cur.execute(
            """SELECT count(*), count(*) FILTER (WHERE c.pcode = d.pc)
                 FROM unnest(%s::text[], %s::bigint[], %s::text[]) AS d(t, i, pc)
                 JOIN points_of_interest p ON p.dataset_version_id = %s::uuid AND p.source_element_type = d.t::"ElementType" AND p.source_element_id = d.i
                 LEFT JOIN LATERAL (SELECT s.pcode FROM sangkats s WHERE s.dataset_version_id = %s::uuid AND ST_Covers(s.boundary, p.location::geometry) LIMIT 1) c ON true""",
            (types, ids, pcodes, places, sangkats),
        )
        matched, agree = cur.fetchone()
        return [
            f"places in the current dataset: {p['places']:,} (expected {EXPECTED_PLACES:,})",
            f"inside exactly one sangkat: {p['inside']:,}; outside every sangkat: {p['outside']:,}; inside more than one: {overlaps(cur, places, sangkats)}",
            f"a real run would tag {p['to_tag']:,} places and clear {p['to_clear']:,} stale tags",
            f"data2 places found in the dataset: {matched:,} of {len(data2):,}; their data2 sangkat_pcode equals the spatial join on {agree:,}",
            f"a real run would add inferred-segment tags to {matched:,} places",
            "cleaning: " + _cleaning_line(cur, places),
        ]


def _cleaning_line(cur: psycopg.Cursor, places: str) -> str:
    drop, inactive = _cleaning_plan(cur, places)
    note = "" if p_tagged(cur, places) else " (places are not tagged yet, so this count is not meaningful before a real run)"
    return f"{len(drop):,} places fail the rules; {len(inactive):,} are inactive now{note}"


def p_tagged(cur: psycopg.Cursor, places: str) -> bool:
    cur.execute("SELECT EXISTS (SELECT 1 FROM points_of_interest WHERE dataset_version_id = %s::uuid AND sangkat_pcode IS NOT NULL)", (places,))
    return cur.fetchone()[0]


def apply(conn: psycopg.Connection, data2: list[Data2Place]) -> Outcome:
    with conn.transaction(), conn.cursor() as cur:
        places, sangkats = versions(cur)
        n_overlap = overlaps(cur, places, sangkats)
        if n_overlap:
            raise Refused(f"{n_overlap} places lie inside more than one sangkat; the join would be ambiguous")
        before = snapshot(cur, places)
        p = plan(cur, places, sangkats)
        sha = data2[0].tags["segment_source_sha256"] if data2 else ""

        cur.execute(
            """UPDATE points_of_interest p SET sangkat_pcode = s.pcode, khan_code = s.khan_code
                 FROM sangkats s
                WHERE p.dataset_version_id = %(places)s::uuid AND s.dataset_version_id = %(sangkats)s::uuid
                  AND ST_Covers(s.boundary, p.location::geometry)
                  AND (p.sangkat_pcode IS DISTINCT FROM s.pcode OR p.khan_code IS DISTINCT FROM s.khan_code)""",
            {"places": places, "sangkats": sangkats},
        )
        tagged_changed = cur.rowcount
        cur.execute(
            """UPDATE points_of_interest p SET sangkat_pcode = NULL, khan_code = NULL
                WHERE p.dataset_version_id = %(places)s::uuid AND (p.sangkat_pcode IS NOT NULL OR p.khan_code IS NOT NULL)
                  AND NOT EXISTS (SELECT 1 FROM sangkats s WHERE s.dataset_version_id = %(sangkats)s::uuid AND ST_Covers(s.boundary, p.location::geometry))""",
            {"places": places, "sangkats": sangkats},
        )
        cleared = cur.rowcount

        cur.executemany(
            """UPDATE points_of_interest
                  SET source_tags = (source_tags - 'data2_category') ||
                                    (%(tags)s::jsonb - CASE WHEN subcategory = %(category)s THEN 'data2_category' ELSE '' END)
                WHERE dataset_version_id = %(places)s::uuid AND source_element_type = %(type)s::"ElementType" AND source_element_id = %(id)s
                  AND source_tags ->> 'segment_source_sha256' IS DISTINCT FROM %(sha)s""",
            [{"tags": json.dumps(d.tags), "category": d.category, "places": places, "type": d.element_type, "id": d.element_id, "sha": sha} for d in data2],
        )
        tags_changed = cur.rowcount

        results = run_checks(cur, places, sangkats, data2, before)
        cleaned = clean_loaded(cur, places)
        results.append(cleaning_check(cur, places))
        if not all(ok for ok, _, _ in results):
            raise ChecksFailed(results)
        changed = bool(tagged_changed or cleared or tags_changed or cleaned)
        if changed:
            cur.execute(
                "UPDATE dataset_versions SET metadata = jsonb_set(metadata, '{poiTagging}', %s::jsonb) WHERE id = %s::uuid",
                (
                    json.dumps({"placesDatasetVersionId": places, "tagged": p["inside"], "untagged": p["outside"],
                                "inactiveByCleaning": len(_cleaning_plan(cur, places)[0]),
                                "segmentSource": SEGMENT_SOURCE, "segmentSourceSha256": sha, "loader": "data/pipeline/load_poi_sangkats.py"}),
                    sangkats,
                ),
            )
        status = "updated" if changed else "unchanged"
        return Outcome(status, tagged_changed, cleared, tags_changed, cleaned, results)

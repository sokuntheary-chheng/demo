"""Exports the loaded open data as clean CSV files plus a data-quality report. Read only: it never writes to the database.

    python export_clean_csv.py                       # writes to data/export/clean_csv/
    python export_clean_csv.py --out some/folder

Every row carries source, licence, retrieval date and data class (open), so a file is self-describing (E-2, rule 4).
A row is kept as it is or dropped and counted; no value is repaired or invented. Rules: w2o_pipeline/clean.py.
Files use UTF-8 with a byte-order mark so Excel reads Khmer names correctly, and LF line endings.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
from collections import Counter
from pathlib import Path
from typing import Any, Iterable

import psycopg
from psycopg.rows import dict_row

from w2o_pipeline import clean, config

DEFAULT_OUT = config.REPO_ROOT / "data" / "export" / "clean_csv"
DATASETS = ("places", "major_roads", "street_network", "population_grid_2020", "sangkat_boundaries")
USED_FOR = {
    "places": "competitors, customer-magnet places, facilities and bus stops (scored)",
    "major_roads": "nearest major road and road length (scored)",
    "street_network": "map display only; never in a score (D-63)",
    "population_grid_2020": "residents within the radius (scored)",
    "sangkat_boundaries": "area explorer and place tagging; not in a score",
}


def write_csv(path: Path, columns: list[str], rows: Iterable[dict[str, Any]]) -> int:
    count = 0
    with path.open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=columns, lineterminator="\n", extrasaction="ignore")
        writer.writeheader()
        for row in rows:
            writer.writerow(row)
            count += 1
    return count


def sha256_of(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def versions(cur: psycopg.Cursor) -> dict[str, dict[str, Any]]:
    cur.execute(
        """SELECT DISTINCT ON (v.dataset_name) v.id::text AS id, v.dataset_name AS dataset, s.name AS source, v.license_name AS licence,
                  v.version_label AS version, v.retrieved_at::date::text AS retrieved, v.reference_year, v.limitations,
                  j.records_inserted AS rows
             FROM dataset_versions v JOIN data_sources s ON s.id = v.data_source_id
             JOIN import_jobs j ON j.dataset_version_id = v.id AND j.status = 'completed'
            WHERE v.dataset_name = ANY(%s)
            ORDER BY v.dataset_name, v.retrieved_at DESC, j.completed_at DESC""",
        (list(DATASETS),),
    )
    return {r["dataset"]: r for r in cur.fetchall()}


def prov(v: dict[str, Any]) -> dict[str, Any]:
    return {"source": v["source"], "licence": v["licence"], "retrieved": v["retrieved"], "data_class": "open"}


def export_places(cur: psycopg.Cursor, v: dict[str, Any], out: Path) -> tuple[list[dict[str, Any]], dict[str, int], int, list[dict[str, Any]]]:
    cur.execute(
        """SELECT p.source_element_type AS osm_type, p.source_element_id AS osm_id, p.name, p.category, p.subcategory,
                  ST_Y(p.location::geometry) AS lat, ST_X(p.location::geometry) AS lng,
                  p.sangkat_pcode, s.name AS sangkat, p.khan_code, p.is_active
             FROM points_of_interest p LEFT JOIN sangkats s ON s.pcode = p.sangkat_pcode
            WHERE p.dataset_version_id = %s::uuid
            ORDER BY p.source_element_type, p.source_element_id""",
        (v["id"],),
    )
    raw = cur.fetchall()
    v["active"] = sum(1 for r in raw if r["is_active"])
    kept, dropped = clean.clean_places(raw)
    rows = [
        {
            "osm_type": r["osm_type"], "osm_id": r["osm_id"], "name": r["name"], "has_name": "yes" if r["name"] else "no",
            "category": r["category"], "subcategory": r["subcategory"], "business_group": r["group"],
            "lat": f"{r['lat']:.6f}", "lng": f"{r['lng']:.6f}", "sangkat_pcode": r["sangkat_pcode"], "sangkat": r["sangkat"],
            "khan_code": r["khan_code"], **prov(v),
        }
        for r in kept
    ]
    cols = ["osm_type", "osm_id", "name", "has_name", "category", "subcategory", "business_group", "lat", "lng",
            "sangkat_pcode", "sangkat", "khan_code", "source", "licence", "retrieved", "data_class"]
    write_csv(out / "places_clean.csv", cols, rows)
    return kept, dict(dropped), len(raw), rows


def export_sangkats(cur: psycopg.Cursor, versions_: dict[str, dict[str, Any]], places_kept: list[dict[str, Any]], out: Path) -> list[dict[str, Any]]:
    counts: dict[str, Counter] = {}
    for p in places_kept:
        slot = counts.setdefault(p["sangkat_pcode"], Counter())
        slot["places"] += 1
        slot[p["group"]] += 1
    cur.execute(
        """WITH major AS (
             SELECT s.pcode, coalesce(sum(ST_Length(ST_Intersection(r.geometry, s.boundary)::geography)), 0) / 1000 AS km
               FROM sangkats s LEFT JOIN road_segments r ON r.dataset_version_id = %(major)s::uuid AND r.geometry && s.boundary AND ST_Intersects(r.geometry, s.boundary)
              GROUP BY s.pcode),
           small AS (
             SELECT s.pcode, coalesce(sum(ST_Length(ST_Intersection(r.geometry, s.boundary)::geography)), 0) / 1000 AS km
               FROM sangkats s LEFT JOIN road_segments r ON r.dataset_version_id = %(streets)s::uuid AND r.geometry && s.boundary AND ST_Intersects(r.geometry, s.boundary)
              GROUP BY s.pcode)
           SELECT s.pcode, s.name, s.name_km, s.khan_code, s.population, s.population_year, s.area_km2,
                  round(major.km::numeric, 2) AS major_road_km, round(small.km::numeric, 2) AS small_street_km, s.data_coverage
             FROM sangkats s JOIN major ON major.pcode = s.pcode JOIN small ON small.pcode = s.pcode
            ORDER BY s.pcode""",
        {"major": versions_["major_roads"]["id"], "streets": versions_["street_network"]["id"]},
    )
    rows = cur.fetchall()
    sv = versions_["sangkat_boundaries"]
    for r in rows:
        c = counts.get(r["pcode"], Counter())
        r.update(places=c["places"], cafes=c["cafe"], restaurants=c["restaurant"], marts=c["mart"], markets_malls=c["market"])
        r["density_per_km2"] = round(r["population"] / float(r["area_km2"])) if r["area_km2"] else ""
        r["cafes_per_10k"] = round(r["cafes"] * 10000 / r["population"], 2) if r["population"] else ""
        r.update(prov(sv))
    cols = ["pcode", "name", "name_km", "khan_code", "population", "population_year", "area_km2", "density_per_km2", "places", "cafes",
            "restaurants", "marts", "markets_malls", "cafes_per_10k", "major_road_km", "small_street_km", "data_coverage", "source", "licence", "retrieved", "data_class"]
    write_csv(out / "sangkats_clean.csv", cols, rows)
    return rows


def export_population(cur: psycopg.Cursor, v: dict[str, Any], out: Path) -> dict[str, Any]:
    cur.execute(
        """SELECT c.cell_identifier AS cell_id, round(ST_X(ST_Centroid(c.geometry))::numeric, 6) AS lng,
                  round(ST_Y(ST_Centroid(c.geometry))::numeric, 6) AS lat, round(c.population_estimate::numeric, 3) AS population,
                  c.reference_year AS year, s.pcode AS sangkat_pcode
             FROM population_grid_cells c LEFT JOIN sangkats s ON ST_Covers(s.boundary, ST_Centroid(c.geometry))
            WHERE c.dataset_version_id = %s::uuid AND c.population_estimate IS NOT NULL AND c.population_estimate >= 0
            ORDER BY c.cell_identifier""",
        (v["id"],),
    )
    rows = cur.fetchall()
    for r in rows:
        r["in_phnom_penh"] = "yes" if r["sangkat_pcode"] else "no"
        r.update(prov(v))
    write_csv(out / "population_cells_clean.csv", ["cell_id", "lng", "lat", "population", "year", "in_phnom_penh", "sangkat_pcode", "source", "licence", "retrieved", "data_class"], rows)
    cur.execute("SELECT count(*) AS n FROM population_grid_cells WHERE dataset_version_id = %s::uuid", (v["id"],))
    inside = [r for r in rows if r["sangkat_pcode"]]
    return {"loaded": cur.fetchone()["n"], "exported": len(rows), "people": sum(float(r["population"]) for r in rows),
            "inside_cells": len(inside), "inside_people": sum(float(r["population"]) for r in inside)}


def export_roads(cur: psycopg.Cursor, v: dict[str, Any], out: Path, filename: str, scored: bool) -> dict[str, Any]:
    cur.execute(
        """SELECT source_element_id AS osm_way_id, name, road_type, round(ST_Length(geometry::geography)::numeric, 1) AS length_m,
                  round(ST_Y(ST_StartPoint(geometry))::numeric, 6) AS start_lat, round(ST_X(ST_StartPoint(geometry))::numeric, 6) AS start_lng,
                  round(ST_Y(ST_EndPoint(geometry))::numeric, 6) AS end_lat, round(ST_X(ST_EndPoint(geometry))::numeric, 6) AS end_lng,
                  ST_AsText(geometry, 5) AS geometry_wkt, source_tags->>'service' AS service
             FROM road_segments WHERE dataset_version_id = %s::uuid AND ST_Length(geometry::geography) > 0
            ORDER BY source_element_id""",
        (v["id"],),
    )
    rows = cur.fetchall()
    by_class: dict[str, list[float]] = {}
    for r in rows:
        r["has_real_osm_id"] = "no (ordinal)" if r["osm_way_id"] < 0 else "yes"
        r["used_in_score"] = "yes" if scored else "no"
        r.update(prov(v))
        slot = by_class.setdefault(r["road_type"], [0, 0.0])
        slot[0] += 1
        slot[1] += float(r["length_m"]) / 1000
    cols = ["osm_way_id", "has_real_osm_id", "name", "road_type", "service", "length_m", "start_lat", "start_lng", "end_lat", "end_lng",
            "geometry_wkt", "used_in_score", "source", "licence", "retrieved", "data_class"]
    write_csv(out / filename, cols, rows)
    return {"rows": len(rows), "by_class": {k: (n, round(km, 1)) for k, (n, km) in sorted(by_class.items())}}


def export_provenance(versions_: dict[str, dict[str, Any]], out: Path) -> None:
    rows = [
        {"dataset": name, "source": v["source"], "licence": v["licence"], "version": v["version"], "retrieved": v["retrieved"],
         "reference_year": v["reference_year"] or "", "rows_loaded": v["rows"], "used_for": USED_FOR[name], "limitations": v["limitations"] or "",
         "data_class": "open"}
        for name, v in ((n, versions_[n]) for n in DATASETS)
    ]
    write_csv(out / "datasets_provenance.csv", list(rows[0]), rows)


def checks_for(out: Path, versions_: dict[str, dict[str, Any]], places_kept: list[dict[str, Any]], dropped: dict[str, int], raw_places: int,
               sangkat_rows: list[dict[str, Any]], population: dict[str, Any], major: dict[str, Any], small: dict[str, Any]) -> list[tuple[bool, str, str]]:
    checks: list[tuple[bool, str, str]] = []

    def add(ok: bool, name: str, detail: str) -> None:
        checks.append((bool(ok), name, detail))

    ids = [(r["osm_type"], r["osm_id"]) for r in places_kept]
    add(len(ids) == len(set(ids)), "places: unique OSM ids", f"{len(ids)} rows")
    add(len(places_kept) + sum(dropped.values()) == raw_places, "places: every row kept or counted", f"{len(places_kept)} kept + {sum(dropped.values())} dropped = {raw_places}")
    add(all(r["sangkat_pcode"] for r in places_kept), "places: every kept place is inside a sangkat", "")
    add(all(r["subcategory"] and r["category"] for r in places_kept), "places: every row has a category", "")
    active = versions_["places"]["active"]
    add(active == len(places_kept), "places: the system's active places equal the exported rows", f"{active} active, {len(places_kept)} exported")
    groups = {g: sum(1 for r in places_kept if r["group"] == g) for g in ("cafe", "restaurant", "mart")}
    add(all(n > 0 for n in groups.values()), "places: cafe, restaurant and mart all present", str(groups))
    add(len(sangkat_rows) == 105, "sangkats: 105 rows", str(len(sangkat_rows)))
    add(sum(r["cafes"] for r in sangkat_rows) == groups["cafe"], "sangkats: café counts add up to the places file", f"{sum(r['cafes'] for r in sangkat_rows)} = {groups['cafe']}")
    add(population["exported"] == population["loaded"], "population: no cell dropped", f"{population['exported']} of {population['loaded']} cells")
    add(population["inside_cells"] > 0, "population: cells inside Phnom Penh flagged",
        f"{population['inside_cells']} inside, {population['exported'] - population['inside_cells']} outside (kept, flagged in_phnom_penh = no)")
    add(major["rows"] == versions_["major_roads"]["rows"], "major roads: all exported", f"{major['rows']} rows")
    add(set(major["by_class"]) <= {"motorway", "trunk", "primary", "secondary", "tertiary"}, "major roads: only the five scoring classes", str(sorted(major["by_class"])))
    add(small["rows"] == versions_["street_network"]["rows"], "streets: all exported", f"{small['rows']} rows")
    add(not (set(small["by_class"]) & {"motorway", "trunk", "primary", "secondary", "tertiary"}), "streets: none of the scoring classes", str(sorted(small["by_class"])))
    for name in DATASETS:
        v = versions_[name]
        add(bool(v["source"] and v["licence"] and v["retrieved"]), f"provenance: {name} has source, licence and date", f"{v['source']} | {v['licence']} | {v['retrieved']}")
    return checks


def write_report(out: Path, versions_: dict[str, dict[str, Any]], places_kept: list[dict[str, Any]], dropped: dict[str, int], raw_places: int,
                 sangkat_rows: list[dict[str, Any]], population: dict[str, Any], major: dict[str, Any], small: dict[str, Any],
                 checks: list[tuple[bool, str, str]]) -> None:
    names = clean.null_counts(places_kept, ["name"])["name"]
    zero = {g: sum(1 for r in sangkat_rows if r[col] == 0) for g, col in (("cafe", "cafes"), ("restaurant", "restaurants"), ("mart", "marts"))}
    lines = ["# Data quality report", "", "Generated by `data/pipeline/export_clean_csv.py` (read only). Open data only; no synthetic rows.", "",
             "## Datasets", "", "| Dataset | Source | Licence | Version | Retrieved | Rows | Used for |", "|---|---|---|---|---|---|---|"]
    for name in DATASETS:
        v = versions_[name]
        lines.append(f"| {name} | {v['source']} | {v['licence']} | {v['version']} | {v['retrieved']} | {v['rows']} | {USED_FOR[name]} |")
    lines += ["", "## Places", "", f"- Loaded places: {raw_places}. Active in the system: {versions_['places']['active']}. Exported: {len(places_kept)}.",
              "- Dropped (reason: count): " + (", ".join(f"{k}: {n}" for k, n in sorted(dropped.items())) or "none"),
              f"- Exported places without a name: {names} (kept, flagged `has_name = no`)."]
    lines.append("- mart = convenience stores and supermarkets, the places the Convenience Store type treats as competitors (checked 2026-12-23). Traditional markets and malls are counted apart as `markets_malls`.")
    for g in ("cafe", "restaurant", "mart"):
        lines.append(f"- {g}: {sum(1 for r in places_kept if r['group'] == g)} places; {zero[g]} of {len(sangkat_rows)} sangkats have none.")
    lines += ["", "Coverage note: OpenStreetMap is uneven. A sangkat with 0 places is usually under-mapped, not empty; the app marks such areas Low coverage and gives no verdict.", "",
              "## Roads and streets", "", "| Dataset | Class | Ways | km |", "|---|---|---|---|"]
    for label, data in (("major_roads (scored)", major), ("street_network (display only)", small)):
        for cls, (n, km) in data["by_class"].items():
            lines.append(f"| {label} | {cls} | {n} | {km} |")
    lines += ["", "Major-road ids are negative ordinals, not OSM ids (the bundle did not keep them). Street ids are real OSM way ids.", "",
              "## Population", "", f"- WorldPop cells exported: {population['exported']} of {population['loaded']}; total {round(population['people']):,} people (model estimate, reference year 2020).",
              f"- Cells whose centre lies inside a sangkat: {population['inside_cells']}, holding {round(population['inside_people']):,} people. The rest of the grid lies outside the city boundary (flagged `in_phnom_penh = no`, kept because the score uses them near the edge).",
              f"- Sangkat population (COD-AB figures): {sum(r['population'] for r in sangkat_rows):,}. It is calculated from the same WorldPop 2020 grid (cells weighted by their share inside each sangkat), so it matches the inside-the-city total; it is a model estimate, not a census count.", "",
              "## Checks", "", "| Result | Check | Detail |", "|---|---|---|"]
    lines += [f"| {'PASS' if ok else 'FAIL'} | {name} | {detail} |" for ok, name, detail in checks]
    (out / "data_quality_report.md").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    write_csv(out / "data_quality_checks.csv", ["result", "check", "detail"], [{"result": "PASS" if ok else "FAIL", "check": n, "detail": d} for ok, n, d in checks])


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with psycopg.connect(config.database_url(), row_factory=dict_row) as conn, conn.cursor() as cur:
        conn.read_only = True
        versions_ = versions(cur)
        missing = [n for n in DATASETS if n not in versions_]
        if missing:
            print(f"Missing datasets: {missing}. Load them first (see README run order).")
            return 1
        places_kept, dropped, raw_places, _ = export_places(cur, versions_["places"], args.out)
        sangkat_rows = export_sangkats(cur, versions_, places_kept, args.out)
        population = export_population(cur, versions_["population_grid_2020"], args.out)
        major = export_roads(cur, versions_["major_roads"], args.out, "roads_major_clean.csv", scored=True)
        small = export_roads(cur, versions_["street_network"], args.out, "streets_small_clean.csv", scored=False)
    export_provenance(versions_, args.out)
    checks = checks_for(args.out, versions_, places_kept, dropped, raw_places, sangkat_rows, population, major, small)
    write_report(args.out, versions_, places_kept, dropped, raw_places, sangkat_rows, population, major, small, checks)
    for f in sorted(args.out.glob("*")):
        print(f"{f.name:30s}{f.stat().st_size / 1e6:8.2f} MB  sha256 {sha256_of(f)[:12]}")
    failed = [n for ok, n, _ in checks if not ok]
    print(("FAILED checks: " + "; ".join(failed)) if failed else f"all {len(checks)} checks passed")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())

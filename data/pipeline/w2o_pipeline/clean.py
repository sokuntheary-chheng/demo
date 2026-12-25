"""Pure cleaning rules for the CSV export (no database, no files), so every rule can be tested.

A rule never invents or repairs a value: a row is kept as it is, or dropped and counted in the quality report.
"""

from __future__ import annotations

import re
from collections import Counter
from typing import Any, Iterable

GROUPS = {
    "cafe": ("cafe", "tea_shop"),
    "restaurant": ("restaurant", "fast_food"),
    # Validated against the data on 2026-12-23: these two are what the Convenience Store type treats as competitors.
    "mart": ("supermarket", "convenience"),
    # Traditional markets and malls bring customers but are not mart competitors, so they are counted apart.
    "market": ("marketplace", "mall"),
}
GROUP_OF = {sub: group for group, subs in GROUPS.items() for sub in subs}
PHNOM_PENH_BBOX = (104.6, 11.35, 105.15, 11.8)  # west, south, east, north: a sanity box, not the boundary
_SPACES = re.compile(r"\s+")


def clean_name(value: str | None) -> str:
    """Trim and collapse white space. An empty name stays empty (has_name = no), it is never guessed."""
    return _SPACES.sub(" ", value).strip() if value else ""


def business_group(subcategory: str | None) -> str:
    return GROUP_OF.get(subcategory or "", "other")


def in_box(lng: float, lat: float, box: tuple[float, float, float, float] = PHNOM_PENH_BBOX) -> bool:
    west, south, east, north = box
    return west <= lng <= east and south <= lat <= north


def duplicate_key(row: dict[str, Any]) -> tuple[str, str, float, float] | None:
    """Same sub-category, same name (case-insensitive) in the same 0.0001 degree cell (about 11 m). Unnamed places never match."""
    name = clean_name(row.get("name")).casefold()
    if not name:
        return None
    return (row["subcategory"], name, round(row["lat"], 4), round(row["lng"], 4))


def clean_places(rows: Iterable[dict[str, Any]]) -> tuple[list[dict[str, Any]], Counter]:
    """Returns the kept rows and a count of why rows were dropped. Rows must be sorted by OSM id so the first one is kept."""
    kept: list[dict[str, Any]] = []
    dropped: Counter = Counter()
    seen: set[tuple[str, str, float, float]] = set()
    for row in rows:
        if row["lat"] is None or row["lng"] is None:
            dropped["no location"] += 1
        elif not in_box(row["lng"], row["lat"]):
            dropped["outside the sanity box"] += 1
        elif not row["sangkat_pcode"]:
            dropped["outside every sangkat"] += 1
        elif not row["subcategory"] or not row["category"]:
            dropped["no category"] += 1
        else:
            key = duplicate_key(row)
            if key is not None and key in seen:
                dropped["duplicate of an earlier place"] += 1
                continue
            if key is not None:
                seen.add(key)
            kept.append({**row, "name": clean_name(row.get("name")), "group": business_group(row["subcategory"])})
    return kept, dropped


def null_counts(rows: list[dict[str, Any]], columns: Iterable[str]) -> dict[str, int]:
    return {c: sum(1 for r in rows if r.get(c) in (None, "")) for c in columns}

import json

import pytest

from w2o_pipeline import bundles


def test_parse_osm_key():
    assert bundles.parse_osm_key("n5400759421") == ("node", 5400759421)
    assert bundles.parse_osm_key("w982150535") == ("way", 982150535)
    assert bundles.parse_osm_key("r42") == ("relation", 42)


@pytest.mark.parametrize("bad", ["x1", "n", "nabc", ""])
def test_parse_osm_key_rejects_bad_keys(bad):
    with pytest.raises(ValueError):
        bundles.parse_osm_key(bad)


TAXONOMY = {"subs": [{"id": "cafe", "cat": "food"}, {"id": "school", "cat": "education"}]}


def test_poi_rows_map_subcategory_category_and_blank_names():
    bundle = {
        "manifest": {"subs": ["cafe", "school"]},
        "osm": ["n1", "w2"],
        "rows": [[11.5, 104.9, 0, 4, "Amazon"], [11.6, 104.8, 1, -1, ""]],
    }
    rows = list(bundles.poi_rows(bundle, TAXONOMY))
    assert rows[0] == {"element_type": "node", "element_id": 1, "name": "Amazon", "category": "food",
                       "subcategory": "cafe", "lng": 104.9, "lat": 11.5}
    assert rows[1]["name"] is None and rows[1]["element_type"] == "way" and rows[1]["category"] == "education"


def test_poi_rows_reject_misaligned_bundle():
    with pytest.raises(ValueError):
        list(bundles.poi_rows({"manifest": {"subs": ["cafe"]}, "osm": ["n1"], "rows": []}, TAXONOMY))


def test_road_rows_use_negative_ordinal_ids_never_real_osm_ids():
    bundle = {"manifest": {"classes": ["motorway", "primary"]},
              "ways": [[1, "Street 1", [[104.9, 11.5], [104.91, 11.51]]], [0, "", [[1, 2], [3, 4]]]]}
    rows = list(bundles.road_rows(bundle))
    assert [r["element_id"] for r in rows] == [-1, -2]
    assert rows[0]["road_type"] == "primary" and rows[0]["name"] == "Street 1"
    assert rows[1]["name"] is None
    assert rows[0]["wkt"] == "LINESTRING(104.9 11.5, 104.91 11.51)"


def test_linestring_needs_two_points():
    with pytest.raises(ValueError):
        bundles.linestring_wkt([[1, 2]])


def test_population_cells_become_squares_from_the_origin():
    bundle = {"origin": [104.72, 11.38], "step": 0.002, "cells": [[0, 0, 14.4], [3, 2, 9.0]]}
    rows = list(bundles.population_rows(bundle))
    assert rows[0] == {"cell_identifier": "r0c0", "population": 14.4, "x0": 104.72, "y0": 11.38, "x1": 104.722, "y1": 11.382}
    assert (rows[1]["x0"], rows[1]["y0"]) == (104.726, 11.384)


def test_khan_rows_serialise_geometry_as_json():
    bundle = {"features": [{"properties": {"id": "toul_kork", "name": "Toul Kork"},
                            "geometry": {"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 0]]]}}]}
    row = next(bundles.khan_rows(bundle))
    assert row["code"] == "toul_kork" and json.loads(row["geometry_json"])["type"] == "Polygon"

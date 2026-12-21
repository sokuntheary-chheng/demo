import copy

import pytest

from w2o_pipeline import sangkats

SQUARE = {"type": "MultiPolygon", "coordinates": [[[[104.9, 11.5], [104.91, 11.5], [104.91, 11.51], [104.9, 11.5]]]]}


def feature(pcode="KHM.012.001.001", **over):
    props = {
        "pcode": pcode, "name": "Tonle Basak", "name_km": "x", "khan_code": "chamkar_mon", "nis_code": None,
        "area_km2": 4.652, "population": 10, "population_year": 2020, "mapped_places": 2, "data_coverage": "High",
    }
    props.update(over)
    return {"type": "Feature", "properties": props, "geometry": copy.deepcopy(SQUARE)}


def test_only_loopback_hosts_are_local():
    assert sangkats.target_kind("postgresql://u:p@127.0.0.1:5433/db") == "local"
    assert sangkats.target_kind("postgresql://u:p@localhost/db") == "local"
    assert sangkats.target_kind("postgresql://u:p@ep-x-123.ap-southeast-1.aws.neon.tech/db") == "remote"


def test_unclear_target_counts_as_remote():
    assert sangkats.target_kind("not a url") == "remote"
    assert sangkats.target_kind("") == "remote"


def test_rows_keep_pcode_and_khan_code_and_allow_null_nis_code():
    [row] = sangkats.sangkat_rows({"features": [feature()]})
    assert (row["pcode"], row["khan_code"], row["nis_code"]) == ("KHM.012.001.001", "chamkar_mon", None)
    assert '"MultiPolygon"' in row["geometry_json"]


def test_a_missing_required_field_is_an_error():
    with pytest.raises(ValueError, match="population"):
        sangkats.sangkat_rows({"features": [feature(population=None)]})


def test_a_point_geometry_is_an_error():
    bad = feature()
    bad["geometry"] = {"type": "Point", "coordinates": [104.9, 11.5]}
    with pytest.raises(ValueError, match="Point"):
        sangkats.sangkat_rows({"features": [bad]})


def test_source_problems_report_every_mismatch():
    rows = sangkats.sangkat_rows({"features": [feature(), feature(data_coverage="Great")]})
    text = " | ".join(sangkats.source_problems(rows))
    assert "expected 105" in text and "duplicate pcode" in text and "population" in text and "outside High/Medium/Low" in text

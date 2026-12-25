import json

import pytest

from w2o_pipeline import poi_sangkats


def test_osm_ids_split_into_type_and_number():
    assert poi_sangkats.parse_osm_id("node/182564") == ("node", 182564)
    assert poi_sangkats.parse_osm_id("way/171309638") == ("way", 171309638)


@pytest.mark.parametrize("bad", ["182564", "node/", "node/abc", "poi/12", ""])
def test_bad_osm_ids_are_rejected(bad):
    with pytest.raises(ValueError):
        poi_sangkats.parse_osm_id(bad)


def test_data2_tags_mark_the_segment_as_inferred_and_keep_the_data2_category(tmp_path):
    feature = {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [104.9, 11.5]},
        "properties": {
            "osm_id": "node/7", "category": "government", "sangkat_pcode": "KHM.012.001.001",
            "segment": ["Government employees"], "segment_inferred": True,
        },
    }
    path = tmp_path / "cleaned_locations.json"
    path.write_text(json.dumps({"type": "FeatureCollection", "features": [feature]}), encoding="utf-8")
    [place] = poi_sangkats.read_data2(path)
    assert (place.element_type, place.element_id, place.pcode) == ("node", 7, "KHM.012.001.001")
    assert place.tags["segment"] == ["Government employees"] and place.tags["segment_inferred"] is True
    assert place.tags["segment_source"] == "data/pipeline/sangkats/cleaned_locations.json"
    assert place.tags["data2_category"] == "government" and len(place.tags["segment_source_sha256"]) == 16


def test_an_empty_segment_stays_empty_and_not_inferred(tmp_path):
    feature = {
        "type": "Feature", "geometry": {"type": "Point", "coordinates": [104.9, 11.5]},
        "properties": {"osm_id": "way/9", "category": "cafe", "sangkat_pcode": "KHM.012.001.002", "segment": [], "segment_inferred": False},
    }
    path = tmp_path / "cleaned_locations.json"
    path.write_text(json.dumps({"features": [feature]}), encoding="utf-8")
    [place] = poi_sangkats.read_data2(path)
    assert place.tags["segment"] == [] and place.tags["segment_inferred"] is False


def test_cleaning_switches_off_later_duplicates_and_places_outside_every_sangkat():
    place = {"name": "Cafe A", "category": "food", "subcategory": "cafe", "lat": 11.55, "lng": 104.92, "sangkat_pcode": "p"}
    rows = [{**place, "id": "first"}, {**place, "id": "copy"}, {**place, "id": "outside", "name": "B", "sangkat_pcode": None}]
    assert poi_sangkats.inactive_ids(rows) == {"copy", "outside"}

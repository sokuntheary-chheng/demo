from w2o_pipeline import water

RING = [{"lat": 11.5, "lon": 104.9}, {"lat": 11.5, "lon": 104.91}, {"lat": 11.51, "lon": 104.91}, {"lat": 11.5, "lon": 104.9}]


def test_closed_way_becomes_one_ring():
    data = {"elements": [{"type": "way", "id": 7, "tags": {"natural": "water", "water": "lake", "name": "Boeung"}, "geometry": RING}]}
    [f] = water.parse(data)
    assert (f.element_type, f.element_id, f.name, f.water_type) == ("way", 7, "Boeung", "lake")
    assert len(f.rings) == 1 and f.rings[0][0] == f.rings[0][-1]


def test_open_way_is_dropped():
    data = {"elements": [{"type": "way", "id": 8, "tags": {"natural": "water"}, "geometry": RING[:3]}]}
    assert water.parse(data) == []


def test_relation_keeps_every_member_line():
    members = [
        {"type": "way", "role": "outer", "geometry": RING[:3]},
        {"type": "way", "role": "outer", "geometry": [RING[2], RING[3]]},
        {"type": "node", "role": "label"},
    ]
    data = {"elements": [{"type": "relation", "id": 9, "tags": {"waterway": "riverbank"}, "members": members}]}
    [f] = water.parse(data)
    assert f.water_type == "riverbank" and len(f.rings) == 2


def test_wkt_is_lon_lat_order():
    assert water.to_wkt([(104.9, 11.5), (104.91, 11.5)]) == "LINESTRING(104.9 11.5,104.91 11.5)"


def test_query_covers_ways_and_relations_in_the_box():
    q = water.build_query((1, 2, 3, 4))
    assert '(1,2,3,4)' in q and 'relation["natural"="water"]' in q and 'way["waterway"="riverbank"]' in q and q.endswith("out geom;")

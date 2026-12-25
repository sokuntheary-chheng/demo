from w2o_pipeline import streets


def bundle(*ways):
    return {"manifest": {"classes": list(streets.CLASSES)}, "ways": [list(w) for w in ways]}


def test_a_way_with_one_distinct_point_has_no_length():
    assert streets.is_degenerate([[104.85244, 11.43303], [104.85244, 11.43303]])
    assert streets.is_degenerate([[1.0, 2.0]])
    assert not streets.is_degenerate([[104.85244, 11.43303], [104.85245, 11.43303]])


def test_rows_leave_out_ways_with_no_length_so_every_database_gets_the_same_rows():
    rows = streets.street_rows(
        bundle(
            (1, 100, "Street 1", [[104.9, 11.5], [104.91, 11.5]], ""),
            (1, 101, "", [[104.85244, 11.43303], [104.85244, 11.43303]], ""),
            (4, 102, "", [[104.9, 11.5], [104.9, 11.51]], "alley"),
        )
    )
    assert [r["osm_id"] for r in rows] == [100, 102]
    assert rows[1]["service"] == "alley"
    assert rows[0]["road_type"] == "unclassified"


def test_source_problems_flag_duplicates_and_excluded_service_types():
    rows = streets.street_rows(
        bundle(
            (0, 7, "", [[104.9, 11.5], [104.91, 11.5]], ""),
            (0, 7, "", [[104.9, 11.6], [104.91, 11.6]], ""),
            (4, 8, "", [[104.9, 11.5], [104.9, 11.51]], "driveway"),
        )
    )
    problems = streets.source_problems(rows)
    assert any("duplicate" in p for p in problems)
    assert any("driveway" in p for p in problems)

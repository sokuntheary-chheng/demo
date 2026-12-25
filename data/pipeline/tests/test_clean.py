from w2o_pipeline import clean


def place(**over):
    base = {
        "id": 1, "name": "Cafe One", "category": "food", "subcategory": "cafe",
        "lat": 11.5528, "lng": 104.9255, "sangkat_pcode": "KH120101",
    }
    return {**base, **over}


def test_clean_name_trims_and_collapses_spaces_but_never_guesses():
    assert clean.clean_name("  Brown   Coffee \n") == "Brown Coffee"
    assert clean.clean_name(None) == ""
    assert clean.clean_name("   ") == ""


def test_business_group_maps_the_three_requirement_groups():
    assert clean.business_group("cafe") == "cafe"
    assert clean.business_group("tea_shop") == "cafe"
    assert clean.business_group("fast_food") == "restaurant"
    assert clean.business_group("supermarket") == "mart"
    assert clean.business_group("convenience") == "mart"
    assert clean.business_group("marketplace") == "market"
    assert clean.business_group("mall") == "market"
    assert clean.business_group("school") == "other"
    assert clean.business_group(None) == "other"


def test_places_are_dropped_with_a_reason_and_never_repaired():
    rows = [
        place(id=1),
        place(id=2, lat=None, name="No location"),
        place(id=3, lat=40.0, lng=-70.0, name="Far away"),
        place(id=4, sangkat_pcode=None, name="Outside"),
        place(id=5, subcategory=None, name="No category"),
    ]
    kept, dropped = clean.clean_places(rows)
    assert [r["id"] for r in kept] == [1]
    assert dropped == {"no location": 1, "outside the sanity box": 1, "outside every sangkat": 1, "no category": 1}


def test_duplicates_keep_the_first_and_count_the_rest():
    rows = [place(id=1), place(id=2, name="cafe  one"), place(id=3, lat=11.5538)]
    kept, dropped = clean.clean_places(rows)
    assert [r["id"] for r in kept] == [1, 3]
    assert dropped == {"duplicate of an earlier place": 1}


def test_unnamed_places_are_never_treated_as_duplicates():
    rows = [place(id=1, name=None), place(id=2, name=""), place(id=3, name=None)]
    kept, dropped = clean.clean_places(rows)
    assert len(kept) == 3 and not dropped


def test_null_counts_treats_empty_text_as_missing():
    rows = [{"a": "x", "b": None}, {"a": "", "b": 0}]
    assert clean.null_counts(rows, ["a", "b"]) == {"a": 1, "b": 1}

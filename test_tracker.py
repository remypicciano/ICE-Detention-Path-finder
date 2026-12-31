"""Tests for the /tracker movement-flow aggregation."""

from __future__ import annotations

from website.offline.build_tracker import MAX_EDGES, summarize

DETAIL = {
    "AAAA": {"code": "AAAA", "name": "Alpha", "city": "One", "state": "TX", "lat": 30.0, "lng": -97.0},
    "BBBB": {"code": "BBBB", "name": "Beta", "city": "Two", "state": "NM", "lat": 35.0, "lng": -105.0},
}


def test_consecutive_stints_in_one_stay_become_a_move() -> None:
    rows = [
        ("p1", "s1", "AAAA"),
        ("p1", "s1", "BBBB"),
        ("p2", "s2", "AAAA"),
        ("p2", "s2", "BBBB"),
    ]
    result = summarize(rows, DETAIL)
    assert result["totals"]["people"] == 2
    assert result["totals"]["stays"] == 2
    assert result["totals"]["stints"] == 4
    assert result["totals"]["moves"] == 2
    assert result["edges"] == [{"from": "AAAA", "to": "BBBB", "moves": 2, "people": 2}]
    assert result["totals"]["facilities"] == 2


def test_separate_stays_are_never_joined() -> None:
    rows = [
        ("p1", "s1", "AAAA"),
        ("p1", "s2", "BBBB"),
        ("p2", "s1", "BBBB"),
    ]
    result = summarize(rows, DETAIL)
    assert result["edges"] == []
    assert result["totals"]["moves"] == 0
    assert result["totals"]["people"] == 2


def test_repeated_facility_is_not_a_move() -> None:
    rows = [("p1", "s1", "AAAA"), ("p1", "s1", "AAAA"), ("p1", "s1", "BBBB")]
    result = summarize(rows, DETAIL)
    assert result["edges"] == [{"from": "AAAA", "to": "BBBB", "moves": 1, "people": 1}]
    assert result["totals"]["stints"] == 3


def test_unmapped_facility_is_counted_but_not_an_edge() -> None:
    rows = [("p1", "s1", "AAAA"), ("p1", "s1", "ZZZZ"), ("p1", "s1", "BBBB")]
    result = summarize(rows, DETAIL)
    assert result["edges"] == []  # ZZZZ has no coordinates, so no mapped pair
    assert result["unmapped"] == [{"code": "ZZZZ", "people": 1, "stints": 1}]
    assert result["totals"]["facilities_without_coordinates"] == 1


def test_edge_cap_and_total_edge_count() -> None:
    detail = dict(DETAIL)
    detail["CCCC"] = {"code": "CCCC", "name": "Gamma", "city": "", "state": "CO", "lat": 39.0, "lng": -105.0}
    rows = []
    for i in range(MAX_EDGES + 5):
        rows.append((f"p{i}", f"s{i}", "AAAA"))
        rows.append((f"p{i}", f"s{i}", "BBBB"))
        rows.append((f"p{i}", f"s{i}", "CCCC"))
    result = summarize(rows, detail, max_edges=1)
    assert len(result["edges"]) == 1
    assert result["totals"]["edges"] == 2

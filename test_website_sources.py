"""Tests for the website build's dataset freshness check."""

from __future__ import annotations

import json
from pathlib import Path

from website.offline import datasets, sources


def _write_config(root: Path, urls: dict[str, str]) -> None:
    (root / "data-sources.json").write_text(
        json.dumps({"sources": urls}), encoding="utf-8"
    )


def test_changed_source_url_refreshes_only_that_file(tmp_path: Path, monkeypatch) -> None:
    out = tmp_path / "build" / "r2"
    out.mkdir(parents=True)
    for name in datasets.DATASET_FILES:
        (tmp_path / name).write_bytes(b"x")
    urls = {name: f"https://example.test/{name}" for name in datasets.DATASET_FILES}
    _write_config(tmp_path, urls)

    fetched: list[str] = []

    def fake_download_all(project_dir: Path, selected: list[str]):
        fetched.extend(selected)
        return []

    monkeypatch.setattr(sources, "download_all", fake_download_all)

    assert sources.ensure_current(tmp_path, out_dir=out) == []
    assert fetched == []

    urls[datasets.DATASET_FILES[0]] = f"https://example.test/v2/{datasets.DATASET_FILES[0]}"
    _write_config(tmp_path, urls)

    sources.ensure_current(tmp_path, out_dir=out)
    assert fetched == [datasets.DATASET_FILES[0]]

    state = json.loads((out.parent / sources.STATE_NAME).read_text(encoding="utf-8"))
    assert state[datasets.DATASET_FILES[0]].endswith("/v2/" + datasets.DATASET_FILES[0])

def test_merged_groups_stints_for_identifiers_without_arrests() -> None:
    """HSI-only ids (stints, no arrests) must keep every stint; nothing splits per row."""
    from website.offline.build_index import _merged

    identifier = "570f61b307758857808d7546c8f8b536bda27de5"
    other = "ffff61b307758857808d7546c8f8b536bda27de5"

    # No arrests at all.
    arrests = iter([])
    stints = iter([(identifier, ("r1",)), (identifier, ("r2",))])
    grouped = list(_merged(arrests, stints))
    assert grouped == [(identifier, [], [("r1",), ("r2",)], "")]

    # An arrests id exists but does not match; HSI id sorts before it.
    arrests = iter([(other, ("a",), "event_landmark")])
    stints = iter([(identifier, ("r1",)), (identifier, ("r2",))])
    grouped = list(_merged(arrests, stints))
    assert grouped[0] == (identifier, [], [("r1",), ("r2",)], "")
    assert grouped[1][0] == other

    # Same id in both streams still merges arrests + all stints.
    arrests = iter([(identifier, ("a1",), "event_landmark"), (identifier, ("a2",), "event_landmark")])
    stints = iter([(identifier, ("r1",)), (identifier, ("r2",))])
    grouped = list(_merged(arrests, stints))
    assert grouped == [(identifier, [("a1",), ("a2",)], [("r1",), ("r2",)], "event_landmark")]

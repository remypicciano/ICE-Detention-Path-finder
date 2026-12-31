#!/usr/bin/env python3
"""Build the aggregated facility-to-facility flow map read by the Worker.

The map never draws one line per person. It counts recorded transfers between
detention centers: consecutive stints inside one stay. Stints from different
stays are never joined, because a release gap is not a transfer.

Output is one small `flows.json` in the build directory, uploaded to R2 with
the rest of the build. The Worker serves it at `/api/tracker` and the canvas at
`/tracker` draws it.
"""

from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import duckdb

from ice_detention_pathway import available_columns
from website.offline import datasets, sources

DEFAULT_OUT = Path(__file__).resolve().parents[2] / "website" / ".build" / "r2"
MAX_EDGES = 5000
DETAIL_PATH = Path(__file__).resolve().parents[1] / "frontend" / "static" / "facility-detail.json"


def load_facility_detail(path: Path = DETAIL_PATH) -> dict[str, dict[str, Any]]:
    """Coordinates and names keyed by facility code."""
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    if not isinstance(raw, dict):
        return {}
    detail: dict[str, dict[str, Any]] = {}
    for code, value in raw.items():
        if not isinstance(code, str) or not isinstance(value, dict):
            continue
        lat = value.get("lat")
        lng = value.get("lng")
        if not isinstance(lat, (int, float)) or not isinstance(lng, (int, float)):
            continue
        detail[code.upper()] = {
            "code": code.upper(),
            "name": str(value.get("name") or code),
            "city": str(value.get("city") or ""),
            "state": str(value.get("state") or ""),
            "lat": float(lat),
            "lng": float(lng),
        }
    return detail


def summarize(
    rows: Iterable[tuple[str, str, str]],
    facility_detail: dict[str, dict[str, Any]],
    *,
    max_edges: int = MAX_EDGES,
) -> dict[str, Any]:
    """Aggregate ordered `(person, stay_key, facility_code)` rows.

    A move is between consecutive rows with the same stay key. Moves where the
    facility stays the same are not counted, and no move crosses two stays.
    """
    person_stays: dict[str, set[str]] = defaultdict(set)
    stay_people: dict[str, str] = {}
    node_people: dict[str, set[str]] = defaultdict(set)
    node_stints: Counter[str] = Counter()
    edge_people: dict[tuple[str, str], set[str]] = defaultdict(set)
    edge_moves: Counter[tuple[str, str]] = Counter()
    previous: dict[tuple[str, str], str] = {}

    for person, stay_key, raw_code in rows:
        code = (raw_code or "").strip().upper()
        if not person or not code:
            continue
        person_stays[person].add(stay_key)
        stay_people[stay_key] = person
        node_people[code].add(person)
        node_stints[code] += 1
        key = (person, stay_key)
        last = previous.get(key)
        if last is not None and last != code:
            edge_moves[(last, code)] += 1
            edge_people[(last, code)].add(person)
        previous[key] = code

    nodes: list[dict[str, Any]] = []
    unmapped: list[dict[str, Any]] = []
    for code, stints in node_stints.most_common():
        people = len(node_people[code])
        info = facility_detail.get(code)
        if info is None:
            unmapped.append({"code": code, "people": people, "stints": stints})
            continue
        nodes.append(
            {
                "code": code,
                "name": info["name"],
                "city": info["city"],
                "state": info["state"],
                "lat": round(info["lat"], 5),
                "lng": round(info["lng"], 5),
                "people": people,
                "stints": stints,
            }
        )

    mapped_codes = {node["code"] for node in nodes}
    edges: list[dict[str, Any]] = []
    total_edges = 0
    for (src, dst), moves in edge_moves.most_common():
        if src not in mapped_codes or dst not in mapped_codes:
            continue
        total_edges += 1
        if len(edges) >= max_edges:
            continue
        edges.append(
            {
                "from": src,
                "to": dst,
                "moves": moves,
                "people": len(edge_people[(src, dst)]),
            }
        )

    return {
        "totals": {
            "people": len(person_stays),
            "stays": len(stay_people),
            "stints": sum(node_stints.values()),
            "moves": sum(edge_moves.values()),
            "edges": total_edges,
            "facilities": len(nodes),
            "facilities_without_coordinates": len(unmapped),
        },
        "nodes": nodes,
        "edges": edges,
        "unmapped": unmapped[:200],
    }


def _stint_rows(
    connection: duckdb.DuckDBPyConnection,
    release: dict[str, Any],
    present: set[str],
    limit: int | None,
) -> Iterable[tuple[str, str, str]]:
    stay_expr = (
        "coalesce(nullif(trim(CAST(d.stay_ID AS VARCHAR)), ''), "
        "'NULL:' || d.unique_identifier)"
        if "stay_ID" in present
        else "'NULL:' || d.unique_identifier"
    )
    order = [
        "d.book_in_date_time NULLS LAST",
        "d.book_out_date_time NULLS LAST",
        "d.detention_facility_code NULLS LAST",
    ]
    if "row_original" in present:
        order.append("d.row_original NULLS LAST")
    duplicate_filter = (
        "AND (d.duplicate_drop_row IS NOT TRUE)" if "duplicate_drop_row" in present else ""
    )
    params: list[Any] = [str(release["detention"])]
    limit_filter = ""
    if limit is not None:
        limit_filter = (
            "AND d.unique_identifier IN ("
            "SELECT DISTINCT unique_identifier FROM read_parquet(?) "
            "WHERE unique_identifier IS NOT NULL ORDER BY 1 LIMIT ?)"
        )
        params.extend([str(release["detention"]), limit])
    sql = f"""
        SELECT d.unique_identifier AS person,
               {stay_expr} AS stay_key,
               d.detention_facility_code AS code
        FROM read_parquet(?) d
        WHERE d.unique_identifier IS NOT NULL
          AND d.detention_facility_code IS NOT NULL
          {duplicate_filter}
          {limit_filter}
        ORDER BY d.unique_identifier, {", ".join(order)}
    """
    cursor = connection.execute(sql, params)
    while batch := cursor.fetchmany(50_000):
        for row in batch:
            yield str(row[0]), str(row[1]), str(row[2])


def build_flows(
    release: dict[str, Any],
    out: Path,
    *,
    detail_path: Path = DETAIL_PATH,
    limit: int | None = None,
) -> dict[str, Any]:
    """Compute one release's flow aggregation and write `flows.json`."""
    facility_detail = load_facility_detail(detail_path)
    connection = duckdb.connect(database=":memory:")
    try:
        connection.execute("SET TimeZone = 'UTC'")
        present = available_columns(connection, release["detention"])
        summary = summarize(
            _stint_rows(connection, release, present, limit), facility_detail
        )
    finally:
        connection.close()

    payload: dict[str, Any] = {
        "schema_version": 1,
        "release": release["key"],
        "watermark": datasets.release_header(release),
        "generated_at": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        **summary,
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / "flows.json").write_text(
        json.dumps(payload, separators=(",", ":"), ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return payload


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--release", default=None, help="release key to aggregate (default: first)")
    parser.add_argument("--limit", type=int, default=None, help="cap people for a smoke test")
    parser.add_argument("--detail", type=Path, default=DETAIL_PATH)
    parser.add_argument("--refresh-data", action="store_true")
    parser.add_argument("--no-download", action="store_true")
    parser.add_argument(
        "--data-max-age-days", type=int, default=sources.DEFAULT_MAX_AGE_DAYS
    )
    args = parser.parse_args(argv)
    args.out.mkdir(parents=True, exist_ok=True)

    if not args.no_download:
        try:
            sources.ensure_current(
                datasets.data_root(),
                refresh=args.refresh_data,
                max_age_days=args.data_max_age_days,
                out_dir=args.out,
            )
        except Exception as exc:  # DownloadError lives in fetch_data
            raise SystemExit(f"Dataset refresh failed: {exc}") from exc

    releases = datasets.discover_releases()
    if args.release:
        releases = [r for r in releases if r["key"] == args.release]
    if not releases:
        raise SystemExit("No complete dataset release found.")
    payload = build_flows(releases[0], args.out, detail_path=args.detail, limit=args.limit)
    totals = payload["totals"]
    print(
        f"Tracker: {totals['people']:,} people, {totals['stints']:,} stints, "
        f"{totals['moves']:,} moves, {totals['facilities']:,} facilities "
        f"→ {args.out / 'flows.json'}"
    )


if __name__ == "__main__":
    main()

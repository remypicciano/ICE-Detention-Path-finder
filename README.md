<p align="center">
  <img src="assets/ice_cube.png" alt="ICE Detention Pathway" width="120">
</p>

<h1 align="center">ICE Detention Pathway</h1>

<p align="center">
  <strong>Reconstruct a person's recorded route through ICE custody — from arrest through every known detention-facility transfer.</strong><br>
  One identifier in. A clean, verifiable timeline out.
</p>

<p align="center">
  <a href="https://bronx.remypicciano.me"><strong>Try the live web app →</strong></a>
  &nbsp;·&nbsp;
  <a href="https://bronx.remypicciano.me/about">Read the case study</a>
  &nbsp;·&nbsp;
  <a href="#quick-start">Run it locally</a>
</p>

<p align="center">
  <a href="https://github.com/remypicciano/ICE-Detention-Path-finder/actions/workflows/ci.yml"><img src="https://github.com/remypicciano/ICE-Detention-Path-finder/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/License-MIT-2E7D32" alt="License: MIT">
  <img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white" alt="Python 3.11+">
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-555" alt="Platforms">
  <img src="https://img.shields.io/badge/data-stays%20local-2E7D32" alt="Data stays local">
  <img src="https://img.shields.io/badge/PRs-welcome-important" alt="PRs welcome">
  <a href="https://bronx.remypicciano.me/api/stats"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fbronx.remypicciano.me%2Fapi%2Fstats&query=%24.lines&label=lines%20pulled&color=2E7D32" alt="Lines pulled"></a>
</p>

---

## The problem

The [Deportation Data Project](https://deportationdata.org/data/processed/ice.html)
publishes ICE detention records as linked Parquet tables: arrests, detention
stints, facilities, stays. Each row is accurate. Read together, they are still
hard for a person to follow — especially when someone was detained more than
once.

A naive script chains every stint for an identifier with an arrow and calls it
one continuous path. That can show **16 months of unbroken custody where the
truth is 73 days, a release, and a second detention 13 months later**. The tool
exists to prevent exactly that error.

## What it does

Give ICE Detention Pathway a `unique_identifier`, `stay_ID`, or `stint_ID`. It
finds every recorded stay, pairs each with the arrest that opened it, orders
the detention stints inside each stay by book-in time, and resolves facility
codes to canonical names.

```text
[STAY 1 of 2] NO ARREST RECORD IN THIS DATASET -> [Book-in: 2024-09-16 17:56:00 UTC][Book-out: 2024-11-29 10:44:00 UTC][Facility: Montgomery Processing Center:MTGPCTX]
[first stint — final_program: Border Patrol; book_in_aor: Houston Area of Responsibility]
=== RELEASED (Paroled); NOT IN ICE CUSTODY FOR 396 days ===
[STAY 2 of 2] 2025-12-30 10:36:35 UTC, NDD - 26 FEDERAL PLAZA NY, NY -> [Book-in: 2025-12-30 11:17:00 UTC][Book-out: 2025-12-30 18:25:00 UTC][Facility: NYC Hold Room:NYCHOLD] -> [Book-in: 2025-12-30 20:26:00 UTC][Book-out: UNKNOWN - CURRENTLY HELD (?)][Facility: MDC Brooklyn:BOPBRO]
[last stint — classification: Low; case_status: ACTIVE; threat_level: NA; final_order: NO]
```

*(Fabricated example.)* The exact grammar is specified in
[`docs/architecture.md §14`](docs/architecture.md#14-machine-readable-output-format).

**Separate stays are never chained into one pathway.** Reading two detentions
as continuous would overstate time in custody. When the tool is unsure, it
labels the uncertainty (`UNKNOWN`, `DISCREPANCY`, `NO ARREST RECORD IN THIS
DATASET`) instead of hiding it. When the source stops publishing a field, it
**names the omission** rather than printing a blank that reads as "unknown".

## Try it

- **Web app (live):** <https://bronx.remypicciano.me>
  - Paste the fabricated demo identifier `UFAKE-0001` to see the output before touching real data.
  - Runs on **Cloudflare Workers Free + R2 Free** — no container, no paid plan, no always-on server.
- **Desktop app:** download a release from
  [Releases](https://github.com/remypicciano/ICE-Detention-Path-finder/releases),
  or run it from source with `python ice_detention_pathway_gui.py --demo`.
  - Runs **100% offline** during lookups. The only network use is the optional
    dataset download and the **Check for Updates…** button.

## Demo video

A 31-second walkthrough of the live web app: search the demo identifier, read the
pathway popup, inspect a detention center, and open the table view.

[![Watch the demo](assets/app-screenshot.png)](assets/demo.mp4)

**[▶ Watch the demo video (MP4, 2 MB)](assets/demo.mp4)**

Or try it live: <https://bronx.remypicciano.me/?q=UFAKE-0001>

## Screenshot

The desktop app opens with a fabricated two-stay pathway already rendered, so
you can see the exact output format before downloading any data:

```bash
python ice_detention_pathway_gui.py --demo
```

<img src="assets/app-screenshot.png" alt="ICE Detention Pathway desktop app showing a fabricated two-stay pathway" width="720">

## Proof of work

| Evidence | Number |
| --- | --- |
| Indexed identifiers across two releases | **10,586,760** |
| Precomputed gzipped shards served from R2 | **8,192** (~1 GB total) |
| Bulk verification invariants checked across the national data | **C1–C10** on every release |
| Automated tests | **104** (`pytest`, plus `ruff` and `mypy` in CI) |
| Web formatter parity | `format.ts` matched Python `format_pathway()` **byte-for-byte** on 400 real pathway documents |
| Identifier scope measured between two releases | 1,014,866 old IDs — **zero** reused in the next release |

Every printed value can be traced to its source row with `verify_pathway.py`
(spreadsheet, sheet, row, and SHA-256 prefixes of the input files). Nothing in
the output is inferred without a label.

## Features

- **Desktop app** — paste an identifier, review the pathway, copy a clean timeline
- **Web app** — one centered search bar, result popup with the full pathway and a
  simple numbered list of detention centers, plus a structured table view
- **Terminal interface** — for scripts and automation, with `--export-json`
- **In-app dataset download** — one click fetches the current national files,
  verified as readable Parquet with the expected columns before replacing anything
- **Provenance receipts** — every printed value traces to its source row
- **Bulk verification (C1–C10)** — reconciles the whole national run against the
  source data on every release
- **Bulk search** — JSON in, JSON or readable text report out
- **Live counter** — the web app tracks how many detention lines have been pulled
  across all lookups
- **Update check** — the app tells you when a newer release exists and opens the
  download page; it never replaces files by itself

## How it works

```text
Deportation Data Project Parquet files
        │
        ▼
  DuckDB (in-memory, reads Parquet in place; source files never modified)
        │
        ├── Desktop / CLI: ice_detention_pathway.py
        │        1. Normalize identifier (base before first underscore)
        │        2. Join stints to facilities, group into stays by stay_ID
        │        3. Pair each stay with the nearest unclaimed preceding arrest
        │        4. Sort stints chronologically; render stays separately
        │        5. Retain and label impossible dates instead of fixing them
        │
        └── Web: offline build → gzipped JSON shards → Cloudflare R2
                 Worker hashes identifier → reads one shard → renders in TypeScript
                 (format.ts is a byte-identical port of the Python formatter)
```

The web app serves the same lookup engine and identical pathway text as the
desktop tool, split into an offline index pipeline (`website/offline/`) and the
Worker plus browser assets (`website/frontend/`). The build reads the root
[`data-sources.json`](data-sources.json) — the same file the desktop downloader
uses — so dataset refreshes need no manual copying. Full details:
[`website/README.md`](website/README.md).

## Quick start

### 1. Install

```bash
git clone https://github.com/remypicciano/ICE-Detention-Path-finder.git
cd ICE-Detention-Path-finder
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-lock.txt
```

The lock file reproduces the tested Python 3.14 environment; the package
supports Python 3.11 or newer. On macOS the desktop interface also needs Tk:

```bash
brew install python-tk@3.14
```

### 2. Get the data

Download the current national Parquet files from inside the app
(**Download / Update Data…**), or from the terminal:

```bash
python fetch_data.py
```

This fetches `arrests-latest.parquet`, `detention-stints-latest.parquet`,
`facilities-latest.parquet`, plus the optional
`detention-stays-latest.parquet` and
`joined-arrests-detention-stays-latest.parquet`. Every file is verified as
readable Parquet with the expected columns before it replaces anything, so a
failed download leaves your existing data untouched.

Use the complete national files. Locally reduced copies silently remove people
and stays, and no search result can reveal that something is missing. The
datasets are excluded from Git and from application bundles; keep the filenames
exactly as shown. Download URLs live in `data-sources.json`; put your own copy
beside the app to use a different mirror.

### 3. Run

```bash
# Desktop app
python ice_detention_pathway_gui.py

# Terminal
python ice_detention_pathway.py UNIQUE_IDENTIFIER
python ice_detention_pathway.py UNIQUE_IDENTIFIER --export-json pathway.json

# Update check for scripts / source checkouts
python ice_detention_pathway.py --check-update
```

Run `python ice_detention_pathway.py --help` for every option, including
pointing the tool at data stored elsewhere.

## Verifying a result

```bash
# Print the source spreadsheet, sheet, and row behind every value,
# plus SHA-256 prefixes of the input files
python verify_pathway.py UNIQUE_IDENTIFIER

# Apply the same grouping and pairing to every identifier in one streaming pass,
# checking C1–C10 invariants across the national data
python verify_bulk.py                  # full pass + 1500-id cross-check
python verify_bulk.py --skip-sample    # bulk checks only, faster
```

## Desktop workflow

1. Paste a `unique_identifier`, `stay_ID`, or `stint_ID`.
2. Optionally enter a more precise arrest location (changes only the displayed result).
3. Select **Search** or press Return.
4. Review any `DISCREPANCY`, `UNKNOWN`, or `[STAY n of total]` labels.
5. Edit the generated text if needed, then select **Copy to Clipboard**.
6. Select **Export JSON…** for structured JSON (UTC-normalized ISO-8601 timestamps, one entry per stint).

Every successful search is recorded automatically. The **Recent lookups** panel
shows the last 10; double-click a row to re-open it, or **View all…** for the
full, filterable history.

**Check for Updates…** reads GitHub's latest published release and, when a newer
version exists, offers the download page and the asset matching your machine.
It only reads release metadata — the application is never replaced
automatically, and your Parquet data files are never touched.

## Bulk search and MOVES export

**Bulk Search…** reads a JSON file of identifiers, searches each one, and
exports the results:

- **Input JSON** (any of these shapes):
  ```json
  ["id1", "id2"]
  ```
  ```json
  {"identifiers": ["id1", "id2"]}
  ```
  ```json
  [{"identifier": "id1", "label": "Case A"}, {"identifier": "id2"}]
  ```
- **Export JSON…** writes one bundle with each person's pathway plus a
  found/failed summary.
- **Export Text…** writes a readable report: every pathway with a
  `===== identifier (label) =====` header and a final summary.
- Failed lookups are reported per-row and never stop the batch.

`emit_moves.py` turns a list of identifiers into the delimited MOVES text used
by saved outputs, stamped with the release it came from:

```bash
python emit_moves.py ids.txt --new-dir . -o moves.txt --manifest moves.manifest.json
```

Every block opens with a watermark naming its generation and how far its data
runs (`dataset-NEW data-up-to=2026-08-06`), then the field lines, then the
`MOVES:` line whose segments are joined by ` -> `, the identifier, and `//`.
A block is never emitted without the watermark, because a block separated from
its source still has to say which dataset produced it.

## Identifier scope: valid only within one release

`unique_identifier` is **not a stable person key across releases.** The
publisher re-salts it each time the tables are rebuilt. Comparing the
2025-08 and 2026-09 releases:

- every one of the 1,014,866 old `unique_identifier` values is absent from the
  new release;
- a natural-key match on `(birth_year, gender, book_in_date_time,
  detention_facility_code)` finds 3,171,995 matching stints, of which **zero**
  share a `unique_identifier`;
- all 1,087,417 old `stay_ID` values are absent from the new release.

**An identifier copied from an older export will not resolve after you update
the data.** Within a single release the IDs are consistent
(`detainers-latest.parquet` joins to `detention-stints-latest.parquet` on
325,571 people), so a pathway built from one download is internally sound — it
just is not comparable across downloads.

`link_releases.py` rebuilds the link from the data itself. A person is
identified by their ordered chain of `(facility, book-in, book-out)` stints,
accepted only when `birth_year` and `gender` also agree:

```bash
python link_releases.py old_ids.json --old-dir OLD_DIR --new-dir NEW_DIR \
    --out-crosswalk crosswalk.json --out-text linked.txt
```

The crosswalk records `exact`, `extended`, `ambiguous`, or `not_found` for each
input. More than one candidate is reported as ambiguous and never guessed at,
because attaching the wrong person's detention history is worse than reporting
none.

## Data interpretation and safety

This tool reconstructs **recorded detention history**, not a confirmed
deportation outcome or a real-time location. A missing book-out date means only
that the source data has no later release or transfer recorded; the person may
have since been moved, released, removed, or affected by a reporting delay.

Absence of a record is not evidence of absence in reality. The Deportation Data
Project notes that the source data comes from ICE through Freedom of Information
Act requests, contains known limitations, and may be revised. Read its
[ICE core data codebook](https://deportationdata.org/docs/ice/codebook) before
drawing conclusions. Treat generated pathways as investigative leads, verify
consequential claims against primary records, and handle even anonymized data
responsibly.

Suggested data attribution:

> Government data provided by ICE in response to a FOIA request, processed by
> the Deportation Data Project, and analyzed with ICE Detention Pathway.

This project is independent and is not affiliated with the Deportation Data
Project or with ICE.

## Documentation

- [`docs/architecture.md`](docs/architecture.md) — data model, release changes,
  and the machine-readable output spec
- [`website/README.md`](website/README.md) — Cloudflare web app architecture, routes, deploy
- [`AUDIT.md`](AUDIT.md) — known bugs and data issues, severity-ranked
- [`BUILDING.md`](BUILDING.md) — native macOS / Windows / Linux builds
- [`docs/release-process.md`](docs/release-process.md) — how releases are cut
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — how to contribute
- [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) — community guidelines
- [`SECURITY.md`](SECURITY.md) — reporting vulnerabilities
- [`LICENSE`](LICENSE) — MIT

## Development

```bash
python -m pip install -r requirements.txt -r requirements-build.txt
python -m pytest -q

# Inspect a dataset without loading it in full
python parquet_viewer.py detention-stints-latest.parquet --rows 5
```

## Project structure

```text
ice_detention_pathway.py       Core query, stay grouping, and CLI
ice_detention_pathway_gui.py   Tk desktop application
fetch_data.py                  Downloads and validates the national datasets
verify_pathway.py              Source-row provenance receipt for one identifier
verify_bulk.py                 National bulk verification (C1–C10)
ice_history.py                 Lookup history and bulk-search helpers
emit_moves.py                  Marked, delimited MOVES export for a list of ids
link_releases.py               Old → new identifier crosswalk across releases
q.py                           Ad-hoc SQL against the local Parquet files
parquet_viewer.py              Bounded Parquet schema/row inspector
data-sources.json              Dataset download URLs (shipped with the app)
website/                       Cloudflare Worker web app + offline index pipeline
tools/                         Icon generation and bundle verification
assets/                        App icon, Windows icon, and the screenshot
docs/                          Architecture and output-format documentation
AUDIT.md                       Known bugs and data issues, severity-ranked
test_*.py                      Automated tests
```

## Contact

- Questions or bug reports: [open a GitHub issue](https://github.com/remypicciano/ICE-Detention-Path-finder/issues)
- Project and collaboration inquiries: [@remypicciano on GitHub](https://github.com/remypicciano)

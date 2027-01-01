# Bronx — Cloudflare web app

Web edition of ICE Detention Pathway. It runs on **Cloudflare Workers Free + R2 Free**: no container, no paid plan, no always-on server, no public API.

- Production: <https://bronx.remypicciano.me>
- Staging: <https://bronx-staging.remypicciano.me>
- **Print-edition frontend**: Vite + React + Tailwind CSS v4 + shadcn UI, built into static assets served by the Worker. One centered search bar; result opens in a popup with the full detailed output and the simple detention path; table view and movement map preserved. Rendered pathway text stays byte-identical. See `DESIGN.md`.

## How it works

The free Workers plan cannot run Python or DuckDB, so lookup data is prepared locally.

1. `website/offline/sources.py` reads the root `data-sources.json`, the same URL file the desktop app uses for **Download / Update Data…**, and refreshes the three required Parquet files when they are missing, older than seven days, or their URLs changed since the last build.
2. `website/offline/build_index.py` streams each release through the unchanged desktop engine and writes gzipped JSON shards, one per 3-hex identifier prefix.
3. `website/offline/upload_index.py` uploads those shards to R2.
4. `website/frontend/worker/index.ts` serves the built React app for page routes and exposes JSON APIs. For lookups it hashes an identifier to one shard, reads that one object from R2, and returns the output from `website/frontend/worker/format.ts`.

The Worker never touches Parquet files. `manifest.json` holds release names and watermarks; `demo.json` holds the fabricated demo. Bulk runs are temporary R2 objects at `bulk/<token>.json`. The browser UI in `website/frontend/ui` calls `/api/lookup`, `/api/bulk`, `/api/manifest`, `/api/update-check`, `/api/stats`, and `/api/tracker`.

Arrest-location entry stays off the web form. Every other desktop behavior is present: identifier / `stay_ID` / `stint_ID` search, manual entries with `[MANUAL_EDIT original=…]` tagging, bulk search, copy, source-only JSON export, browser-local history, update check, demo, and watermarks.

## Repository layout

| Path | Purpose |
| --- | --- |
| `offline/sources.py` | Fetches current Parquet files from `data-sources.json` |
| `offline/datasets.py` | Release discovery, watermarks, demo, web field policy |
| `offline/build_index.py` | Builds gzipped R2 shards and `manifest.json` |
| `offline/build_tracker.py` | Aggregates facility-to-facility flows into `flows.json` |
| `offline/upload_index.py` | Uploads a build to an R2 bucket |
| `frontend/worker/index.ts` | JSON API routes and SPA page serving |
| `frontend/worker/types.ts` | Shared Worker and API types |
| `frontend/worker/store.ts` | R2 reads, manifest cache, shard lookup |
| `frontend/worker/format.ts` | Byte-identical TypeScript port of the Python formatter |
| `frontend/ui/` | Vite + React + Tailwind + shadcn source for the site |
| `frontend/static/` | Vite build output (`index.html`, `assets/`) plus reference JSON and icons |
| `wrangler.toml` | Worker entry, assets, routes, R2 bindings, staging env |
| `requirements-build.txt` | Python packages for build/upload |

Run Python commands from the project root with `python -m website.offline.<module>`.

## Frontend views

One shared print-edition shell for every route and environment; production and staging differ only in data bucket. The UI is built in `frontend/ui` with Vite, React, Tailwind CSS v4, and shadcn components (Radix primitives).

**Print edition.** `#f7f3ea` newsprint ground, `#171512` ink, Georgia serif headlines, small-caps sans labels, hairline rules, one deep-red accent `#8d2b22`. Centered masthead, section nav, and colophon footer on every page. Light map tones on `/tracker`.

**Single search bar.** Home is a centered bar (`unique_identifier` / `stay_ID` / `stint_ID`, release select, and Search), with past searches and demo shortcuts.

**Result dialog.** On lookup a dialog opens:

- **Full detention pathway**: byte-identical `formatPathway()` output in a textarea (Copy + source-only Export read it; watermark + `edited-manual=…` + `[MANUAL_EDIT original=…]` preserved).
- **Simple detention path**: numbered list, **just the detention centers in order**, `facility` name only (no `:CODE`, no other fields); a center with no book-out date (currently there) is red; clickable for recorded center detail from `/facility-detail.json`.

Demo (`UFAKE-0001`) disables Manual entries and Export JSON. **Table view** at `/table` renders stays/stints tables and keeps `UNKNOWN`, `[MANUAL_EDIT original=…]`, `FOCUS`, and arrests-without-stay. **Movement map** at `/tracker` uses a canvas Albers map, flow controls, route filtering, and busiest routes.

Otherwise preserved: lookup cache (`bronx.lookup-cache.v1`), saved people (`bronx.persons.v1`), manual entries, copy, source-only JSON export, update check, demo `UFAKE-0001`, bulk search + temporary exports, browser-local history (`bronx.history.v1`), Datasets, Help, About, watermarks, focus stay, and `UNKNOWN`/`NO ARREST…`/`NO DETENTION…`/`DISCREPANCY` semantics byte-identical.

## Build the frontend

Requires Node.js 20+ (or pnpm via `npx --yes pnpm`). The build writes `index.html` and hashed `assets/` into `frontend/static`, which the Worker serves through its `ASSETS` binding.

```bash
cd website/frontend/ui
npx --yes pnpm install
npx --yes pnpm build
```

For local development, run `npx wrangler dev --config website/wrangler.toml --env staging --remote` from the project root, then `npx --yes pnpm dev` in `frontend/ui`; Vite proxies the API and reference JSON to port 8787. After a build, remove old hashed files in `frontend/static/assets/` if any remain, and keep the reference files (`favicon.ico`, `ice-cube.png`, `facility-detail.json`, `us-states.json`).

## One-time Cloudflare setup

```bash
npx wrangler login
npx wrangler r2 bucket create bronx-data
npx wrangler r2 bucket create bronx-data-staging
cf auth login
export CLOUDFLARE_ACCOUNT_ID='a430aaf38399e167fe94b8659f4c1b8a'
```

`wrangler.toml` declares both routes. Both hostnames also need proxied DNS records in zone `remypicciano.me`: `A 192.0.2.1`, proxied, for `bronx` and `bronx-staging`.

Optional S3 upload instead of the signed-in `cf` token:

```bash
export R2_ACCOUNT_ID='…'
export R2_ACCESS_KEY_ID='…'
export R2_SECRET_ACCESS_KEY='…'
.venv/bin/python -m website.offline.upload_index --auth s3 --bucket bronx-data
```

## Build and upload the index

Requires Python 3.12+ and `data-sources.json` in the project root. The build downloads the datasets itself.

```bash
python -m venv .venv
.venv/bin/python -m pip install -r website/requirements-build.txt

# Smoke test: 500 identifiers per release.
.venv/bin/python -m website.offline.build_index --limit 500 --out website/.build/r2

# Full build. This is the one to deploy; refresh first so a same-URL
# publisher update cannot be missed by the local mtime check.
.venv/bin/python -m website.offline.build_index --refresh-data --out website/.build/r2
```

Useful flags:

| Flag | Meaning |
| --- | --- |
| `--refresh-data` | Download all three required files even when recent |
| `--no-download` | Use only files already on disk; works offline |
| `--data-max-age-days N` | Refresh a present file older than `N` days; default 7 |
| `--limit N` | Build only `N` identifiers per release |
| `--releases key …` | Build selected release keys only |

Upload the same build to staging first, then production:

```bash
.venv/bin/python -m website.offline.upload_index \
  --build-dir website/.build/r2 \
  --bucket bronx-data-staging

.venv/bin/python -m website.offline.upload_index \
  --build-dir website/.build/r2 \
  --bucket bronx-data
```

Always upload the full build when refreshing data. `--skip-existing` compares keys only, so it skips rebuilt shards and `manifest.json` under unchanged paths; use it only to resume a first-time seed. `--dry-run` lists work without writing. OAuth uploads default to 4 workers and 3.5 PUT/s; `--workers` and `--rate` adjust that. `Retry-After` is honored on HTTP 429.

## Deploy

Always pass `--env` explicitly; the config defines two environments.

```bash
# Staging
npx wrangler deploy --config website/wrangler.toml --env staging

# Production
npx wrangler deploy --config website/wrangler.toml --env=""

# Syntax check only
npx wrangler deploy --dry-run --config website/wrangler.toml --env staging
npx wrangler deploy --dry-run --config website/wrangler.toml --env=""
```

## Updating the dataset

Update the URLs in `data-sources.json` if the publisher changes its links, then rebuild with `--refresh-data` and upload the full build to both buckets. The build also refreshes files when missing, older than seven days, or when a URL changes; `--refresh-data` removes the seven-day window because the publisher uses stable `*-latest.parquet` URLs that can change in place. Do not use `--skip-existing` for a data refresh. R2 data is live immediately, but the Worker caches the manifest and shards for five minutes, so redeploy if a refresh must be visible sooner. The Datasets page shows each release's watermark, key count, and build time from `manifest.json`.

## Routes

Page routes serve the React app shell; the browser router handles the view. Unknown page paths also serve the shell and redirect to `/`.

| Route | Function |
| --- | --- |
| `GET /` | Lookup home |
| `GET /demo` | Opens the fabricated `UFAKE-0001` demonstration pathway |
| `GET /table` | Stays/stints table view for a lookup (`?q=…`) |
| `GET /explain` | Why this exists |
| `GET /tracker` | Movement flow map: aggregated transfers between detention centers |
| `GET /bulk` | Bulk identifier search |
| `GET /history` | Browser-local past lookups |
| `GET /datasets` | Release list and data notes |
| `GET /help` | Usage and interpretation notes |
| `GET /about` | Public case study: problem, demo, proof, stack, data ethics |
| `GET /api/manifest` | Release list, watermarks, default release |
| `GET /api/lookup` | JSON lookup (`POST` or `GET` with query); returns `text`, `doc`, facilities, overrides, stats |
| `POST /api/bulk` | Run bulk lookup (up to 200 identifiers) and store results in R2 |
| `POST /api/update-check` | GitHub latest-release check |
| `POST /export-json` | Source-only pathway JSON download |
| `GET /bulk/<token>/export.json` | Bulk JSON bundle |
| `GET /bulk/<token>/export.txt` | Bulk text report |
| `GET /api/stats` | Aggregate lookup/line counter (`stats.json` in R2) |
| `GET /api/tracker` | Flow aggregation JSON (`flows.json` in R2) |
| `GET /health` | `ok` |

## Cost and limits

- Workers Free: 100,000 requests/day, 10 ms CPU per invocation.
- R2 Free: 10 GB-month storage, 1M Class A / 10M Class B operations per month. A shard read is one Class B op.
- Bulk batches cap at 200 identifiers; search and bulk are rate-limited per IP.
- History lives in `localStorage` (`bronx.history.v1`), never on the server.
- Bulk exports are temporary; rerun the batch after the object expires.

## Verification

- `format.ts` matched Python `format_pathway()` byte-for-byte on 400 real pathway documents.
- Full offline build produced 10,586,760 indexed keys in 8,192 gzipped shards across two releases.
- `wrangler deploy --dry-run` passes for both environments with the correct `DATA` bucket and `ASSETS` binding.
- Staging one-panel search, Datasets tab, manual entries, copy, export, demo, bulk, and update check were exercised against live R2 data.

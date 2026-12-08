# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Inferred from the existing desktop tool: people tracing one person's ICE detention pathway by identifier, stay ID, or stint ID, then copying or exporting the result. Family members, advocates, and case researchers may all fit this job; exact audience mix is unconfirmed.

## Product Purpose

Web version of the existing ICE Detention Pathway desktop app. It lets a visitor enter an identifier and read the same pathway text the desktop tool produces, with manual-entry rendering, bulk lookup, JSON export, browser-local history, demo, dataset watermarks, and update check. Success means the visitor gets the correct pathway quickly without installing software.

## Positioning

The lookup engine is precomputed offline from the same Parquet datasets and Parquet-derived Pathway objects as the desktop app. A free Cloudflare Worker reads one gzipped JSON shard from R2 per search and renders it in TypeScript. No public API, no per-request Python/DuckDB, no container, no always-on server.

## Operating Context

Production at `https://bronx.remypicciano.me`; staging at `https://bronx-staging.remypicciano.me`. Dataset releases carry explicit watermarks (`dataset-NEW data-up-to=2026-08-06`, `dataset-OLD data-up-to=2026-09-17`). Update check points to GitHub releases. The demo identifier is `UFAKE-0001`; app version is `2.1.6`.

## Capabilities and Constraints

- Preserve the functionality of the non-website software, including output text and data semantics.
- Identifier, stay ID, and stint ID search across release shards; alias focus for stay/stint IDs.
- Manual entries for all desktop fields except arrest location and landmark; `[MANUAL_EDIT original=…]` tagging preserved.
- Bulk search capped at 200 identifiers; exports stored as temporary R2 objects.
- Copy and source-only JSON export.
- History lives only in browser `localStorage` (`bronx.history.v1`).
- Free-tier Cloudflare only: Workers Free + R2 Free. No paid Workers, containers, or public API.
- Staging and production use separate Workers and R2 buckets.
- **Simplified dark-mode redesign (current).** One centered search bar (`unique_identifier`/`stay_ID`/`stint_ID` + Search), nothing else on home; **result opens in a popup** (`<dialog>`) with the full pathway first, then a simple version; **Table view preserved** ("table look excellent"); simple **dark mode**; minimal chrome. No sidebar/Notion shell. Legacy `?style=` inert. 
- A lookup attaches output in a popup, not a new page. Popup order: full pathway, then simple version.
- **Full pathway preserved.** Complete detailed output first, byte-identical to `formatPathway()` (editable; Copy + source-only Export read it).
- **Simple version preserved.** Then, a vertical numbered list of just the **detention centers** in recorded order (`facility` name only, no `:CODE`, no other fields); currently-there (no book-out date) is red. NOT called "data centers".
- Existing UI copy and rendered pathway text stay byte-identical; new Table labels name fields already present in the data.

## Brand Commitments

Name and product language come from the existing desktop app and current web UI. Rendered pathway text stays byte-identical. Current redesign: simplified **dark mode**, single centered search bar, result **popup**, full output + simple detention-path version, table view kept. No invented facts; use "detention center", not "data centers".

## Evidence on Hand

`ice_detention_pathway.py` is the lookup and formatter source of truth. `website/frontend/worker/format.ts` is a verified byte-identical port. `website/offline/build_index.py` rebuilt all releases into `website/.build/r2`: 10,586,760 keys, 8,192 gzipped shards, ~1 GB. Test identifier `00001004d1cb0b011bdbcd2b81c4cd56569ca759` resolves in the NEW release. Demo `UFAKE-0001` is fabricated and labeled as such.

## Product Principles

- Preserve desktop behavior and rendered output exactly.
- Make the correct pathway readable in one fast lookup.
- Keep data provenance and watermarks visible.
- Keep private search history in the browser.
- Stay inside the free Cloudflare tier.

## Accessibility & Inclusion

Not specified beyond normal web expectations; preserve keyboard access, focus visibility, semantic controls, and readable text/contrast.

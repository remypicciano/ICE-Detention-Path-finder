---
name: Bronx — ICE Detention Pathway
description: Simple dark mode + sidebar. Persistent left sidebar (nav + per-person list); one search; result popup with simple detention path + full detailed output; table + datasets tables; modern bubbly. Every rendered pathway byte-identical.
colors:
  ground: "#14161a"
  panel: "#1a1d22"
  ink: "#dbe3e4"
  muted: "#9aa3ad"
  faint: "#7a8588"
  rule: "#262a31"
  rule-strong: "#333c3f"
  hover: "rgba(255, 255, 255, 0.06)"
  selected: "rgba(255, 255, 255, 0.10)"
  accent: "#d96a5a"
  accent-strong: "#b23a22"
  accent-ink: "#ffffff"
  danger: "#d96a5a"
  danger-wash: "rgba(217, 106, 90, 0.12)"
  scrim: "rgba(0, 0, 0, 0.55)"
  selection: "rgba(123, 231, 239, 0.22)"
typography:
  sans: "ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"
  mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace"
spacing: { scale: [4,8,12,16,24,32,48], measure: 72ch }
radii: { control: 3px, block: 4px, panel: 8px }
motion: "150ms ease; state feedback only; respect prefers-reduced-motion"
---

# Design system — Bronx simple dark mode

Simplified per user. Product truth unchanged (PRODUCT.md); previous visual worlds (production workbench, staging film, Notion shell) replaced.

## Thesis

**One centered search bar; result in a popup.** Dark. `#0b0e10` ground, `#111619` panel, `#dbe3e4` ink, `#98a4a7` muted, `#2a3235` rules, `#7be7ef` accent. No sidebar, no topbar nav on home, no cards-as-scaffold, no gradients/glass, no emoji, no decorative motion. Table view preserved. Main functionality: search + popup output (+ table + simple version).

## Structure

- **Home**: single `.lookup-form` `.intake`, centered (`720px`); identifier + Search; hint; no result block. `#identifier`, `name=identifier`, `name=release` hidden, `name=overrides`, `name=view=search`. In-place `POST /api/lookup` when JS; `POST /search` no-JS fallback.
- **Popup** `<dialog id="result-dialog">`: `showModal()`, Esc/close button, focus-trapped. Contains:
  - **Full path with all details** `#full-pathway`: `<textarea id="result-text">`, byte-identical `formatPathway()`, editable, mono, `white-space:pre`, not rewrapped. Copy + source-only Export read it.
  - **then Simple detention path** `#simple-version`: `<ol id="simple-version-list">`; numbered; **detention center name only**; recorded order; no `:CODE`, no other fields. currently-there (no book-out) red `#ff6b6b`. Clickable → `#center-panel` detail from `/facility-detail.json`.
- Actions in popup head: Copy, Manual entries…, Export JSON…, Check for Updates…, Close. **Manual `<dialog>`, `#center-panel`.**
- **Table view** preserved (`tablePage`): stay-block, hairline tables, `UNKNOWN`, `[MANUAL_EDIT original=…]`, `FOCUS`, arrests-without-stay, `#result-text`. "Table look excellent."
- **Simple version preserved** as above. 
- Terminology: **detention center** (not "data center"). No "data centers" wording.
- Other routes (Table/Bulk/Past lookups/Datasets/Help/demo) same dark shell; rendered text byte-identical. 

## Contrast / a11y

body+placeholder ≥4.5:1; `:focus-visible` 2px `--accent`; keyboard order=visual; ≥24px targets; `aria-labelledby`, `aria-current`, `role=status`, `role=alert`, native `<dialog>`; no color-only; reduced-motion. `format.ts` never edited.

## Quality-of-life features implemented

- **Sidebar** (reduce crowding): persistent dark left sidebar; nav; **People** per-person entries + nested sections; collapsible <900px with toggle + scrim; `Esc`.
- **Per-person saved locally** (feature 3): `bronx.persons.v1` per person, nested `sections` (full + simple); shown in sidebar + Past lookups; reopen.
- **Copy full path always** + `aria-live`; **Copy simple** (7: names-only numbered); **Copy shareable link** (8 `?q&release`); `navigator.clipboard` + `execCommand` fallback. No auto-copy race.
- **View toggle** (14): Full ↔ Simple ↔ Table, same result, no re-cache. `#table-link` table view kept.
- **Watermark + edited summary** (17): `#watermark`, `#edited-summary` (`edited-manual=…` or source), `#release` switcher. 
- **Past searches** (single `#history-button` → `#history-dialog`): past unique ids (`bronx.history.v1`, local); click reopens exact view as if searched + auto-copy full; also `/history`.
- **Offline-safe cached reopen** (23): persistent `bronx.lookup-cache.v1`; `?q=` restores from cache; no re-cache.
- **Table view kept** + **datasets table** (`/table`, `/datasets`): Release/Watermark/Keys/Shards; `UNKNOWN`, `[MANUAL_EDIT original=…]`, `FOCUS`, arrests-without-stay.
- **Restrained dark slate + single vermilion accent**; no bubbly/no decorative motion; 120ms state feedback; `prefers-reduced-motion`. Accent only for primary action/current/state. 

Terminology: **detention center** (not "data center").

## Required behaviors kept

byte-identical `formatPathway`; watermark; `edited-manual=…`; `[MANUAL_EDIT original=…]`; `[STAY n of total]`; `UNKNOWN`, `NO ARREST…`, `NO DETENTION…`, `CURRENTLY HELD`, `DISCREPANCY`, `SEPARATE STAY`; `UNKNOWN - CURRENTLY HELD (?)`; manual nine fields + All stays + per-stay; no `location`/`landmark` edit; `/api/lookup`; release; session cache; copy; export-json source-only; update check; demo `UFAKE-0001`; bulk 200 + temp R2; browser history `bronx.history.v1`; table + focus; `/health`; assets `/style.css /app.js /favicon.ico /ice-cube.png /facility-detail.json`.

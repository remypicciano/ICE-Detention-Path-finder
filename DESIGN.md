---
name: Bronx — ICE Detention Pathway
description: Print-edition journal style. Newsprint ground, ink-on-paper serif type, centered masthead, hairline rules, one editorial red. One shared shell for every route; full path byte-identical.
colors:
  paper: "#f7f3ea"
  panel: "#fcfaf5"
  map: "#ece6d9"
  ink: "#171512"
  muted: "#57524a"
  faint: "#6e685e"
  rule: "#d8d0c0"
  rule-strong: "#171512"
  accent: "#8d2b22"
  accent-strong: "#7a2017"
  accent-ink: "#fffaf0"
  danger: "#8d2b22"
  selection: "rgba(141, 43, 34, 0.16)"
typography:
  serif: "Georgia, 'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', 'Times New Roman', Times, serif"
  sans: "'Helvetica Neue', Helvetica, Arial, 'Liberation Sans', sans-serif"
  mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace"
spacing: { scale: [4,8,12,16,24,32,48], measure: 68ch }
radii: { control: 2px, block: 2px, panel: 2px }
motion: "140ms ease; state feedback only; map current animates unless reduced motion"
---

# Design system — Bronx print edition

## Thesis

**The site reads like a serious newspaper data desk.** Newsprint paper (`#f7f3ea`), dark ink (`#171512`), serif headlines and reading text, sans-serif labels and controls, monospace identifiers, hairline rules, and one deep editorial red (`#8d2b22`). No cards-as-scaffold, no gradients, no glass, no emoji, no rounded bubbles, no decorative motion.

## Structure

The frontend is a Vite + React + Tailwind CSS v4 app in `website/frontend/ui`, using shadcn components (Radix primitives, local source in `src/components/ui`). The Worker serves the built shell and JSON APIs. The newspaper tokens and component classes live in `src/index.css`; `src/lib/format.ts` is the unchanged byte-identical port.

- **Masthead** on every page (`Shell.tsx`): top line with "Independent public-records desk" and the date; centered serif nameplate "Bronx" with tagline; small-caps section nav (Look up a record, Why this exists, Movement map, Datasets, Help, About) between rules.
- **Home / lookup** (`HomePage.tsx`): front-page kicker, serif headline "Find one recorded custody path.", italic deck, then the centered search form with release select. Calls `/api/lookup` and opens the result dialog.
- **Explain** (`/explain`): front-page hero, mission column grid, a newspaper-style sample clipping, "by the numbers" list, built-with line, and the lookup form.
- **Result dialog** (Radix Dialog via shadcn): Esc/close button, focus-trapped. Contains:
  - **Full detention pathway**: textarea, byte-identical `formatPathway()`, editable, mono, `white-space:pre`, not rewrapped. Copy + source-only Export read it.
  - **then Simple detention path**: numbered list; **detention center name only**; recorded order; no `:CODE`, no other fields. currently-there (no book-out) red. Clickable → center detail dialog from `/facility-detail.json`.
  - Actions in the dialog head: Copy, Manual entries…, Export JSON…, Check for Updates…, Close. Demo path disables Manual entries and Export JSON. **Manual entries dialog** covers the nine web-editable fields for All stays and each stay.
- **Table view** (`TablePage.tsx`): headline + lede, hairline financial-style tables, `UNKNOWN`, `[MANUAL_EDIT original=…]`, `FOCUS`, arrests-without-stay.
- **Movement map** (`/tracker`, `TrackerPage.tsx`): print-style lower-48 Albers map on paper tone, drawn on canvas. Dark ink centers and deep-red currents; thickness, darkness, and speed grow with recorded moves. Click a center to filter, pause control, busiest-routes list, hover details, reduced-motion support; paints one static frame before animation starts.
- Other routes (Bulk/Past lookups/Datasets/Help/About/demo) use the same masthead shell; rendered text byte-identical.
- **Colophon footer**: double rule, independent-tool disclaimer, watermark, section links.
- **Live counter**: fixed small paper tally at bottom left; inline copy in the result dialog.

## Contrast / a11y

Body and placeholder text ≥4.5:1 on paper; `:focus-visible` 2px `--accent`; keyboard order equals visual order; ≥24px targets; `aria-labelledby`, `aria-current`, `role=status`, `role=alert`, native `<dialog>`; no color-only signals; reduced-motion respected. `format.ts` never edited.

## Required behaviors kept

byte-identical `formatPathway`; watermark; `edited-manual=…`; `[MANUAL_EDIT original=…]`; `[STAY n of total]`; `UNKNOWN`, `NO ARREST…`, `NO DETENTION…`, `CURRENTLY HELD`, `DISCREPANCY`, `SEPARATE STAY`; `UNKNOWN - CURRENTLY HELD (?)`; manual nine fields + All stays + per-stay; no `location`/`landmark` edit; `/api/lookup`; release; lookup cache `bronx.lookup-cache.v1`; saved people `bronx.persons.v1`; copy; export-json source-only; update check; demo `UFAKE-0001`; bulk 200 + temp R2; browser history `bronx.history.v1`; table + focus; `/health`; SPA assets under `/assets/*` plus reference `/us-states.json /favicon.ico /ice-cube.png /facility-detail.json`; `/tracker`; `/api/tracker`; `/api/manifest`; `/api/bulk`; `/api/update-check`.

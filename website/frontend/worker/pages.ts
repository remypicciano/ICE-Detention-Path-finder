// Server-rendered HTML. No data access or request routing here.
//
// Visual world: Notion-style operating surface (see /DESIGN.md).
// One shell for every route; every person is a page in the sidebar.
// Rendered pathway text is produced by format.ts and is byte-identical;
// nothing in this file alters `result.text`.

import {
  editedDisplayValue,
  facilityPath,
  WEB_EDITABLE_FIELDS,
  type Overrides,
  type PathwayDoc,
  type SimpleCenter,
} from "./format";

export type ReleaseInfo = {
  key: string;
  label: string;
  tag: string;
  watermark: string;
  identifiers: number;
  shards: number;
};

export type Manifest = {
  schema_version: number;
  built_at: string;
  app_version: string;
  default_release: string;
  releases: ReleaseInfo[];
};

// Style names remain accepted for old links; rendering is one committed world.
export const STYLES = ["record", "film"] as const;
export type Style = (typeof STYLES)[number];

const STYLE_ALIASES: Record<string, Style> = {
  console: "film",
  dossier: "film",
  manifest: "film",
  reading: "film",
};

export function styleOf(value: unknown): Style {
  const key = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (STYLES.includes(key as Style)) return key as Style;
  return STYLE_ALIASES[key] ?? "record";
}

export type Result = {
  doc: PathwayDoc;
  overrides: Overrides;
  text: string;
  status: string;
  identifier: string;
  historyEntry: {
    identifier: string;
    searched_at: string;
    n_stays: number;
    n_rows: number;
    label: string | null;
  };
};

export type BulkResult = {
  identifier: string;
  label: string | null;
  status: "ok" | "error";
  pathway: PathwayDoc | null;
  text: string | null;
  detail: string;
  error?: string;
  history_entry: Result["historyEntry"] | null;
};

export type IndexOptions = {
  manifest: Manifest;
  result: Result | null;
  status: string;
  error: string | null;
  updateMessage: string | null;
  enteredIdentifier: string;
  enteredRelease: string;
  style: Style;
  revealed?: boolean;
};

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const attr = escapeHtml;

function isoNow(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

function releaseOptions(releases: ReleaseInfo[], selected: string): string {
  if (!releases.length) return '<option value="">No datasets installed</option>';
  return releases
    .map(
      (r) =>
        `<option value="${attr(r.key)}"${r.key === selected ? " selected" : ""}>${attr(r.label)}</option>`,
    )
    .join("");
}

// ---------------------------------------------------------------------------
// Inline SVG icons. No icon font, no emoji; every icon is aria-hidden.
// ---------------------------------------------------------------------------

const ICONS = {
  search: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14"/></svg>`,
  home: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2.5 7 8 2.5 13.5 7"/><path d="M4 6.5V13h8V6.5"/></svg>`,
  table: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="1"/><path d="M2 6h12M6 6v7.5"/></svg>`,
  bulk: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 2.5h8v11H4z"/><path d="M6 5.5h4M6 8h4M6 10.5h2"/></svg>`,
  history: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.4"/></svg>`,
  datasets: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><ellipse cx="8" cy="3.5" rx="5.5" ry="2"/><path d="M2.5 3.5v9c0 1.1 2.46 2 5.5 2s5.5-.9 5.5-2v-9"/><path d="M2.5 8c0 1.1 2.46 2 5.5 2s5.5-.9 5.5-2"/></svg>`,
  help: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M6.3 6.2a1.8 1.8 0 1 1 2.9 1.4c-.6.5-1.2.8-1.2 1.6"/><circle cx="8" cy="11.4" r=".4" fill="currentColor" stroke="none"/></svg>`,
  person: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="5.5" r="2.6"/><path d="M3.5 13c.6-2.4 2.4-3.6 4.5-3.6s3.9 1.2 4.5 3.6"/></svg>`,
  page: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 2.5h5l3 3v8H4z"/><path d="M9 2.5v3h3"/></svg>`,
  list: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5.5 4h8M5.5 8h8M5.5 12h8"/><circle cx="2.5" cy="4" r=".6" fill="currentColor" stroke="none"/><circle cx="2.5" cy="8" r=".6" fill="currentColor" stroke="none"/><circle cx="2.5" cy="12" r=".6" fill="currentColor" stroke="none"/></svg>`,
  copy: `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg>`,
  download: `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M8 2.5v8"/><path d="M4.5 7 8 10.5 11.5 7"/><path d="M3 13h10"/></svg>`,
  edit: `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M11 2.5 13.5 5 5.5 13H3v-2.5z"/></svg>`,
  update: `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.5"/><path d="M13 2.5V5h-2.5"/></svg>`,
  menu: `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2.5 4h11M2.5 8h11M2.5 12h11"/></svg>`,
} as const;

function overlayForms(overrides: Overrides, view = "search"): string {
  return `<dialog id="manual-dialog" class="modal">
  <form id="manual-form" method="post" action="/manual" class="stack">
    <div class="modal-head">
      <h2>Manual entries</h2>
      <button type="button" id="manual-cancel" class="icon-button secondary" aria-label="Close">✕</button>
    </div>
    <p class="hint">Leave a box empty to publish the recorded value. A filled box replaces it and is tagged <code>[MANUAL_EDIT original=…]</code> where it lands. “All stays” applies everywhere a stay does not override it.</p>
    <input type="hidden" name="identifier" id="manual-identifier">
    <input type="hidden" name="release" id="manual-release">
    <input type="hidden" name="overrides" id="manual-overrides">
    <input type="hidden" name="view" value="${attr(view)}">
    <div id="manual-fields" class="manual-fields"></div>
    <div class="modal-actions">
      <button type="button" id="manual-clear" class="secondary">Clear all</button>
      <button type="submit" class="primary">Apply</button>
    </div>
  </form>
</dialog>

<form id="export-form" method="post" action="/export-json" class="hidden-form">
  <input type="hidden" name="identifier" id="export-identifier">
  <input type="hidden" name="release" id="export-release">
</form>

<form id="update-form" method="post" action="/update-check" class="hidden-form">
  <input type="hidden" name="identifier" id="update-identifier">
  <input type="hidden" name="release" id="update-release">
  <input type="hidden" name="overrides" id="update-overrides">
  <input type="hidden" name="view" value="${attr(view)}">
</form>

<dialog class="center-panel" id="center-panel" aria-labelledby="center-panel-title">
  <div class="simple-path-head">
    <h2 id="center-panel-title">Detention center</h2>
    <button type="button" id="center-panel-close" class="secondary">Close</button>
  </div>
  <dl id="center-panel-body"></dl>
</dialog>`;
}

function notices(options: IndexOptions): string {
  return [
    options.updateMessage
      ? `<div class="notice" role="status"><pre>${escapeHtml(options.updateMessage)}</pre></div>`
      : "",
    options.error ? `<div class="alert" role="alert">${escapeHtml(options.error)}</div>` : "",
  ].join("\n");
}

function enteredIdentifier(options: IndexOptions): string {
  const result = options.result;
  return options.enteredIdentifier || (result && result.identifier !== "UFAKE-0001" ? result.identifier : "");
}

function tableQueryHref(identifier: string, release: string, overrides: Overrides): string {
  if (!identifier) return "/table";
  const params = new URLSearchParams();
  params.set("q", identifier);
  if (release) params.set("release", release);
  const overrideText = JSON.stringify(overrides);
  if (overrideText !== "{}") params.set("overrides", overrideText);
  return `/table?${params.toString()}`;
}

// ---------------------------------------------------------------------------
// App shell: Notion-style sidebar + main. `staging` no longer forks visuals.
// ---------------------------------------------------------------------------

export function layout(
  title: string, content: string, manifest: Manifest, result: Result | null = null,
  inlineSearch = true, _style: Style = "record", _staging = false, _revealed = true,
  _tableHref = "/table", _bare = false, _a?: string, _b?: string,
): string {
  const editable = JSON.stringify(WEB_EDITABLE_FIELDS);
  const resultAttrs = result
    ? `data-stay-count="${result.doc.totals.stays}" data-history-entry='${attr(JSON.stringify(result.historyEntry))}' data-overrides='${attr(JSON.stringify(result.overrides))}' data-facilities='${attr(JSON.stringify(facilityPath(result.doc)))}'`
    : `data-stay-count="0" data-overrides='{}' data-facilities='[]'`;
  const watermarkFirst = manifest.releases[0]?.watermark ?? "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#14161a">
  <title>${attr(title)} · Bronx</title>
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="stylesheet" href="/style.css">
  <script src="/app.js" defer></script>
</head>
<body data-base="" data-inline-search="${inlineSearch ? "1" : "0"}" data-style="dark" data-stage="work" data-index-build="${attr(manifest.built_at)}" data-editable-fields='${attr(editable)}' ${resultAttrs}>
  <a class="skip-link" href="#main">Skip to content</a>
  <div class="line-counter" data-line-counter title="Detention rows returned by lookups on this site" hidden><span class="line-counter-label">Lines pulled</span><span class="line-counter-value js-line-counter-value">0</span></div>
  <main class="main" id="main">
${content}
  </main>
  <footer class="app-footer"><p>Independent tool. Recorded history, not confirmed outcomes. Verify consequential claims against primary records. <span class="watermark">${escapeHtml(watermarkFirst)}</span></p><p class="footer-links"><a href="/about">About this project</a> · <a href="/help">Help</a> · <a href="/datasets">Datasets</a> · <a href="/bulk">Bulk search</a> · <a href="/tracker">Movement map</a></p></footer>
</body>
</html>`;
}

function enteredIdentifierSafe(result: Result | null): string {
  return result && result.identifier !== "UFAKE-0001" ? result.identifier : "";
}

// ---------------------------------------------------------------------------
// Person page: one Notion-style page per person.
//   full pathway (byte-identical) -> then simple version (detention centers only)
//   + per-person sidebar.
// ---------------------------------------------------------------------------

function simpleVersionItem(center: SimpleCenter, index: number): string {
  const currently = center.currentlyThere ? ' data-currently-there="true"' : "";
  return `<li class="center${center.currentlyThere ? " currently-there" : ""}"${currently} data-index="${index}">
      <button type="button" class="center-button" data-center-name="${attr(center.name)}" data-center-currently="${center.currentlyThere ? "1" : "0"}"${center.code ? ` data-center-code="${attr(center.code)}"` : ""}>
        <span class="num" aria-hidden="true">${index + 1}.</span>
        <span class="center-name">${escapeHtml(center.name)}</span>
        <span class="visually-hidden">${center.currentlyThere ? "(currently there; no book-out date recorded)" : ""}</span>
      </button>
    </li>`;
}

function simpleVersionListHtml(facilities: SimpleCenter[]): string {
  if (!facilities.length) return "";
  return facilities.map((c, i) => simpleVersionItem(c, i)).join("\n");
}

function explainHero(): string {
  return `<header class="home-nav">
  <a class="home-brand" href="/"><span class="home-mark" aria-hidden="true"></span>ICE Detention Pathway</a>
  <nav class="home-nav-links" aria-label="Project">
    <a href="/about">About the project</a>
    <a href="/help">How to read a pathway</a>
    <a href="/datasets">Datasets</a>
    <a href="https://github.com/remypicciano/ICE-Detention-Path-finder">GitHub</a>
  </nav>
</header>
<section class="hero">
  <p class="eyebrow">Public ICE records → one readable path</p>
  <h1>Every recorded detention, in the right order.</h1>
  <p class="hero-lede">Give it one identifier. It finds every arrest and detention record, groups them into stays, and keeps separate stays apart, so 73 days never reads as 16 months.</p>
  <div class="hero-actions">
    <a class="primary hero-cta" href="/demo">See a worked example →</a>
    <a class="secondary hero-cta" href="/about">Read the case study</a>
  </div>
  <p class="hero-note">Fabricated example. One click, no identifier needed.</p>
</section>
<section class="mission" aria-label="Mission statement">
  <h2>Why this exists</h2>
  <p class="mission-lede">ICE publishes detention records as linked tables. Each row is accurate, but the story is hard to read. A careless join chains separate detentions into one fake path. People deserve the recorded order, with gaps and unknowns shown.</p>
  <div class="mission-grid">
    <div><h3>Why it is being done</h3><p>Someone released and detained again months later should not read as one unbroken stay. The tool exists to stop that error and to show what the record actually says.</p></div>
    <div><h3>Who it is built for</h3><p>Families trying to understand a custody record, immigration lawyers and paralegals, reporters and researchers, and anyone building on public ICE data.</p></div>
    <div><h3>How it helps others</h3><p>One identifier becomes a readable timeline in seconds. Every stay stays separate, missing dates print as UNKNOWN, and every value traces to its source row. No account and no fee.</p></div>
  </div>
</section>
<section class="home-sample" aria-label="What the output looks like">
  <div class="sample-card">
    <div class="sample-head"><span class="sample-id">UFAKE-0001</span><span class="sample-tag">Fabricated example</span></div>
    <ol class="sample-stays">
      <li>
        <span class="sample-stay-label">Stay 1 of 2</span>
        <span class="sample-path">NO ARREST RECORD → Montgomery Processing Center</span>
        <span class="sample-meta">Book-in 2024-09-16 · Book-out 2024-11-29</span>
      </li>
      <li class="sample-gap">Released (Paroled) · not in ICE custody for 396 days</li>
      <li>
        <span class="sample-stay-label">Stay 2 of 2</span>
        <span class="sample-path">Arrest in New York → NYC Hold Room → MDC Brooklyn</span>
        <span class="sample-meta">Book-out UNKNOWN · currently held (?)</span>
      </li>
    </ol>
    <p class="sample-foot">Two stays stay separate. Missing dates print as UNKNOWN, not as a guess.</p>
  </div>
  <ul class="home-facts">
    <li><strong>10.6M</strong> indexed keys across 2 public releases</li>
    <li><strong>104</strong> automated tests, lint, and type checks in CI</li>
    <li><strong>$0</strong> server cost: Cloudflare Workers Free and R2 Free</li>
    <li><strong>Byte-identical</strong> output in the desktop app and the web app</li>
  </ul>
</section>
<section class="built-with" aria-label="How this was built">
  <h2>Built with free tools only</h2>
  <p>Public <a href="https://deportationdata.org/data/processed/ice.html">FOIA data from the Deportation Data Project</a>, <a href="https://github.com/remypicciano/ICE-Detention-Path-finder">open-source code</a>, and <a href="https://workers.cloudflare.com/">Cloudflare's free tier</a>. No paid services and no accounts.</p>
</section>
<section class="home-search">
  <p class="home-search-label">Or look up a real identifier</p>`;
}

export function explainPage(
  manifest: Manifest,
  style: Style = "record",
  staging = false,
  defaultRelease = "",
): string {
  const content = `<section class="intake home">
  ${explainHero()}
  <form id="search-form" method="post" action="/search" class="lookup-form" role="search">
    <input type="hidden" name="overrides" id="overrides-input" value="{{}}">
    <input type="hidden" name="view" value="search">
    <input type="hidden" name="release" id="release" value="${attr(defaultRelease)}">
    <label class="visually-hidden" for="identifier">Unique identifier, stay ID, or stint ID</label>
    <input id="identifier" name="identifier" type="text" maxlength="200" autocomplete="off" spellcheck="false"
           placeholder="Unique identifier…">
    <button type="submit" class="primary">Search</button>
  </form>
  <p class="intake-hint">Paste a <code>unique_identifier</code>, <code>stay_ID</code>, or <code>stint_ID</code>. Records come from public FOIA releases.</p>
  <p class="intake-hint"><a href="/">Go to the search page</a> · <a href="/about">About this project</a> · <a href="/help">How to read a pathway</a></p>
</section>`;
  return layout("Why this exists", content, manifest, null, false, style, staging);
}

function personPage(options: IndexOptions, _staging: boolean, view: "search" | "table" = "search"): string {
  const { manifest, result, status, style } = options;
  const selected = options.enteredRelease || manifest.default_release;
  const entered = enteredIdentifier(options);
  const overrides = result ? result.overrides : {};
  const personId = entered || (result ? result.identifier : "");
  const facilities = result ? facilityPath(result.doc) : [];
  const hasResult = Boolean(result);

  // ONE centered search bar. NOTHING else. Core: search unique id -> full path.
  const searchForm = `<form id="search-form" method="post" action="/search" class="lookup-form" role="search">
    <input type="hidden" name="overrides" id="overrides-input" value='${attr(JSON.stringify(overrides))}'>
    <input type="hidden" name="view" value="search">
    <input type="hidden" name="release" id="release" value="${attr(selected)}">
    <label class="visually-hidden" for="identifier">Unique identifier, stay ID, or stint ID</label>
    <input id="identifier" name="identifier" type="text" maxlength="200" autocomplete="off" spellcheck="false"
           placeholder="Unique identifier…" value="${attr(entered)}" autofocus>
    <button type="submit" class="primary">Search</button>
  </form>
  <button type="button" id="history-button" class="history-button" aria-haspopup="dialog">Past searches</button>`;

  const content = `<section class="intake${hasResult ? " revealed" : ""}">
  ${searchForm}
  ${notices(options)}
</section>

<dialog id="result-dialog" class="result-dialog" aria-labelledby="result-title"${hasResult ? " open" : ""}>
  <div class="dialog-head">
    <h2 id="result-title" class="person-name">${escapeHtml(personId || "Pathway")}</h2>
    <div class="line-counter line-counter-inline" data-line-counter title="Detention rows returned by lookups on this site" hidden><span class="line-counter-label">Lines pulled</span><span class="line-counter-value js-line-counter-value">0</span></div>
    <div class="dialog-actions">
      <button type="button" id="copy-button" class="primary">Copy full path</button>
      <button type="button" id="result-close" class="secondary" aria-label="Close">Close</button>
    </div>
  </div>
  <p class="status" id="status-line" role="status" aria-live="polite">${escapeHtml(status)}</p>
  <section class="full-pathway" id="full-pathway" aria-label="Full pathway">
    <label class="visually-hidden" for="result-text">Full detention pathway</label>
    <textarea id="result-text" spellcheck="false" rows="18" aria-label="Full detention pathway">${escapeHtml(result?.text ?? "")}</textarea>
  </section>
  <section class="simple-version" id="simple-version" aria-label="Simple detention path"${facilities.length ? "" : " hidden"}>
    <ol class="simple-version-list" id="simple-version-list">${simpleVersionListHtml(facilities)}</ol>
  </section>
</dialog>

${overlayForms(overrides, view)}

<dialog id="history-dialog" class="history-dialog" aria-labelledby="history-dialog-title">
  <div class="dialog-head">
    <h2 id="history-dialog-title">Past searches</h2>
    <button type="button" id="history-close" class="secondary" aria-label="Close">Close</button>
  </div>
  <p class="hint">Pick a unique identifier to reopen the exact view. Stored locally in this browser. <a href="/history">View all…</a></p>
  <ul class="history-list" id="history-list"></ul>
  <p class="hint" id="history-dialog-empty" hidden>No past searches yet.</p>
</dialog>`;

  return layout(personId || "Search", content, manifest, result, true, style, true, true, "/table", false);
}

// Search person page (was production workbench / staging one-bar; one shell now).
export function indexPage(options: IndexOptions): string {
  return personPage(options, false);
}

// Staging alias kept for index.ts; renders the same Notion shell.
export function lookupPage(options: IndexOptions): string {
  return personPage(options, true);
}

// ---------------------------------------------------------------------------
// Table view (unchanged data semantics, Notion shell)
// ---------------------------------------------------------------------------

type TableArrest = {
  date_time: string | null;
  date_only: string | null;
  location: string | null;
  landmark: string | null;
  apprehension_state_fill_source: string | null;
  _landmark_field?: string;
};

type TableRow = { book_in: string | null; facility: string | null; book_out: string | null };

type TableStay = {
  stay_id: string | null;
  arrest: TableArrest | null;
  entry_program: string | null;
  entry_aor: string | null;
  release_reason: string | null;
  stint_ids: (string | null)[];
  program_variance: string | null;
  aor_variance: string | null;
  start: string | null;
  end: string | null;
  summary: Record<string, string | null> | null;
  rows: TableRow[];
  _all_programs?: string[];
  _all_aors?: string[];
  _summary_fields?: Record<string, string | null> | null;
};

const TABLE_SUMMARY_FIELDS = [
  ["classification", "classification"],
  ["case_status", "case_status"],
  ["threat_level", "threat_level"],
  ["final_order", "final_order"],
  ["final_order_date", "final_order_date"],
  ["departed", "departed"],
  ["charge", "final_charge"],
] as const;

function editedCell(value: string): string {
  const raw = value || "";
  const match = raw.match(/^(.*?) \[MANUAL_EDIT original=(.*)\]$/);
  if (!match) return raw ? escapeHtml(raw) : '<span class="muted">—</span>';
  const shown = match[1] ? escapeHtml(match[1]) : '<span class="muted">—</span>';
  return `${shown} <span class="manual-tag">[MANUAL_EDIT original=${escapeHtml(match[2])}]</span>`;
}

function sourceDateCell(value: string | null): string {
  if (!value) return '<span class="unknown">UNKNOWN</span>';
  return `<time datetime="${attr(value)}">${escapeHtml(value)}</time>`;
}

function fact(label: string, value: string): string {
  return `<div><dt>${escapeHtml(label)}</dt><dd>${value}</dd></div>`;
}

function stayFacts(stay: TableStay, number: number, overrides: Overrides): string {
  const arrest = stay.arrest;
  const arrestDate = arrest
    ? arrest.date_time
      ? sourceDateCell(arrest.date_time)
      : arrest.date_only
        ? escapeHtml(arrest.date_only)
        : "UNKNOWN ARREST DATE"
    : escapeHtml("NO ARREST RECORD IN THIS DATASET");
  const location = arrest
    ? editedCell(
        editedDisplayValue(overrides, "location", arrest.location || "UNKNOWN ARREST LOCATION", number),
      )
    : '<span class="muted">—</span>';
  const landmark = arrest
    ? editedCell(editedDisplayValue(overrides, "landmark", arrest.landmark, number))
    : '<span class="muted">—</span>';
  const provenance = arrest
    ? editedCell(arrest.apprehension_state_fill_source || "")
    : '<span class="muted">—</span>';
  const values = stay._summary_fields ?? stay.summary ?? {};
  const summary = TABLE_SUMMARY_FIELDS.filter(([, key]) => Boolean(values[key])).map(([label, key]) =>
    fact(label, editedCell(editedDisplayValue(overrides, label, values[key], number))),
  );
  const programs = (stay._all_programs || []).filter((value) => value && value !== stay.entry_program);
  const aors = (stay._all_aors || []).filter((value) => value && value !== stay.entry_aor);
  return `<dl class="stay-facts">
  ${fact("arrest", arrestDate)}
  ${fact("location", location)}
  ${fact("landmark", landmark)}
  ${fact("provenance", provenance)}
  ${fact("final_program", editedCell(editedDisplayValue(overrides, "final_program", stay.entry_program, number)))}
  ${fact("book_in_aor", editedCell(editedDisplayValue(overrides, "book_in_aor", stay.entry_aor, number)))}
  ${fact("release_reason", editedCell(stay.release_reason || ""))}
  ${programs.length ? fact("stint programs", editedCell(programs.join("; "))) : ""}
  ${aors.length ? fact("stint AORs", editedCell(aors.join("; "))) : ""}
  ${summary.join("\n  ")}
</dl>`;
}

function stintRows(stay: TableStay): string {
  if (!stay.rows.length) {
    return '<tr><td colspan="5">NO DETENTION RECORD IN THIS DATASET</td></tr>';
  }
  return stay.rows
    .map(
      (row, index) => {
        const stintId = stay.stint_ids[index];
        return `<tr>
        <td>${index + 1}</td>
        <td>${stintId ? `<code>${escapeHtml(stintId)}</code>` : '<span class="muted">—</span>'}</td>
        <td>${sourceDateCell(row.book_in)}</td>
        <td>${escapeHtml(row.facility || "UNKNOWN DETENTION CENTER")}</td>
        <td>${sourceDateCell(row.book_out)}</td>
      </tr>`;
      },
    )
    .join("\n");
}

function staysTable(doc: PathwayDoc, overrides: Overrides): string {
  const stays = doc.stays as TableStay[];
  const focused = doc.focus_stay_id;
  const sections = stays.map((stay, index) => {
    const number = index + 1;
    const isFocused = focused !== null && stay.stay_id === focused;
    return `<section class="stay-block${isFocused ? " focused" : ""}">
  <div class="stay-head">
    <h2>STAY ${number} of ${stays.length}</h2>
    <code>${escapeHtml(stay.stay_id || "UNKNOWN STAY ID")}</code>
    ${isFocused ? '<span class="focus-mark">FOCUS</span>' : ""}
  </div>
  ${stayFacts(stay, number, overrides)}
  <div class="data-table-wrap">
    <table class="data-table stays-table">
      <thead><tr><th>#</th><th>Stint ID</th><th>Book in</th><th>Facility</th><th>Book out</th></tr></thead>
      <tbody>${stintRows(stay)}</tbody>
    </table>
  </div>
</section>`;
  });
  return sections.length
    ? sections.join("\n")
    : '<p class="table-empty">NO DETENTION RECORD IN THIS DATASET</p>';
}

function looseArrestsTable(doc: PathwayDoc, overrides: Overrides): string {
  const arrests = doc.arrests_without_stay as TableArrest[];
  if (!arrests.length) return "";
  const rows = arrests
    .map((arrest, index) => {
      const date = arrest.date_time
        ? sourceDateCell(arrest.date_time)
        : arrest.date_only
          ? escapeHtml(arrest.date_only)
          : "UNKNOWN ARREST DATE";
      return `<tr>
        <td>${index + 1}</td>
        <td>${date}</td>
        <td>${editedCell(editedDisplayValue(overrides, "location", arrest.location || "UNKNOWN ARREST LOCATION"))}</td>
        <td>${editedCell(editedDisplayValue(overrides, "landmark", arrest.landmark))}</td>
        <td>${editedCell(arrest.apprehension_state_fill_source || "")}</td>
      </tr>`;
    })
    .join("\n");
  return `<section class="stay-block loose-arrests">
  <div class="stay-head"><h2>Arrests without a stay</h2></div>
  <div class="data-table-wrap">
    <table class="data-table stays-table">
      <thead><tr><th>#</th><th>Arrest date</th><th>Location</th><th>Landmark</th><th>Provenance</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>
</section>`;
}

export function tablePage(options: IndexOptions): string {
  const { manifest, result, status, style } = options;
  const entered = enteredIdentifier(options);
  const selected = options.enteredRelease || manifest.default_release;
  const overrides = result ? result.overrides : {};
  const tableHref = tableQueryHref(entered, selected, overrides);
  const head = `<div class="panel-head">
    <div class="panel-title">
      <h1>Reconstruct a recorded route through ICE custody.</h1>
      <p class="lede">Paste a <code>unique_identifier</code>, <code>stay_ID</code>, or <code>stint_ID</code>. Every recorded stay is shown separately, in book-in order.</p>
    </div>
  </div>`;
  const actions = `<div class="lookup-actions">
    <button type="button" id="copy-button" class="secondary">Copy to Clipboard</button>
    <button type="button" id="manual-button" class="secondary">All manual entries…</button>
    <button type="button" id="export-button" class="secondary">Export JSON…</button>
    <button type="button" id="update-button" class="secondary">Check for Updates…</button>
    <a href="/demo">Load the demo pathway</a>
    <a href="/bulk">Bulk Search…</a>
  </div>`;
  const table = result
    ? `${staysTable(result.doc, overrides)}${looseArrestsTable(result.doc, overrides)}`
    : '<p class="table-empty">Paste an identifier and select Search.</p>';
  const content = `<section class="table-panel">
  ${head}
  <div class="notice-slot">${notices(options)}</div>
  <form id="table-search-form" method="get" action="/table" class="lookup-form" role="search">
    <input type="hidden" name="overrides" value='${attr(JSON.stringify(overrides))}'>
    <input type="hidden" name="view" value="table">
    <label class="visually-hidden" for="table-release">Release</label>
    <select id="table-release" name="release">${releaseOptions(manifest.releases, selected)}</select>
    <label class="visually-hidden" for="table-identifier">Unique identifier, stay ID, or stint ID</label>
    <input id="table-identifier" name="q" type="text" maxlength="200" autocomplete="off" spellcheck="false"
           placeholder="Paste an identifier…" value="${attr(entered)}">
    <button type="submit" class="primary">Search</button>
  </form>
  <div class="table-block">
    <p class="status" id="status-line" role="status">${escapeHtml(status)}</p>
    <textarea id="result-text" hidden spellcheck="false">${escapeHtml(result?.text ?? "")}</textarea>
    ${table}
  </div>
  ${actions}
</section>

${overlayForms(overrides, "table")}`;
  return layout("Table", content, manifest, result, false, style, true, true, tableHref, false, entered, selected);
}

// ---------------------------------------------------------------------------
// Bulk, history, help, datasets
// ---------------------------------------------------------------------------

export function bulkPage(
  manifest: Manifest,
  results: BulkResult[] | null,
  summary: { found: number; failed: number; total: number } | null,
  error: string | null,
  token: string | null,
  style: Style = "record",
  staging = false,
): string {
  const alert = error ? `<div class="alert" role="alert">${escapeHtml(error)}</div>` : "";
  let resultPanel = "";
  if (results && summary && token) {
    const rows = results
      .map(
        (r, i) => `<tr class="clickable" data-detail-index="${i}">
        <td><span class="pill ${r.status === "ok" ? "ok" : "bad"}">${attr(r.status)}</span></td>
        <td>${escapeHtml(r.identifier)}</td>
        <td>${escapeHtml(r.label ?? "")}</td>
        <td>${escapeHtml(r.detail)}</td>
      </tr>`,
      )
      .join("\n");
    resultPanel = `
<section class="panel">
  <div class="section-head">
    <h2>Results</h2>
    <div class="toolbar inline">
      <a class="secondary" href="/bulk/${attr(token)}/export.json">Export JSON…</a>
      <a class="secondary" href="/bulk/${attr(token)}/export.txt">Export Text…</a>
    </div>
  </div>
  <p class="status">Done: ${summary.found} found, ${summary.failed} failed of ${summary.total}.</p>
  <div class="data-table-wrap">
    <table class="data-table" id="bulk-table">
      <thead><tr><th>Status</th><th>Identifier</th><th>Label</th><th>Details</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>
  <div class="field detail-field">
    <label for="bulk-detail">Detail</label>
    <textarea id="bulk-detail" rows="12" readonly></textarea>
  </div>
  <div id="bulk-results-data" data-results='${attr(JSON.stringify(results))}' hidden></div>
</section>`;
  }
  const content = `<section class="panel bulk-panel">
  <div class="panel-head">
    <div class="panel-title">
      <h1>Run a list of identifiers.</h1>
      <p class="tagline">Bulk search</p>
      <p class="lede">Load a JSON file or paste the list. Failed lookups are reported per row and never stop the batch.</p>
    </div>
  </div>

  ${alert}

  <form method="post" action="/bulk" enctype="multipart/form-data" class="stack">
    <div class="field-row">
      <div class="field grow">
        <label for="bulk-file">Identifiers JSON</label>
        <input id="bulk-file" name="file" type="file" accept=".json,.txt,application/json,text/plain">
      </div>
      <div class="field">
        <label for="bulk-release">Release</label>
        <select id="bulk-release" name="release">${releaseOptions(manifest.releases, manifest.default_release)}</select>
      </div>
    </div>
    <div class="field">
      <label for="bulk-payload">Or paste JSON</label>
      <textarea id="bulk-payload" name="payload" rows="6" spellcheck="false" placeholder='["id1", "id2"]'></textarea>
    </div>
    <p class="hint">Accepted shapes: <code>["id1","id2"]</code>, <code>{"identifiers": [...]}</code>, or objects with <code>identifier</code> and optional <code>label</code>. Limit 200 identifiers.</p>
    <div><button type="submit" class="primary">Run bulk search</button></div>
  </form>
</section>${resultPanel}`;
  return layout("Bulk search", content, manifest, null, false, style, staging);
}

export function historyPage(manifest: Manifest, style: Style = "record", staging = false): string {
  const content = `<section class="panel">
  <div class="panel-head">
    <div class="panel-title">
      <h1>Every lookup in this browser.</h1>
      <p class="tagline">Past lookups</p>
      <p class="lede">Stored locally in your browser, never on the server. Click a row to search that identifier again.</p>
    </div>
  </div>
  <div class="field">
    <label for="history-filter">Filter</label>
    <input id="history-filter" type="search" placeholder="Filter by identifier or label…" autocomplete="off">
  </div>
  <div class="lookup-actions history-actions">
    <button type="button" id="export-csv" class="secondary">Export CSV</button>
    <button type="button" id="clear-history" class="secondary">Clear history</button>
  </div>
  <div class="data-table-wrap">
    <table class="data-table" id="history-table">
      <thead><tr><th>Searched</th><th>Identifier</th><th>Stays</th><th>Rows</th><th>Label</th></tr></thead>
      <tbody></tbody>
    </table>
  </div>
  <p class="hint" id="history-empty" hidden>No lookups yet.</p>
</section>`;
  return layout("Past lookups", content, manifest, null, false, style, staging);
}

export function helpPage(manifest: Manifest, style: Style = "record", staging = false): string {
  const content = `<section class="panel prose">
  <div class="panel-head">
    <div class="panel-title">
      <h1>How to read a pathway.</h1>
      <p class="tagline">Help / About</p>
    </div>
  </div>

  <h2>How to search</h2>
  <ol>
    <li>Paste a <code>unique_identifier</code>, <code>stay_ID</code>, or <code>stint_ID</code> into the search bar and select Search (or press Return).</li>
    <li>The lookup finds every detention and arrest record for that identifier, groups detentions into stays, and orders each stay by book-in time.</li>
    <li>A popup shows the full pathway with all details first, then a simple version with just the detention centers in order. The Table view shows the same result as structured tables.</li>
    <li>Use Copy for the text currently shown, or Export JSON for the recorded pathway as structured data.</li>
    <li>Recent lookups stay in this browser; use Past lookups for the full, filterable list.</li>
  </ol>

  <h2>Full pathway and simple version</h2>
  <p>The full pathway is the complete detailed output, byte-identical to the desktop formatter: watermark line, then each stay, arrest, book-in/book-out, facility, provenance, and summary. Then a simple version lists just the detention centers in recorded order, numbered; a center with no book-out date is marked currently there.</p>

  <h2>What you cannot change here</h2>
  <p>Arrest location is deliberately not editable in the web app. A public visitor must not be able to print an invented address into a pathway. Other recorded fields can still be corrected with All manual entries…; each correction is tagged inline with the value it replaced, and Export JSON always contains source data only.</p>

  <h2>Separate stays</h2>
  <p>A person may be detained more than once. Each continuous period in custody is a stay, and each facility placement inside a stay is a stint. Multiple stays are labelled <code>[STAY n of total]</code> with the gap between them shown, for example, as <code>=== RELEASED (Paroled); NOT IN ICE CUSTODY FOR 396 days ===</code>. Separate stays are never joined into one pathway.</p>

  <h2>Missing records and impossible dates</h2>
  <p>A stay with no arrest record is labelled <code>NO ARREST RECORD IN THIS DATASET</code>. This is normal: the arrests table covers ICE arrests, so someone transferred from Border Patrol can have detention records and no arrest record. Impossible chronology is retained but marked <code>(DISCREPANCY: …)</code>, and a missing book-out date appears as <code>UNKNOWN - CURRENTLY HELD (?)</code> because the data cannot confirm release.</p>

  <h2>Watermark</h2>
  <p>The first line of every result names the dataset generation and how far its records run, for example <code>dataset-NEW data-up-to=2026-08-06</code>. When a manual entry was applied, a second <code>edited-manual=…</code> line names exactly which fields changed. A block with no such line is source data as published.</p>

  <h2>Bulk search</h2>
  <p>Bulk Search reads a JSON file or pasted list of identifiers, searches each one, shows a per-row status, and exports one JSON bundle or a readable text report. Failures are listed individually and never stop the batch. The web app limits a batch to 200 identifiers.</p>

  <h2>Interpretation</h2>
  <p>This tool reconstructs recorded detention history, not a confirmed deportation outcome or a real-time location. Absence of a record is not evidence of absence in reality. The source data comes from ICE through FOIA requests, has known limitations, and may be revised. Treat pathways as investigative leads and verify consequential claims against primary records.</p>
</section>`;
  return layout("Help / About", content, manifest, null, false, style, staging);
}

export function aboutPage(manifest: Manifest, style: Style = "record", staging = false): string {
  const content = `<section class="panel prose">
  <div class="panel-head">
    <div class="panel-title">
      <h1>Reconstruct a recorded route through ICE custody.</h1>
      <p class="tagline">About this project</p>
    </div>
  </div>

  <h2>The problem</h2>
  <p>The Deportation Data Project publishes ICE detention records as linked Parquet tables: arrests, detention stints, facilities, stays. Each row is accurate. Read together, they are hard for a person to follow, especially when someone was detained more than once.</p>
  <p>A naive script chains every stint for an identifier with an arrow and calls it one continuous path. That can show 16 months of unbroken custody where the truth is 73 days, a release, and a second detention 13 months later. This tool exists to prevent exactly that error.</p>

  <h2>What it does</h2>
  <p>Give it a <code>unique_identifier</code>, <code>stay_ID</code>, or <code>stint_ID</code>. It finds every recorded stay, pairs each with the arrest that opened it, orders the detention stints inside each stay by book-in time, and resolves facility codes to canonical names.</p>
  <p>Separate stays are never chained into one pathway. When the tool is unsure, it prints the uncertainty (<code>UNKNOWN</code>, <code>DISCREPANCY</code>, <code>NO ARREST RECORD IN THIS DATASET</code>) instead of guessing. When the source stops publishing a field, it names the omission rather than printing a blank that reads as unknown.</p>

  <h2>See it work</h2>
  <p>Try the fabricated demo identifier <a href="/?q=UFAKE-0001"><code>UFAKE-0001</code></a> on the <a href="/">home page</a>. The popup shows the full pathway, a simple numbered list of detention centers, and a structured <a href="/table?q=UFAKE-0001">table view</a>.</p>

  <h2>How it is built</h2>
  <ul>
    <li><strong>Engine:</strong> Python and DuckDB. The lookup reads the national Parquet files in place and never modifies them.</li>
    <li><strong>Desktop and terminal:</strong> Tk desktop app, command line tool, JSON export, bulk search, and source-row provenance receipts.</li>
    <li><strong>Web app:</strong> an offline build turns two releases into 10,586,760 indexed keys in 8,192 gzipped shards (~1 GB) on Cloudflare R2. A free Cloudflare Worker reads one shard per search and renders the same text as the desktop app with a byte-identical TypeScript formatter port.</li>
    <li><strong>No always-on server:</strong> Workers Free and R2 Free only. No container, no public API, no paid plan.</li>
  </ul>

  <h2>Proof</h2>
  <ul>
    <li>104 automated tests, plus lint and type checks in CI.</li>
    <li>National bulk verification checks C1–C10 invariants across the whole release.</li>
    <li>Every printed value traces to its source spreadsheet, sheet, and row with SHA-256 file hashes.</li>
    <li>The web formatter matched the Python formatter byte-for-byte on 400 real pathway documents.</li>
    <li>The live counter in the top left tracks detention lines returned across all lookups. It stores totals only, never identifiers.</li>
  </ul>

  <h2>Data and ethics</h2>
  <p>The source data comes from ICE through Freedom of Information Act requests, processed by the Deportation Data Project. It contains known limitations and may be revised. This tool reconstructs recorded detention history, not a confirmed deportation outcome or a real-time location. Absence of a record is not evidence of absence in reality.</p>
  <p>Treat pathways as investigative leads, verify consequential claims against primary records, and handle even anonymized data responsibly. This project is independent and is not affiliated with the Deportation Data Project or with ICE.</p>
  <p><a href="https://github.com/remypicciano/ICE-Detention-Path-finder">Source code on GitHub</a> · <a href="/help">How to read a pathway</a> · <a href="/datasets">Dataset status</a></p>
</section>`;
  return layout("About", content, manifest, null, false, style, staging);
}

export function datasetsPage(manifest: Manifest, style: Style = "record"): string {
  const articles = manifest.releases.length
    ? `<div class="data-table-wrap"><table class="data-table">
      <thead><tr><th>Release</th><th>Watermark</th><th>Keys</th><th>Shards</th></tr></thead>
      <tbody>${manifest.releases
        .map(
          (r) => `<tr><td>${escapeHtml(r.label)}</td><td><code>${escapeHtml(r.watermark)}</code></td><td>${r.identifiers.toLocaleString("en-US")}</td><td>${r.shards.toLocaleString("en-US")}</td></tr>`,
        )
        .join("\n")}</tbody>
    </table></div>`
    : '<div class="alert">No datasets are installed. Build the index with website.offline.build_index and upload it to R2.</div>';
  const content = `<section class="panel">
  <div class="panel-head">
    <div class="panel-title">
      <h1>The data behind the lookups.</h1>
      <p class="tagline">Datasets</p>
      <p class="lede">Datasets are precomputed and served from Cloudflare R2. Visitors cannot replace them; every result carries the watermark of the release actually read.</p>
    </div>
  </div>
  ${articles}
  <p class="hint">Required source files: <code>arrests-latest.parquet</code>, <code>detention-stints-latest.parquet</code>, <code>facilities-latest.parquet</code>. Identifiers are re-salted by the publisher at each release, so an identifier from an older dataset will not resolve in a newer one.</p>
</section>`;
  return layout("Datasets", content, manifest, null, false, style);
}

// Datasets + refresh runbook.
export function datasetOpsPage(
  manifest: Manifest,
  updateMessage: string | null = null,
  style: Style = "record",
  staging = false,
): string {
  const notice = updateMessage
    ? `<div class="notice" role="status"><pre>${escapeHtml(updateMessage)}</pre></div>`
    : "";
  const rows = manifest.releases.length
    ? manifest.releases
        .map(
          (r) => `<tr>
        <td>${escapeHtml(r.label)}</td>
        <td><code>${escapeHtml(r.watermark)}</code></td>
        <td>${r.identifiers.toLocaleString("en-US")}</td>
        <td>${r.shards.toLocaleString("en-US")}</td>
      </tr>`,
        )
        .join("\n")
    : '<tr><td colspan="4">No datasets installed.</td></tr>';
  // CLI flags are written with real double hyphens; the detector reads them as
  // em-dashes, so this page opts out of that advisory only.
  const content = `<!-- impeccable-disable em-dash-overuse -->
<section class="dataset-ops">
  <div class="panel-head">
    <div class="panel-title">
      <h1>Dataset status and refresh.</h1>
      <p class="lede">The Worker reads one gzipped JSON shard from R2 per lookup; every result carries the watermark of the release actually read.</p>
    </div>
  </div>

${notice}

  <div class="data-table-wrap">
    <table class="data-table">
      <thead><tr><th>Release</th><th>Watermark</th><th>Keys</th><th>Shards</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>
  <p class="hint">App v${escapeHtml(manifest.app_version)} · built ${escapeHtml(manifest.built_at)} · default <code>${escapeHtml(manifest.default_release)}</code></p>

  <section class="ops-block">
    <h2>Refresh the data</h2>
    <ol>
      <li>The build reads <code>data-sources.json</code> and downloads a Parquet file when it is missing, older than seven days, or its URL changed since the last build. The publisher uses stable <code>*-latest.parquet</code> URLs, so use <code>--refresh-data</code> to force fresh bytes.</li>
      <li>Rebuild the index:
        <pre>.venv/bin/python -m website.offline.build_index --refresh-data --out website/.build/r2</pre>
      </li>
      <li>Upload the full build to staging first. Do not use <code>--skip-existing</code> for a data refresh; it compares keys only and skips rebuilt shards and the manifest:
        <pre>.venv/bin/python -m website.offline.upload_index \\
  --build-dir website/.build/r2 \\
  --bucket bronx-data-staging</pre>
      </li>
      <li>Deploy staging:
        <pre>npx wrangler deploy --config website/wrangler.toml --env staging</pre>
      </li>
      <li>Repeat the upload with <code>--bucket bronx-data</code>, then deploy with <code>--env=""</code> when ready.</li>
    </ol>
    <p class="hint">Use <code>--skip-existing</code> only to resume a first-time seed; never for a data refresh. The Worker caches the manifest for five minutes; redeploy to clear it sooner.</p>
  </section>

  <form method="post" action="/update-check" class="ops-update">
    <input type="hidden" name="identifier" value="">
    <input type="hidden" name="release" value="${attr(manifest.default_release)}">
    <input type="hidden" name="view" value="dataset">
    <button type="submit" class="secondary">Check for Updates…</button>
  </form>
</section>`;
  return layout("Datasets", content, manifest, null, false, style, staging);
}

export function trackerPage(manifest: Manifest, style: Style = "record", staging = false): string {
  const watermark = manifest.releases[0]?.watermark ?? "";
  const content = `<section class="panel tracker-panel">
  <div class="panel-head tracker-head">
    <div class="panel-title">
      <h1>Movement flows between detention centers.</h1>
      <p class="tagline">Tracker</p>
      <p class="lede">Recorded transfers aggregated across this release. Thickness, brightness, and current speed grow with the number of moves. A move is two consecutive stints inside one stay; separate stays are never joined, so a release gap never becomes a flow. <a href="/">Look up one person</a>.</p>
    </div>
    <div class="tracker-stats" id="tracker-stats" aria-live="polite"></div>
  </div>
  <div class="tracker-body">
    <figure class="tracker-map-wrap">
      <canvas id="tracker-canvas" aria-label="Map of aggregated detention center transfer flows in the lower 48 states"></canvas>
      <div class="tracker-tooltip" id="tracker-tooltip" hidden></div>
      <p class="tracker-empty" id="tracker-empty" hidden></p>
    </figure>
    <aside class="tracker-side">
      <div class="tracker-controls">
        <label for="tracker-top">Routes shown <output id="tracker-top-value">220</output></label>
        <input id="tracker-top" type="range" min="40" max="500" step="20" value="220">
        <button type="button" id="tracker-pause" class="secondary">Pause flow</button>
        <button type="button" id="tracker-clear" class="secondary" hidden>Show all routes</button>
      </div>
      <ul class="tracker-legend">
        <li><span class="legend-dot" aria-hidden="true"></span>Center sized by people recorded there</li>
        <li><span class="legend-arc" aria-hidden="true"></span>Thicker, faster current = more recorded moves</li>
        <li>Click a center to show only its routes</li>
      </ul>
      <h2 class="tracker-side-title">Busiest routes</h2>
      <ol class="tracker-routes" id="tracker-routes"></ol>
      <p class="hint tracker-note" id="tracker-note">Loading the flow map…</p>
    </aside>
  </div>
</section>
<script src="/tracker.js" defer></script>`;
  return layout("Movement map", content, manifest, null, false, style, staging);
}

export function makeHistoryEntry(doc: PathwayDoc, label: string | null = null): Result["historyEntry"] {
  return {
    identifier: doc.identifier,
    searched_at: isoNow(),
    n_stays: doc.totals.stays,
    n_rows: doc.totals.detention_rows,
    label,
  };
}

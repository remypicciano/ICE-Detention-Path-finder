/// <reference types="@cloudflare/workers-types" />

// Request routing and JSON responses. Data access lives in store.ts; the
// interface is a Vite + React + shadcn single-page app served from /assets.

import { facilityPath, parseOverrides } from "./format";
import {
  clean,
  lookup,
  manifest,
  newShardCache,
  readObject,
  readStats,
  recordLookup,
  releaseWatermark,
  resultFor,
  withoutRenderFields,
  type Env,
  type IndexedDoc,
} from "./store";
import {
  makeHistoryEntry,
  type BulkResult,
  type Manifest,
  type Result,
} from "./types";

const MAX_BULK = 200;
const REPO = "remypicciano/ICE-Detention-Path-finder";
const hits = new Map<string, number[]>();

const PAGE_ROUTES = new Set([
  "/",
  "/explain",
  "/tracker",
  "/table",
  "/demo",
  "/about",
  "/help",
  "/datasets",
  "/bulk",
  "/history",
]);
const STATIC_ASSETS = new Set([
  "/favicon.ico",
  "/ice-cube.png",
  "/facility-detail.json",
  "/us-states.json",
]);

function text(value: string, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(value, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", ...headers },
  });
}

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value) + "\n", {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function redirect(path: string): Response {
  return new Response(null, { status: 302, headers: { location: path } });
}

function rateLimit(request: Request, kind: "search" | "bulk", limit: number): boolean {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown";
  const key = `${kind}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((when) => now - when < 60_000);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) hits.clear();
  return true;
}

function isDemoIdentifier(value: string): boolean {
  const v = value.trim().toLowerCase();
  return v === "demo" || v === "ufake-0001";
}

async function demoResult(env: Env): Promise<Result | null> {
  const demo = await readObject<{ doc: IndexedDoc; text: string; status: string }>(env, "demo.json");
  if (!demo) return null;
  return {
    doc: demo.doc,
    overrides: {},
    text: demo.text,
    status: demo.status,
    identifier: demo.doc.identifier,
    historyEntry: makeHistoryEntry(demo.doc),
  };
}

// The rendered text is kept separate from the structured doc. Send the doc
// with its render-only helper fields for the table view, but drop `_text`.
function publicDoc(doc: IndexedDoc | Result["doc"]): unknown {
  const { _text: _ignored, ...rest } = doc as IndexedDoc;
  return rest;
}

function payloadFor(
  result: Result,
  releaseKey: string,
  identifier: string,
  stats: Awaited<ReturnType<typeof readStats>>,
): Record<string, unknown> {
  return {
    ok: true,
    identifier,
    release: releaseKey,
    text: result.text,
    status: result.status,
    stays: result.doc.totals.stays,
    rows: result.doc.totals.detention_rows,
    overrides: result.overrides,
    historyEntry: result.historyEntry,
    facilities: facilityPath(result.doc),
    doc: publicDoc(result.doc),
    stats,
  };
}

function parseIdentifiers(raw: string): { identifier: string; label: string | null }[] {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Not valid JSON: ${(error as Error).message}`);
  }
  if (data && typeof data === "object" && !Array.isArray(data)) {
    data = (data as Record<string, unknown>).identifiers;
  }
  if (!Array.isArray(data)) {
    throw new Error(
      "Expected a JSON array of identifiers, or an object with an 'identifiers' array.",
    );
  }
  if (data.length > MAX_BULK) throw new Error(`Bulk search is limited to ${MAX_BULK} identifiers.`);
  const items = data.map((item, index) => {
    if (typeof item === "string") return { identifier: item, label: null };
    if (item && typeof item === "object" && typeof (item as { identifier?: unknown }).identifier === "string") {
      const record = item as { identifier: string; label?: unknown };
      return {
        identifier: record.identifier,
        label: typeof record.label === "string" ? record.label : null,
      };
    }
    throw new Error(
      `Item ${index + 1} is not an identifier string or an object with an 'identifier' field.`,
    );
  });
  if (!items.length) throw new Error("The file contains no identifiers.");
  return items;
}

function bulkJsonBundle(results: BulkResult[]): string {
  const found = results.filter((r) => r.status === "ok").length;
  return JSON.stringify(
    {
      schema_version: 1,
      exported_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
      total: results.length,
      found,
      failed: results.length - found,
      results: results.map(({ text: _text, ...rest }) => withoutRenderFields(rest)),
    },
    null,
    2,
  ) + "\n";
}

function bulkTextBundle(results: BulkResult[]): string {
  const sections = results.map((result) => {
    const heading = `===== ${result.identifier}${result.label ? ` (${result.label})` : ""} =====`;
    const body =
      result.status === "ok"
        ? result.text || "(no pathway)"
        : `ERROR: ${result.error || result.detail || result.status}`;
    return `${heading}\n${body}`;
  });
  const found = results.filter((r) => r.status === "ok").length;
  sections.push(
    `===== SUMMARY =====\nFound: ${found}    Failed: ${results.length - found}    Total: ${results.length}`,
  );
  return sections.join("\n\n") + "\n";
}

async function updateMessage(current: string): Promise<string> {
  try {
    const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": "ice-detention-pathway-web",
        "x-github-api-version": "2022-11-28",
      },
    });
    if (!response.ok) return `Update check failed: GitHub returned HTTP ${response.status}.`;
    const payload = (await response.json()) as Record<string, unknown>;
    const tag = typeof payload.tag_name === "string" ? payload.tag_name.trim().replace(/^v/, "") : "";
    if (!tag) return "Update check failed: GitHub's response named no release tag.";
    const page = typeof payload.html_url === "string" ? payload.html_url : `https://github.com/${REPO}/releases`;
    const published = typeof payload.published_at === "string" ? payload.published_at : "";
    const lines =
      tag === current
        ? [`UP TO DATE: ${current} is the latest release.`]
        : [`UPDATE AVAILABLE: ${tag} (you have ${current})`];
    lines.push(`Release page: ${page}`);
    if (published) lines.push(`Published: ${published}`);
    lines.push("The website is served from the project source; it is not replaced by a desktop asset.");
    return lines.join("\n");
  } catch (error) {
    return `Update check failed: ${(error as Error).message}`;
  }
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === "/health") return text("ok");

  // Vite build output plus static reference files.
  if (
    request.method === "GET" &&
    (path.startsWith("/assets/") || STATIC_ASSETS.has(path))
  ) {
    return env.ASSETS.fetch(request);
  }

  const spaResponse = (): Promise<Response> | Response => {
    if (path === "/guided" || path === "/workbench") return redirect("/");
    if (path === "/dataset") return redirect("/datasets");
    if (request.method === "GET" && PAGE_ROUTES.has(path)) {
      return env.ASSETS.fetch(new Request(new URL("/index.html", request.url).toString(), {
        method: "GET",
        headers: request.headers,
      }));
    }
    return text("Not found", 404);
  };

  let manifestValue: Manifest;
  try {
    manifestValue = await manifest(env);
  } catch (error) {
    return text((error as Error).message, 503);
  }

  if (request.method === "GET" && path === "/api/manifest") {
    return json(manifestValue);
  }

  if (request.method === "GET" && path === "/api/stats") {
    return json(await readStats(env));
  }

  if (request.method === "GET" && path === "/api/tracker") {
    const flows = await readObject<unknown>(env, "flows.json");
    if (!flows) {
      return json({ error: "The flow map has not been built for this release yet." }, 404);
    }
    return json(flows);
  }

  if (request.method === "POST" && path === "/api/lookup") {
    if (!rateLimit(request, "search", 60)) {
      return json({ error: "Too many requests. Please wait a moment." }, 429);
    }
    let form: FormData;
    if ((request.headers.get("content-type") || "").includes("application/json")) {
      const data = (await request.json()) as Record<string, unknown>;
      form = new FormData();
      form.set("identifier", String(data.identifier ?? ""));
      form.set("release", String(data.release ?? ""));
      form.set(
        "overrides",
        typeof data.overrides === "string" ? data.overrides : JSON.stringify(data.overrides ?? {}),
      );
    } else {
      form = await request.formData();
    }
    const entered = clean(form.get("identifier"));
    const releaseKey = clean(form.get("release")) || manifestValue.default_release;
    const overrides = parseOverrides(String(form.get("overrides") || "{}"));

    if (isDemoIdentifier(entered)) {
      const demo = await demoResult(env);
      if (!demo) return json({ error: "Demo data is not installed." }, 404);
      return json(payloadFor(demo, manifestValue.default_release, demo.doc.identifier, await readStats(env)));
    }

    const found = await lookup(env, releaseKey, entered, overrides, newShardCache());
    if ("error" in found) return json({ error: found.error });
    const result = resultFor(found.doc, overrides, releaseWatermark(manifestValue, releaseKey));
    const stats = await recordLookup(env, found.doc.totals.detention_rows);
    return json(payloadFor(result, releaseKey, entered, stats));
  }

  if (request.method === "POST" && path === "/api/update-check") {
    return json({ message: await updateMessage(manifestValue.app_version) });
  }

  if (request.method === "POST" && path === "/api/bulk") {
    if (!rateLimit(request, "bulk", 8)) {
      return json({ error: "Too many requests. Please wait a moment." }, 429);
    }
    let body: { payload?: unknown; release?: unknown };
    try {
      body = (await request.json()) as { payload?: unknown; release?: unknown };
    } catch {
      return json({ error: "Expected a JSON request body." }, 400);
    }
    const raw = String(body.payload ?? "");
    const releaseKey = clean(body.release) || manifestValue.default_release;
    let items: { identifier: string; label: string | null }[];
    try {
      if (!raw.trim()) throw new Error("Upload a JSON file or paste the identifier list first.");
      items = parseIdentifiers(raw);
    } catch (error) {
      return json({ error: (error as Error).message }, 400);
    }

    const cache = newShardCache();
    const results: BulkResult[] = [];
    for (const item of items) {
      const found = await lookup(env, releaseKey, item.identifier, {}, cache);
      if ("error" in found) {
        results.push({
          identifier: item.identifier,
          label: item.label,
          status: "error",
          pathway: null,
          text: null,
          detail: `error: ${found.error}`,
          error: found.error,
          history_entry: null,
        });
      } else {
        const result = resultFor(found.doc, {}, releaseWatermark(manifestValue, releaseKey));
        results.push({
          identifier: found.doc.identifier,
          label: item.label,
          status: "ok",
          pathway: found.doc,
          text: result.text,
          detail: `${found.doc.totals.stays} stays, ${found.doc.totals.detention_rows} rows`,
          history_entry: result.historyEntry,
        });
      }
    }

    const token = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
    await env.DATA.put(`bulk/${token}.json`, JSON.stringify(results), {
      httpMetadata: { contentType: "application/json" },
    });
    const foundCount = results.filter((r) => r.status === "ok").length;
    if (foundCount) {
      const bulkRows = results.reduce((sum, r) => sum + (r.pathway?.totals.detention_rows ?? 0), 0);
      await recordLookup(env, bulkRows, foundCount);
    }
    return json({
      results,
      summary: { found: foundCount, failed: results.length - foundCount, total: results.length },
      token,
    });
  }

  if (request.method === "POST" && path === "/export-json") {
    const form = await request.formData();
    const identifier = clean(form.get("identifier"));
    const releaseKey = clean(form.get("release")) || manifestValue.default_release;
    const found = await lookup(env, releaseKey, identifier, {}, newShardCache());
    if ("error" in found) return text(found.error, 400);
    const copy = withoutRenderFields(found.doc);
    const filename =
      identifier.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "pathway";
    return new Response(JSON.stringify(copy, null, 2) + "\n", {
      headers: {
        "content-type": "application/json",
        "content-disposition": `attachment; filename="${filename}.json"`,
      },
    });
  }

  if (request.method === "GET" && /^\/bulk\/[a-f0-9]+\/export\.(json|txt)$/.test(path)) {
    const match = path.match(/^\/bulk\/([a-f0-9]+)\/export\.(json|txt)$/);
    if (!match) return text("Not found", 404);
    const results = await readObject<BulkResult[]>(env, `bulk/${match[1]}.json`);
    if (!results) return text("This bulk run has expired. Run it again.", 404);
    if (match[2] === "json") {
      return new Response(bulkJsonBundle(results), {
        headers: {
          "content-type": "application/json",
          "content-disposition": 'attachment; filename="bulk-results.json"',
        },
      });
    }
    return text(bulkTextBundle(results), 200, {
      "content-disposition": 'attachment; filename="bulk-results.txt"',
    });
  }

  const response = spaResponse();
  return response instanceof Promise ? await response : response;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env).catch((error: unknown) => {
      console.error("bronx worker error", error);
      return text(`Server error: ${(error as Error).message}`, 500);
    });
  },
} satisfies ExportedHandler<Env>;

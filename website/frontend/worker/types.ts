// Shared data shapes for the Worker API. No HTML here.

import type { Overrides, PathwayDoc } from "./format";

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

export type HistoryEntry = {
  identifier: string;
  searched_at: string;
  n_stays: number;
  n_rows: number;
  label: string | null;
};

export type Result = {
  doc: PathwayDoc;
  overrides: Overrides;
  text: string;
  status: string;
  identifier: string;
  historyEntry: HistoryEntry;
};

export type BulkResult = {
  identifier: string;
  label: string | null;
  status: "ok" | "error";
  pathway: PathwayDoc | null;
  text: string | null;
  detail: string;
  error?: string;
  history_entry: HistoryEntry | null;
};

export function makeHistoryEntry(doc: PathwayDoc, label: string | null = null): HistoryEntry {
  return {
    identifier: doc.identifier,
    searched_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    n_stays: doc.totals.stays,
    n_rows: doc.totals.detention_rows,
    label,
  };
}

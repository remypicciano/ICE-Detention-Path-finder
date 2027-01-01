import type { ArrestDoc, SimpleCenter } from "./types"

export const WEB_EDITABLE_FIELDS = [
  "final_program",
  "book_in_aor",
  "classification",
  "case_status",
  "threat_level",
  "final_order",
  "final_order_date",
  "departed",
  "charge",
] as const

export const TABLE_SUMMARY_FIELDS = [
  ["classification", "classification"],
  ["case_status", "case_status"],
  ["threat_level", "threat_level"],
  ["final_order", "final_order"],
  ["final_order_date", "final_order_date"],
  ["departed", "departed"],
  ["charge", "final_charge"],
] as const

export function formatWhen(value: string | null | undefined): string {
  if (!value) return ""
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function escapeHtml(value: unknown): string {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
}

export function centerCode(name: string | undefined): string {
  const text = String(name || "")
  const index = text.lastIndexOf(":")
  return (index >= 0 ? text.slice(index + 1) : text).trim().toUpperCase()
}

function words(value: string | null | undefined): string {
  return value == null ? "" : value.trim().split(/\s+/).filter(Boolean).join(" ")
}

const EDITABLE_FIELDS = ["location", "landmark", ...WEB_EDITABLE_FIELDS]

function overrideKey(scope: number | null, field: string): string {
  return scope === null ? field : `stay-${scope}/${field}`
}

function sanitizeValue(value: unknown): string {
  const text = words(typeof value === "string" ? value : "")
  return Array.from(text).slice(0, 200).join("")
}

export function editedDisplayValue(
  overrides: Record<string, string> | null | undefined,
  field: string,
  datasetValue: string | null | undefined,
  scope: number | null = null,
): string {
  const original = datasetValue || ""
  if (!overrides) return original
  let manual = sanitizeValue(overrides[overrideKey(scope, field)])
  if (!manual && scope !== null) manual = sanitizeValue(overrides[field])
  if (!manual || !EDITABLE_FIELDS.includes(field)) return original
  return `${manual} [MANUAL_EDIT original=${original || "(empty)"}]`
}

// Split a rendered cell into the printed value and its manual-edit tag.
export function parseEditedCell(value: string | null | undefined): {
  shown: string
  original: string | null
} {
  const raw = value || ""
  const match = raw.match(/^(.*?) \[MANUAL_EDIT original=(.*)\]$/)
  if (!match) return { shown: raw, original: null }
  return { shown: match[1] || "", original: match[2] }
}

export function arrestDate(arrest: ArrestDoc | null): { text: string; iso: string | null } {
  if (!arrest) return { text: "NO ARREST RECORD IN THIS DATASET", iso: null }
  if (arrest.date_time) return { text: arrest.date_time, iso: arrest.date_time }
  if (arrest.date_only) return { text: arrest.date_only, iso: null }
  return { text: "UNKNOWN ARREST DATE", iso: null }
}

export function facilitiesFromRaw(raw: unknown): SimpleCenter[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
    .filter((c) => typeof c.name === "string")
    .map((c) => ({
      name: c.name as string,
      currentlyThere: Boolean(c.currentlyThere),
      ...(typeof c.code === "string" && c.code ? { code: c.code } : {}),
    }))
}

export function csvCell(value: unknown): string {
  const text = String(value ?? "")
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

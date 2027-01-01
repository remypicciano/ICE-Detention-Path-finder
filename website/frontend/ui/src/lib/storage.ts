import type { HistoryEntry, LookupPayload, SimpleCenter } from "./types"
import { csvCell, downloadBlob } from "./format"

export const HISTORY_KEY = "bronx.history.v1"
export const HISTORY_LIMIT = 5000
export const LOOKUP_CACHE_KEY = "bronx.lookup-cache.v1"
export const LOOKUP_CACHE_LIMIT = 100
export const PEOPLE_KEY = "bronx.persons.v1"

function readJSON<T>(key: string, fallback: T): T {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "")
    return parsed == null ? fallback : (parsed as T)
  } catch {
    return fallback
  }
}

function writeJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private or full storage: history is optional.
  }
}

export function readHistory(): HistoryEntry[] {
  const value = readJSON<HistoryEntry[]>(HISTORY_KEY, [])
  return Array.isArray(value) ? value : []
}

export function writeHistory(entries: HistoryEntry[]): void {
  writeJSON(HISTORY_KEY, entries.slice(-HISTORY_LIMIT))
}

export function addHistory(entry: HistoryEntry | null | undefined): void {
  if (!entry || !entry.identifier) return
  const entries = readHistory().filter((item) => item.identifier !== entry.identifier)
  entries.push(entry)
  writeHistory(entries)
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY)
  } catch {
    // ignore
  }
}

export type SavedPerson = {
  identifier: string
  release: string
  searched_at: string
  n_stays: number
  n_rows: number
  sections: {
    full: string
    simple: SimpleCenter[]
    table: unknown
  }
  overrides: Record<string, string>
}

export function readPeople(): Record<string, SavedPerson> {
  const value = readJSON<Record<string, SavedPerson>>(PEOPLE_KEY, {})
  return value && typeof value === "object" && !Array.isArray(value) ? value : {}
}

export function readPerson(identifier: string): SavedPerson | null {
  return readPeople()[identifier] || null
}

export function savePerson(
  payload: Partial<LookupPayload> & { historyEntry?: HistoryEntry | null },
  entered: string,
  release: string,
): void {
  if (!entered || entered === "UFAKE-0001") return
  const id = payload.historyEntry?.identifier || entered
  const people = readPeople()
  const previous = people[id] || ({} as Partial<SavedPerson>)
  people[id] = {
    identifier: id,
    release: release || previous.release || "",
    searched_at: payload.historyEntry?.searched_at || new Date().toISOString(),
    n_stays: payload.stays ?? payload.historyEntry?.n_stays ?? previous.n_stays ?? 0,
    n_rows: payload.rows ?? payload.historyEntry?.n_rows ?? previous.n_rows ?? 0,
    sections: {
      full: payload.text || previous.sections?.full || "",
      simple: Array.isArray(payload.facilities)
        ? payload.facilities
        : previous.sections?.simple || [],
      table: previous.sections?.table || null,
    },
    overrides: payload.overrides || {},
  }
  writeJSON(PEOPLE_KEY, people)
}

export function cacheKey(build: string, release: string, identifier: string, overrides: Record<string, string>): string {
  return [build, release, identifier, JSON.stringify(overrides)].join("|")
}

export function readCache(key: string): LookupPayload | null {
  const stored = readJSON<Record<string, LookupPayload>>(LOOKUP_CACHE_KEY, {})
  return stored[key] || null
}

export function writeCache(key: string, payload: LookupPayload): void {
  const stored = readJSON<Record<string, LookupPayload>>(LOOKUP_CACHE_KEY, {})
  stored[key] = payload
  const keys = Object.keys(stored)
  if (keys.length > LOOKUP_CACHE_LIMIT) {
    keys.slice(0, keys.length - LOOKUP_CACHE_LIMIT).forEach((item) => delete stored[item])
  }
  writeJSON(LOOKUP_CACHE_KEY, stored)
}

export function exportHistoryCsv(entries: HistoryEntry[]): void {
  const rows = entries
    .slice()
    .reverse()
    .map((entry) =>
      [entry.searched_at, entry.identifier, entry.n_stays, entry.n_rows, entry.label]
        .map(csvCell)
        .join(","),
    )
  const csv =
    [["searched_at", "identifier", "n_stays", "n_rows", "label"].join(","), ...rows].join("\n") + "\n"
  downloadBlob(new Blob([csv], { type: "text/csv" }), "past-lookups.csv")
}

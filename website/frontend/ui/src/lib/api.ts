import type {
  BulkResponse,
  FlowsData,
  LookupPayload,
  Manifest,
  StateFeature,
  Stats,
} from "./types"

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      credentials: "same-origin",
      ...init,
      headers: { accept: "application/json", ...(init?.headers || {}) },
    })
  } catch {
    throw new ApiError("Network error. Check your connection and try again.", 0)
  }
  const payload = (await response.json().catch(() => ({}))) as { error?: string }
  if (!response.ok) {
    throw new ApiError(payload.error || `Request failed: HTTP ${response.status}`, response.status)
  }
  if (payload.error) throw new ApiError(payload.error, response.status)
  return payload as T
}

export function fetchManifest(): Promise<Manifest> {
  return requestJson<Manifest>("/api/manifest")
}

export function fetchStats(): Promise<Stats> {
  return requestJson<Stats>("/api/stats")
}

export function lookupApi(input: {
  identifier: string
  release: string
  overrides?: Record<string, string>
}): Promise<LookupPayload> {
  return requestJson<LookupPayload>("/api/lookup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifier: input.identifier,
      release: input.release,
      overrides: input.overrides || {},
    }),
  })
}

export function updateCheckApi(): Promise<{ message: string }> {
  return requestJson<{ message: string }>("/api/update-check", { method: "POST" })
}

export function bulkApi(input: { payload: string; release: string }): Promise<BulkResponse> {
  return requestJson<BulkResponse>("/api/bulk", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  })
}

export async function fetchTracker(): Promise<{ flows: FlowsData; states: StateFeature[] }> {
  const [flowsRes, statesRes] = await Promise.all([
    fetch("/api/tracker", { headers: { accept: "application/json" }, credentials: "same-origin" }),
    fetch("/us-states.json", { credentials: "same-origin" }).catch(() => null),
  ])
  const flowsPayload = (await flowsRes.json().catch(() => ({}))) as FlowsData & { error?: string }
  if (!flowsRes.ok) {
    throw new ApiError(flowsPayload.error || `Request failed: HTTP ${flowsRes.status}`, flowsRes.status)
  }
  let states: StateFeature[] = []
  if (statesRes && statesRes.ok) {
    try {
      states = ((await statesRes.json()) as { features?: StateFeature[] }).features || []
    } catch {
      states = []
    }
  }
  return { flows: flowsPayload, states }
}

export type ReleaseInfo = {
  key: string
  label: string
  tag: string
  watermark: string
  identifiers: number
  shards: number
}

export type Manifest = {
  schema_version: number
  built_at: string
  app_version: string
  default_release: string
  releases: ReleaseInfo[]
}

export type HistoryEntry = {
  identifier: string
  searched_at: string
  n_stays: number
  n_rows: number
  label: string | null
}

export type SimpleCenter = {
  name: string
  currentlyThere: boolean
  code?: string
}

export type ArrestDoc = {
  date_time: string | null
  date_only: string | null
  location: string | null
  landmark: string | null
  apprehension_state_fill_source: string | null
}

export type StayRow = {
  book_in: string | null
  facility: string | null
  book_out: string | null
}

export type StaySummary = Record<string, string | null> | null

export type StayDoc = {
  stay_id: string | null
  arrest: ArrestDoc | null
  entry_program: string | null
  entry_aor: string | null
  release_reason: string | null
  stint_ids: (string | null)[]
  program_variance: string | null
  aor_variance: string | null
  start: string | null
  end: string | null
  summary: StaySummary
  rows: StayRow[]
  _all_programs?: string[]
  _all_aors?: string[]
  _summary_fields?: Record<string, string | null> | null
}

export type PathwayDoc = {
  schema_version: number
  exported_at: string
  identifier: string
  focus_stay_id: string | null
  source_fields_absent: string[]
  totals: { stays: number; detention_rows: number; arrests_without_stay: number }
  stays: StayDoc[]
  arrests_without_stay: ArrestDoc[]
}

export type Stats = { lookups: number; lines: number }

export type LookupPayload = {
  ok: true
  identifier: string
  release: string
  text: string
  status: string
  stays: number
  rows: number
  overrides: Record<string, string>
  historyEntry: HistoryEntry
  facilities: SimpleCenter[]
  doc: PathwayDoc
  stats: Stats
}

export type BulkResult = {
  identifier: string
  label: string | null
  status: "ok" | "error"
  pathway: PathwayDoc | null
  text: string | null
  detail: string
  error?: string
  history_entry: HistoryEntry | null
}

export type BulkResponse = {
  results: BulkResult[]
  summary: { found: number; failed: number; total: number }
  token: string
}

export type FlowsNode = {
  code: string
  name: string
  city?: string
  state?: string
  lat: number
  lng: number
  people: number
  stints: number
  px: number
  py: number
  onMap: boolean
}

export type FlowsEdge = {
  from: string
  to: string
  moves: number
  people: number
}

export type FlowsData = {
  schema_version: number
  release: string
  watermark: string
  generated_at: string
  totals: {
    people: number
    stays: number
    stints: number
    moves: number
    edges: number
    facilities: number
    facilities_without_coordinates: number
  }
  nodes: FlowsNode[]
  edges: FlowsEdge[]
}

export type StateFeature = {
  properties?: { name?: string }
  geometry?: {
    type: string
    coordinates: unknown
  }
}

export type FacilityDetail = {
  code?: string
  name?: string
  address?: string
  addressFull?: string
  city?: string
  state?: string
  zip?: string
  county?: string
  fieldOffice?: string
  courtDistrict?: string
  courtCircuit?: string
  cbsa?: string
  lat?: number
  lng?: number
}

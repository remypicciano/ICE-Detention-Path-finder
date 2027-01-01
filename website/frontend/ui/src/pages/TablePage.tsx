import { useCallback, useEffect, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useManifest } from "@/context/AppData"
import { lookupApi } from "@/lib/api"
import {
  arrestDate,
  editedDisplayValue,
  parseEditedCell,
  TABLE_SUMMARY_FIELDS,
} from "@/lib/format"
import type { ArrestDoc, LookupPayload, StayDoc } from "@/lib/types"

function EditedCell({ value }: { value: string | null | undefined }) {
  const { shown, original } = parseEditedCell(value)
  if (original == null) {
    return shown ? <>{shown}</> : <span className="muted">—</span>
  }
  return (
    <>
      {shown ? <>{shown}</> : <span className="muted">—</span>}{" "}
      <span className="manual-tag">[MANUAL_EDIT original={original}]</span>
    </>
  )
}

function SourceDateCell({ value }: { value: string | null }) {
  if (!value) return <span className="unknown">UNKNOWN</span>
  return <time dateTime={value}>{value}</time>
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function StayFacts({
  stay,
  number,
  overrides,
}: {
  stay: StayDoc
  number: number
  overrides: Record<string, string>
}) {
  const arrest = stay.arrest
  const date = arrestDate(arrest)
  const arrestValue = arrest ? (
    date.iso ? (
      <SourceDateCell value={date.iso} />
    ) : (
      date.text
    )
  ) : (
    "NO ARREST RECORD IN THIS DATASET"
  )
  const location = arrest ? (
    <EditedCell
      value={editedDisplayValue(overrides, "location", arrest.location || "UNKNOWN ARREST LOCATION", number)}
    />
  ) : (
    <span className="muted">—</span>
  )
  const landmark = arrest ? (
    <EditedCell value={editedDisplayValue(overrides, "landmark", arrest.landmark, number)} />
  ) : (
    <span className="muted">—</span>
  )
  const provenance = arrest ? (
    <EditedCell value={arrest.apprehension_state_fill_source || ""} />
  ) : (
    <span className="muted">—</span>
  )
  const values = stay._summary_fields ?? stay.summary ?? {}
  const summary = TABLE_SUMMARY_FIELDS.filter(([, key]) => Boolean(values[key]))
  const programs = (stay._all_programs || []).filter((value) => value && value !== stay.entry_program)
  const aors = (stay._all_aors || []).filter((value) => value && value !== stay.entry_aor)

  return (
    <dl className="stay-facts">
      <Fact label="arrest">{arrestValue}</Fact>
      <Fact label="location">{location}</Fact>
      <Fact label="landmark">{landmark}</Fact>
      <Fact label="provenance">{provenance}</Fact>
      <Fact label="final_program">
        <EditedCell value={editedDisplayValue(overrides, "final_program", stay.entry_program, number)} />
      </Fact>
      <Fact label="book_in_aor">
        <EditedCell value={editedDisplayValue(overrides, "book_in_aor", stay.entry_aor, number)} />
      </Fact>
      <Fact label="release_reason">
        <EditedCell value={stay.release_reason || ""} />
      </Fact>
      {programs.length ? (
        <Fact label="stint programs">
          <EditedCell value={programs.join("; ")} />
        </Fact>
      ) : null}
      {aors.length ? (
        <Fact label="stint AORs">
          <EditedCell value={aors.join("; ")} />
        </Fact>
      ) : null}
      {summary.map(([label, key]) => (
        <Fact key={label} label={label}>
          <EditedCell value={editedDisplayValue(overrides, label, values[key], number)} />
        </Fact>
      ))}
    </dl>
  )
}

function StintRows({ stay }: { stay: StayDoc }) {
  if (!stay.rows.length) {
    return (
      <TableRow>
        <TableCell colSpan={5}>NO DETENTION RECORD IN THIS DATASET</TableCell>
      </TableRow>
    )
  }
  return (
    <>
      {stay.rows.map((row, index) => {
        const stintId = stay.stint_ids[index]
        return (
          <TableRow key={index}>
            <TableCell>{index + 1}</TableCell>
            <TableCell>{stintId ? <code>{stintId}</code> : <span className="muted">—</span>}</TableCell>
            <TableCell>
              <SourceDateCell value={row.book_in} />
            </TableCell>
            <TableCell>{row.facility || "UNKNOWN DETENTION CENTER"}</TableCell>
            <TableCell>
              <SourceDateCell value={row.book_out} />
            </TableCell>
          </TableRow>
        )
      })}
    </>
  )
}

function StaysTables({
  payload,
}: {
  payload: LookupPayload
}) {
  const { doc, overrides } = payload
  const focused = doc.focus_stay_id
  if (!doc.stays.length) {
    return <p className="table-empty">NO DETENTION RECORD IN THIS DATASET</p>
  }
  return (
    <>
      {doc.stays.map((stay, index) => {
        const number = index + 1
        const isFocused = focused !== null && stay.stay_id === focused
        return (
          <section className={`stay-block${isFocused ? " focused" : ""}`} key={`${stay.stay_id}-${index}`}>
            <div className="stay-head">
              <h2>
                STAY {number} of {doc.stays.length}
              </h2>
              <code>{stay.stay_id || "UNKNOWN STAY ID"}</code>
              {isFocused ? <span className="focus-mark">FOCUS</span> : null}
            </div>
            <StayFacts stay={stay} number={number} overrides={overrides} />
            <div className="data-table-wrap">
              <Table className="editorial-table stays-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Stint ID</TableHead>
                    <TableHead>Book in</TableHead>
                    <TableHead>Facility</TableHead>
                    <TableHead>Book out</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <StintRows stay={stay} />
                </TableBody>
              </Table>
            </div>
          </section>
        )
      })}
    </>
  )
}

function LooseArrests({
  arrests,
  overrides,
}: {
  arrests: ArrestDoc[]
  overrides: Record<string, string>
}) {
  if (!arrests.length) return null
  return (
    <section className="stay-block">
      <div className="stay-head">
        <h2>Arrests without a stay</h2>
      </div>
      <div className="data-table-wrap">
        <Table className="editorial-table stays-table">
          <TableHeader>
            <TableRow>
              <TableHead>#</TableHead>
              <TableHead>Arrest date</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Landmark</TableHead>
              <TableHead>Provenance</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {arrests.map((arrest, index) => {
              const date = arrestDate(arrest)
              return (
                <TableRow key={index}>
                  <TableCell>{index + 1}</TableCell>
                  <TableCell>
                    {date.iso ? <SourceDateCell value={date.iso} /> : date.text}
                  </TableCell>
                  <TableCell>
                    <EditedCell
                      value={editedDisplayValue(
                        overrides,
                        "location",
                        arrest.location || "UNKNOWN ARREST LOCATION",
                      )}
                    />
                  </TableCell>
                  <TableCell>
                    <EditedCell value={editedDisplayValue(overrides, "landmark", arrest.landmark)} />
                  </TableCell>
                  <TableCell>
                    <EditedCell value={arrest.apprehension_state_fill_source || ""} />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  )
}

export function TablePage() {
  const manifest = useManifest()
  const [searchParams, setSearchParams] = useSearchParams()
  const [identifier, setIdentifier] = useState(searchParams.get("q") || "")
  const [release, setRelease] = useState(
    searchParams.get("release") || manifest.default_release,
  )
  const [payload, setPayload] = useState<LookupPayload | null>(null)
  const [status, setStatus] = useState("Paste an identifier and select Search.")
  const [busy, setBusy] = useState(false)
  const lastQueryRef = useRef("")

  const runQuery = useCallback(async (q: string, rel: string, overrideText: string) => {
    const entered = q.trim()
    if (!entered) {
      setPayload(null)
      setStatus("Paste an identifier and select Search.")
      return
    }
    setBusy(true)
    setStatus("Searching…")
    let overrides: Record<string, string> = {}
    try {
      const value = JSON.parse(overrideText || "{}") as unknown
      if (value && typeof value === "object" && !Array.isArray(value)) {
        overrides = Object.fromEntries(
          Object.entries(value as Record<string, unknown>).filter(([, v]) => typeof v === "string"),
        ) as Record<string, string>
      }
    } catch {
      overrides = {}
    }
    try {
      const result = await lookupApi({ identifier: entered, release: rel, overrides })
      setPayload(result)
      setStatus(result.status)
    } catch (error) {
      setPayload(null)
      setStatus((error as Error).message || "Search failed.")
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    const q = searchParams.get("q") || ""
    const rel = searchParams.get("release") || manifest.default_release
    const overrideText = searchParams.get("overrides") || "{}"
    const marker = `${q}|${rel}|${overrideText}`
    if (marker === lastQueryRef.current) return
    lastQueryRef.current = marker
    setIdentifier(q)
    setRelease(rel)
    void runQuery(q, rel, overrideText)
  }, [manifest.default_release, runQuery, searchParams])

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const entered = identifier.trim()
    const overrideText = searchParams.get("overrides") || "{}"
    const next = new URLSearchParams()
    if (entered) next.set("q", entered)
    next.set("release", release)
    if (overrideText !== "{}") next.set("overrides", overrideText)
    lastQueryRef.current = `${entered}|${release}|${overrideText}`
    setSearchParams(next)
  }

  return (
    <section className="mx-auto max-w-[1120px]">
      <div className="page-head">
        <p className="kicker">The public record · table view</p>
        <h1 className="page-title">Reconstruct a recorded route through ICE custody.</h1>
        <p className="page-lede">
          Paste a <code>unique_identifier</code>, <code>stay_ID</code>, or <code>stint_ID</code>. Every
          recorded stay is shown separately, in book-in order.
        </p>
      </div>

      <form className="lookup-row compact" role="search" onSubmit={handleSubmit}>
        <Label className="sr-only" htmlFor="table-release">
          Release
        </Label>
        <Select value={release} onValueChange={setRelease}>
          <SelectTrigger id="table-release" aria-label="Release">
            <SelectValue placeholder="Release" />
          </SelectTrigger>
          <SelectContent>
            {manifest.releases.map((item) => (
              <SelectItem key={item.key} value={item.key}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Label className="sr-only" htmlFor="table-identifier">
          Unique identifier, stay ID, or stint ID
        </Label>
        <Input
          id="table-identifier"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          maxLength={200}
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste an identifier…"
          className="font-mono text-[14.5px]"
        />
        <Button type="submit" disabled={busy}>
          {busy ? "Searching…" : "Search"}
        </Button>
      </form>

      <div className="my-4 flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm">
          <Link to="/demo">Load the demo pathway</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/bulk">Bulk search…</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/">Simple popup view</Link>
        </Button>
      </div>

      {payload?.status ? (
        <p className="status-line" role="status">
          {status}
        </p>
      ) : status && status !== "Paste an identifier and select Search." ? (
        <Alert variant="destructive" role="alert" className="my-4">
          <AlertDescription className="font-serif text-sm">{status}</AlertDescription>
        </Alert>
      ) : null}

      {payload ? (
        <>
          <StaysTables payload={payload} />
          <LooseArrests arrests={payload.doc.arrests_without_stay} overrides={payload.overrides} />
        </>
      ) : !busy && status === "Paste an identifier and select Search." ? (
        <p className="table-empty">Paste an identifier and select Search.</p>
      ) : null}
    </section>
  )
}

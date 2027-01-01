import { useCallback, useEffect, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { CenterDialog } from "@/components/CenterDialog"
import { LineCounter } from "@/components/LineCounter"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAppData, useManifest } from "@/context/AppData"
import { lookupApi, updateCheckApi } from "@/lib/api"
import { formatWhen, WEB_EDITABLE_FIELDS } from "@/lib/format"
import {
  addHistory,
  cacheKey,
  readCache,
  readHistory,
  savePerson,
  writeCache,
} from "@/lib/storage"
import type { HistoryEntry, LookupPayload, SimpleCenter } from "@/lib/types"

function isDemoIdentifier(value: string): boolean {
  const v = value.trim().toLowerCase()
  return v === "demo" || v === "ufake-0001"
}

function isEditableOverride(field: string): boolean {
  return (WEB_EDITABLE_FIELDS as readonly string[]).includes(field)
}

async function copyText(text: string): Promise<boolean> {
  let ok = false
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      ok = true
    } catch {
      ok = false
    }
  }
  if (!ok) {
    try {
      const area = document.createElement("textarea")
      area.value = text
      area.style.position = "fixed"
      area.style.opacity = "0"
      document.body.appendChild(area)
      area.select()
      ok = document.execCommand("copy")
      area.remove()
    } catch {
      ok = false
    }
  }
  return ok
}

function submitExport(identifier: string, release: string): void {
  const form = document.createElement("form")
  form.method = "post"
  form.action = "/export-json"
  form.className = "hidden"
  for (const [name, value] of [
    ["identifier", identifier],
    ["release", release],
  ]) {
    const input = document.createElement("input")
    input.type = "hidden"
    input.name = name
    input.value = value
    form.appendChild(input)
  }
  document.body.appendChild(form)
  form.submit()
  form.remove()
}

export function HomePage({ demoMode = false }: { demoMode?: boolean }) {
  const manifest = useManifest()
  const { setStats } = useAppData()
  const [searchParams, setSearchParams] = useSearchParams()

  const [identifier, setIdentifier] = useState("")
  const [release, setRelease] = useState(manifest.default_release)
  const [payload, setPayload] = useState<LookupPayload | null>(null)
  const [status, setStatus] = useState(demoMode ? "" : "Paste an identifier and select Search.")
  const [busy, setBusy] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const [manualValues, setManualValues] = useState<Record<string, string>>({})
  const [historyOpen, setHistoryOpen] = useState(false)
  const [updateMessage, setUpdateMessage] = useState<string | null>(null)
  const [center, setCenter] = useState<{ center: SimpleCenter; number: number } | null>(null)
  const [, setHistoryVersion] = useState(0)

  const busyRef = useRef(false)
  const lastHandledRef = useRef("")
  const demoStartedRef = useRef(false)

  const history: HistoryEntry[] = readHistory().slice().reverse()
  const facilities = payload?.facilities ?? []
  const overrides = payload?.overrides ?? {}
  const isDemoPayload = payload ? isDemoIdentifier(payload.identifier) : false
  const tableHref = payload
    ? (() => {
        const params = new URLSearchParams()
        params.set("q", payload.identifier)
        params.set("release", payload.release)
        const overrideText = JSON.stringify(payload.overrides || {})
        if (overrideText !== "{}") params.set("overrides", overrideText)
        return `/table?${params.toString()}`
      })()
    : "/table"

  const applyLookup = useCallback(
    (result: LookupPayload, entered: string, releaseKey: string) => {
      setPayload(result)
      setIdentifier(result.identifier || entered)
      setRelease(releaseKey)
      setStatus(result.status || "")
      if (result.stats) setStats(result.stats)
      const demo = isDemoIdentifier(entered)
      if (!demo) {
        addHistory(result.historyEntry)
        savePerson(result, entered, releaseKey)
        setHistoryVersion((value) => value + 1)
      }
      if (!demoMode) {
        lastHandledRef.current = `${entered}|${releaseKey}|{}`
        setSearchParams({ q: entered, release: releaseKey }, { replace: true })
      }
      setUpdateMessage(null)
      setDialogOpen(true)
    },
    [demoMode, setSearchParams, setStats],
  )

  const runLookup = useCallback(
    async (
      enteredRaw: string,
      releaseKey: string,
      overrideValues: Record<string, string> = {},
    ) => {
      const entered = enteredRaw.trim()
      if (!entered) {
        setStatus("Enter an identifier first.")
        return
      }
      if (busyRef.current) return
      const key = cacheKey(manifest.built_at, releaseKey, entered, overrideValues)
      const cached = readCache(key)
      if (cached) {
        applyLookup(cached, entered, releaseKey)
        return
      }
      busyRef.current = true
      setBusy(true)
      setStatus("Searching…")
      try {
        const result = await lookupApi({ identifier: entered, release: releaseKey, overrides: overrideValues })
        writeCache(key, result)
        applyLookup(result, entered, releaseKey)
      } catch (error) {
        setPayload(null)
        setDialogOpen(false)
        setStatus((error as Error).message || "Search failed.")
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [applyLookup, manifest.built_at],
  )

  // Auto-run the demo lookup or a shared ?q= link.
  useEffect(() => {
    if (demoMode) {
      if (demoStartedRef.current) return
      demoStartedRef.current = true
      setIdentifier("UFAKE-0001")
      void runLookup("UFAKE-0001", manifest.default_release, {})
      return
    }
    const q = searchParams.get("q") || ""
    if (!q) return
    const rel = searchParams.get("release") || manifest.default_release
    const overrideText = searchParams.get("overrides") || "{}"
    const marker = `${q}|${rel}|${overrideText}`
    if (lastHandledRef.current === marker) return
    lastHandledRef.current = marker
    let parsed: Record<string, string> = {}
    try {
      const value = JSON.parse(overrideText) as unknown
      if (value && typeof value === "object" && !Array.isArray(value)) {
        parsed = Object.fromEntries(
          Object.entries(value as Record<string, unknown>).filter(([, v]) => typeof v === "string"),
        ) as Record<string, string>
      }
    } catch {
      parsed = {}
    }
    setIdentifier(q)
    setRelease(rel)
    void runLookup(q, rel, parsed)
  }, [demoMode, manifest.default_release, runLookup, searchParams])

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void runLookup(identifier, release, overrides)
  }

  async function handleCopyFull() {
    if (!payload) return
    const ok = await copyText(payload.text)
    const message = ok ? "Full pathway copied to clipboard." : "Copy failed; select and copy manually."
    setStatus((previous) => (previous.includes(message) ? previous : `${previous} ${message}`.trim()))
  }

  function openManual() {
    setManualValues(payload?.overrides || {})
    setManualOpen(true)
  }

  function applyManual() {
    const cleanOverrides: Record<string, string> = {}
    for (const [key, value] of Object.entries(manualValues)) {
      const trimmed = value.trim()
      if (!trimmed) continue
      const field = key.includes("/") ? key.slice(key.indexOf("/") + 1) : key
      if (isEditableOverride(field)) cleanOverrides[key] = trimmed
    }
    setManualOpen(false)
    void runLookup(payload?.identifier || identifier, release, cleanOverrides)
  }

  async function handleUpdateCheck() {
    try {
      const response = await updateCheckApi()
      setUpdateMessage(response.message)
    } catch (error) {
      setUpdateMessage((error as Error).message)
    }
  }

  const manualScopes = [{ label: "All stays", prefix: "" }]
  if (payload) {
    for (let n = 1; n <= payload.stays; n += 1) {
      manualScopes.push({ label: `STAY ${n} of ${payload.stays}`, prefix: `stay-${n}/` })
    }
  }

  return (
    <>
      <section className={`lookup-page${payload ? " compact" : ""}`}>
        <p className="kicker">The public record</p>
        <h1 className="lookup-heading">Find one recorded custody path.</h1>
        <p className="lookup-deck">
          Search a unique identifier, stay ID, or stint ID. Every stay stays separate, in recorded order.
        </p>
        <form id="search-form" className="lookup-row" role="search" onSubmit={handleSubmit}>
          <Label className="sr-only" htmlFor="identifier">
            Unique identifier, stay ID, or stint ID
          </Label>
          <Input
            id="identifier"
            name="identifier"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            maxLength={200}
            autoComplete="off"
            spellCheck={false}
            placeholder="Unique identifier…"
            className="font-mono text-[14.5px]"
            autoFocus={!demoMode}
          />
          <Label className="sr-only" htmlFor="release">
            Release
          </Label>
          <Select value={release} onValueChange={setRelease}>
            <SelectTrigger id="release" aria-label="Release">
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
          <Button type="submit" disabled={busy}>
            {busy ? "Searching…" : "Search"}
          </Button>
        </form>
        <p className="lookup-hint">
          Paste a <code>unique_identifier</code>, <code>stay_ID</code>, or <code>stint_ID</code>. Records
          come from public FOIA releases.
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setHistoryOpen(true)}>
            Past searches
          </Button>
          <Button type="button" variant="outline" size="sm" asChild>
            <Link to="/explain">Why this exists</Link>
          </Button>
        </div>
        {updateMessage ? (
          <Alert role="status" className="mx-auto mt-5 max-w-2xl text-left">
            <AlertDescription className="font-mono text-xs whitespace-pre-wrap">{updateMessage}</AlertDescription>
          </Alert>
        ) : null}
      </section>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          className="w-[min(980px,94vw)] gap-0 p-0"
          showCloseButton={false}
          aria-labelledby="result-title"
        >
          <div className="result-dialog-head px-6 pt-6 sm:px-8">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <h2 id="result-title" className="result-title">
                {payload?.identifier || identifier || "Pathway"}
              </h2>
              <LineCounter inline />
            </div>
            <div className="result-actions">
              <Button type="button" onClick={() => void handleCopyFull()}>
                Copy full path
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={openManual}
                disabled={!payload || isDemoPayload}
              >
                Manual entries…
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => payload && submitExport(payload.identifier || identifier, release)}
                disabled={!payload || isDemoPayload}
              >
                Export JSON…
              </Button>
              <Button type="button" variant="outline" onClick={() => void handleUpdateCheck()}>
                Check for updates…
              </Button>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Close
              </Button>
            </div>
          </div>
          <div className="dialog-body-scroll px-6 pt-4 pb-6 sm:px-8">
            <p className="status-line" role="status" aria-live="polite">
              {status}
            </p>
            <section className="full-pathway" aria-label="Full pathway">
              <Label className="sr-only" htmlFor="result-text">
                Full detention pathway
              </Label>
              <Textarea
                id="result-text"
                key={payload?.text ?? "empty"}
                defaultValue={payload?.text ?? ""}
                spellCheck={false}
                rows={18}
                aria-label="Full detention pathway"
                className="min-h-[260px] resize-y border-hairline border-l-[3px] border-l-ink bg-[#fffdf8] px-4 py-3.5 font-mono text-[12.5px] leading-[1.65] whitespace-pre"
              />
            </section>
            {facilities.length > 0 ? (
              <section id="simple-version" aria-label="Simple detention path">
                <h3 className="section-label">Simple detention path</h3>
                <ol className="simple-path-list">
                  {facilities.map((item, index) => (
                    <li key={`${item.name}-${index}`} className={item.currentlyThere ? "currently-there" : undefined}>
                      <button
                        type="button"
                        className="simple-path-button"
                        onClick={() => setCenter({ center: item, number: index + 1 })}
                      >
                        <span className="num" aria-hidden="true">
                          {index + 1}.
                        </span>
                        <span className="center-name">{item.name}</span>
                        {item.currentlyThere ? (
                          <span className="sr-only">(currently there; no book-out date recorded)</span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
            {payload ? (
              <p className="lookup-hint">
                <Link to={tableHref}>Open the structured table view</Link>
              </p>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="w-[min(680px,94vw)] p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px]">Manual entries</DialogTitle>
            <DialogDescription className="font-serif text-sm leading-relaxed text-muted-foreground">
              Leave a box empty to publish the recorded value. A filled box replaces it and is tagged{" "}
              <code>[MANUAL_EDIT original=…]</code> where it lands. “All stays” applies everywhere a stay
              does not override it.
            </DialogDescription>
          </DialogHeader>
          <div className="dialog-body-scroll max-h-[52vh] pr-1">
            {manualScopes.map((scope) => (
              <section className="manual-group" key={scope.label}>
                <h3>{scope.label}</h3>
                <div className="manual-grid">
                  {WEB_EDITABLE_FIELDS.map((field) => {
                    const key = `${scope.prefix}${field}`
                    const id = `manual-${key.replace(/[^A-Za-z0-9]+/g, "-")}`
                    return (
                      <div key={key} className="contents">
                        <Label htmlFor={id}>{field}</Label>
                        <Input
                          id={id}
                          value={manualValues[key] || ""}
                          maxLength={200}
                          className="h-9 font-mono text-xs"
                          onChange={(event) =>
                            setManualValues((values) => ({ ...values, [key]: event.target.value }))
                          }
                        />
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
          <DialogFooter className="border-t border-rule bg-transparent px-0 pt-3">
            <Button type="button" variant="outline" onClick={() => setManualValues({})}>
              Clear all
            </Button>
            <Button type="button" variant="outline" onClick={() => setManualOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={applyManual}>
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="w-[min(580px,94vw)] p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px]">Past searches</DialogTitle>
            <DialogDescription className="font-serif text-sm text-muted-foreground">
              Pick a unique identifier to reopen it. Stored locally in this browser.{" "}
              <Link to="/history">View all…</Link>
            </DialogDescription>
          </DialogHeader>
          {history.length ? (
            <ul className="history-list">
              {history.map((entry) => (
                <li key={`${entry.identifier}-${entry.searched_at}`}>
                  <button
                    type="button"
                    className="history-item"
                    onClick={() => {
                      setHistoryOpen(false)
                      setIdentifier(entry.identifier)
                      void runLookup(entry.identifier, release, {})
                    }}
                  >
                    <span className="history-id">{entry.identifier}</span>
                    <span className="history-meta">
                      {entry.n_stays} stay{entry.n_stays === 1 ? "" : "s"} · {formatWhen(entry.searched_at)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="lookup-hint">No past searches yet.</p>
          )}
        </DialogContent>
      </Dialog>

      <CenterDialog
        center={center?.center ?? null}
        number={center?.number ?? null}
        onOpenChange={(open) => {
          if (!open) setCenter(null)
        }}
      />
    </>
  )
}

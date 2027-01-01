import { useState } from "react"
import { Link } from "react-router-dom"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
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
import { Textarea } from "@/components/ui/textarea"
import { useAppData, useManifest } from "@/context/AppData"
import { bulkApi } from "@/lib/api"
import { addHistory } from "@/lib/storage"
import type { BulkResponse } from "@/lib/types"

export function BulkPage() {
  const manifest = useManifest()
  const { refreshStats } = useAppData()
  const [payload, setPayload] = useState("")
  const [release, setRelease] = useState(manifest.default_release)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [response, setResponse] = useState<BulkResponse | null>(null)
  const [selected, setSelected] = useState<number | null>(null)

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      setPayload(await file.text())
      setError(null)
    } catch {
      setError("Could not read that file.")
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!payload.trim()) {
      setError("Upload a JSON file or paste the identifier list first.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await bulkApi({ payload, release })
      setResponse(result)
      setSelected(null)
      result.results.forEach((item) => addHistory(item.history_entry))
      void refreshStats()
    } catch (err) {
      setError((err as Error).message || "Bulk search failed.")
    } finally {
      setBusy(false)
    }
  }

  const selectedResult = response && selected != null ? response.results[selected] : null
  const detailText = selectedResult
    ? selectedResult.status === "ok"
      ? selectedResult.text || "(no pathway)"
      : `ERROR: ${selectedResult.error || selectedResult.detail || selectedResult.status}`
    : ""

  return (
    <>
      <section className="mx-auto max-w-[1080px]">
        <div className="page-head">
          <p className="kicker">Bulk search</p>
          <h1 className="page-title">Run a list of identifiers.</h1>
          <p className="page-lede">
            Load a JSON file or paste the list. Failed lookups are reported per row and never stop the
            batch.
          </p>
        </div>

        {error ? (
          <Alert variant="destructive" role="alert" className="mb-4">
            <AlertDescription className="font-serif text-sm">{error}</AlertDescription>
          </Alert>
        ) : null}

        <form className="grid gap-4" onSubmit={handleSubmit}>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px] sm:items-end">
            <div className="grid gap-1.5">
              <Label htmlFor="bulk-file">Identifiers JSON</Label>
              <Input
                id="bulk-file"
                type="file"
                accept=".json,.txt,application/json,text/plain"
                onChange={(event) => void handleFile(event)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bulk-release">Release</Label>
              <Select value={release} onValueChange={setRelease}>
                <SelectTrigger id="bulk-release" aria-label="Release">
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
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="bulk-payload">Or paste JSON</Label>
            <Textarea
              id="bulk-payload"
              value={payload}
              onChange={(event) => setPayload(event.target.value)}
              rows={6}
              spellCheck={false}
              placeholder='["id1", "id2"]'
              className="font-mono text-xs"
            />
          </div>
          <p className="lookup-hint">
            Accepted shapes: <code>["id1","id2"]</code>, <code>{'{"identifiers": [...]}'}</code>, or
            objects with <code>identifier</code> and optional <code>label</code>. Limit 200 identifiers.
          </p>
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? "Running…" : "Run bulk search"}
            </Button>
          </div>
        </form>
      </section>

      {response ? (
        <section className="mx-auto mt-10 max-w-[1080px]">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-ink pb-3">
            <div>
              <h2 className="text-2xl">Results</h2>
              <p className="lookup-hint mt-1">
                Done: {response.summary.found} found, {response.summary.failed} failed of{" "}
                {response.summary.total}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <a href={`/bulk/${response.token}/export.json`}>Export JSON…</a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={`/bulk/${response.token}/export.txt`}>Export Text…</a>
              </Button>
            </div>
          </div>
          <div className="data-table-wrap">
            <Table className="editorial-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Status</TableHead>
                  <TableHead>Identifier</TableHead>
                  <TableHead>Label</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {response.results.map((result, index) => (
                  <TableRow
                    key={`${result.identifier}-${index}`}
                    className={`clickable-row${selected === index ? " bg-muted/60" : ""}`}
                    onClick={() => setSelected(index)}
                  >
                    <TableCell>
                      <Badge variant={result.status === "ok" ? "default" : "destructive"}>
                        {result.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{result.identifier}</TableCell>
                    <TableCell>{result.label ?? ""}</TableCell>
                    <TableCell>{result.detail}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="mt-5 grid gap-1.5">
            <Label htmlFor="bulk-detail">Detail</Label>
            <Textarea
              id="bulk-detail"
              value={detailText}
              readOnly
              rows={12}
              placeholder="Select a row to see its full pathway or error."
              className="min-h-[240px] font-mono text-xs whitespace-pre"
            />
          </div>
        </section>
      ) : null}

      <p className="lookup-hint mt-6">
        <Link to="/">Back to a single lookup</Link>
      </p>
    </>
  )
}

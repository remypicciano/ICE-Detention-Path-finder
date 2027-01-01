import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatWhen } from "@/lib/format"
import {
  clearHistory,
  exportHistoryCsv,
  readHistory,
  readPerson,
} from "@/lib/storage"

export function HistoryPage() {
  const navigate = useNavigate()
  const [version, setVersion] = useState(0)
  const [filter, setFilter] = useState("")

  const entries = useMemo(() => {
    void version
    return readHistory().slice().reverse()
  }, [version])

  const visible = entries.filter((entry) =>
    !filter.trim()
      ? true
      : `${entry.identifier} ${entry.label || ""}`.toLowerCase().includes(filter.trim().toLowerCase()),
  )

  return (
    <section className="mx-auto max-w-[1080px]">
      <div className="page-head">
        <p className="kicker">Past lookups</p>
        <h1 className="page-title">Every lookup in this browser.</h1>
        <p className="page-lede">
          Stored locally in your browser, never on the server. Click a row to search that identifier
          again.
        </p>
      </div>

      <div className="mb-4 grid max-w-sm gap-1.5">
        <Label htmlFor="history-filter">Filter</Label>
        <Input
          id="history-filter"
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filter by identifier or label…"
          autoComplete="off"
        />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => exportHistoryCsv(entries)}>
          Export CSV
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            clearHistory()
            setVersion((value) => value + 1)
          }}
        >
          Clear history
        </Button>
      </div>

      <div className="data-table-wrap">
        <Table className="editorial-table">
          <TableHeader>
            <TableRow>
              <TableHead>Searched</TableHead>
              <TableHead>Identifier</TableHead>
              <TableHead>Stays</TableHead>
              <TableHead>Rows</TableHead>
              <TableHead>Label</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((entry, index) => {
              const saved = readPerson(entry.identifier)
              return (
                <HistoryRows
                  key={`${entry.identifier}-${entry.searched_at}-${index}`}
                  entry={entry}
                  saved={saved}
                  onOpen={() => navigate(`/?q=${encodeURIComponent(entry.identifier)}`)}
                />
              )
            })}
          </TableBody>
        </Table>
      </div>
      {!visible.length ? (
        <p className="table-empty mt-4" id="history-empty">
          No lookups yet.
        </p>
      ) : null}
    </section>
  )
}

function HistoryRows({
  entry,
  saved,
  onOpen,
}: {
  entry: ReturnType<typeof readHistory>[number]
  saved: ReturnType<typeof readPerson>
  onOpen: () => void
}) {
  return (
    <>
      <TableRow className="clickable-row" onClick={onOpen}>
        <TableCell>{formatWhen(entry.searched_at)}</TableCell>
        <TableCell>{entry.identifier || ""}</TableCell>
        <TableCell>{entry.n_stays ?? ""}</TableCell>
        <TableCell>{entry.n_rows ?? ""}</TableCell>
        <TableCell>{entry.label || ""}</TableCell>
      </TableRow>
      {saved?.sections ? (
        <TableRow className="nested-row">
          <TableCell colSpan={5}>
            <details>
              <summary className="cursor-pointer py-1 font-serif text-sm text-brand">
                Saved sections (this browser)
              </summary>
              <div className="py-3">
                <div className="nested-grid">
                  <div>
                    <h4>Simple detention path</h4>
                    {saved.sections.simple?.length ? (
                      <ol className="simple-path-list">
                        {saved.sections.simple.map((center, i) => (
                          <li key={`${center.name}-${i}`} className={center.currentlyThere ? "currently-there" : undefined}>
                            <span className="flex gap-2 px-2 py-1 text-sm">
                              <span className="num">{i + 1}.</span>
                              <span className="center-name">{center.name}</span>
                            </span>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="lookup-hint">No detention centers saved.</p>
                    )}
                  </div>
                  <div>
                    <h4>Full path</h4>
                    <pre className="nested-pre">{saved.sections.full || ""}</pre>
                  </div>
                </div>
              </div>
            </details>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  )
}

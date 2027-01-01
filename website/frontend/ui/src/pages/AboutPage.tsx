import { Link } from "react-router-dom"

export function AboutPage() {
  return (
    <div className="article">
      <div className="page-head">
        <p className="kicker">About this project</p>
        <h1 className="page-title">Reconstruct a recorded route through ICE custody.</h1>
      </div>
      <div className="prose">
        <h2>The problem</h2>
        <p>
          The Deportation Data Project publishes ICE detention records as linked Parquet tables: arrests,
          detention stints, facilities, stays. Each row is accurate. Read together, they are hard for a
          person to follow, especially when someone was detained more than once.
        </p>
        <p>
          A naive script chains every stint for an identifier with an arrow and calls it one continuous
          path. That can show 16 months of unbroken custody where the truth is 73 days, a release, and a
          second detention 13 months later. This tool exists to prevent exactly that error.
        </p>

        <h2>What it does</h2>
        <p>
          Give it a <code>unique_identifier</code>, <code>stay_ID</code>, or <code>stint_ID</code>. It
          finds every recorded stay, pairs each with the arrest that opened it, orders the detention stints
          inside each stay by book-in time, and resolves facility codes to canonical names.
        </p>
        <p>
          Separate stays are never chained into one pathway. When the tool is unsure, it prints the
          uncertainty (<code>UNKNOWN</code>, <code>DISCREPANCY</code>,{" "}
          <code>NO ARREST RECORD IN THIS DATASET</code>) instead of guessing. When the source stops
          publishing a field, it names the omission rather than printing a blank that reads as unknown.
        </p>

        <h2>See it work</h2>
        <p>
          Try the fabricated demo identifier <Link to="/?q=UFAKE-0001"><code>UFAKE-0001</code></Link> on
          the <Link to="/">home page</Link>. The popup shows the full pathway, a simple numbered list of
          detention centers, and a structured <Link to="/table?q=UFAKE-0001">table view</Link>.
        </p>

        <h2>How it is built</h2>
        <ul>
          <li>
            <strong>Engine:</strong> Python and DuckDB. The lookup reads the national Parquet files in place
            and never modifies them.
          </li>
          <li>
            <strong>Desktop and terminal:</strong> Tk desktop app, command line tool, JSON export, bulk
            search, and source-row provenance receipts.
          </li>
          <li>
            <strong>Web app:</strong> an offline build turns two releases into 10,586,760 indexed keys in
            8,192 gzipped shards (~1 GB) on Cloudflare R2. A free Cloudflare Worker reads one shard per
            search and renders the same text as the desktop app with a byte-identical TypeScript formatter
            port. The interface is a Vite + React + Tailwind + shadcn app served from the same Worker.
          </li>
          <li>
            <strong>No always-on server:</strong> Workers Free and R2 Free only. No container, no public
            API, no paid plan.
          </li>
        </ul>

        <h2>Proof</h2>
        <ul>
          <li>104 automated tests, plus lint and type checks in CI.</li>
          <li>National bulk verification checks C1–C10 invariants across the whole release.</li>
          <li>Every printed value traces to its source spreadsheet, sheet, and row with SHA-256 file hashes.</li>
          <li>The web formatter matched the Python formatter byte-for-byte on 400 real pathway documents.</li>
          <li>
            The live counter in the bottom left tracks detention lines returned across all lookups. It
            stores totals only, never identifiers.
          </li>
        </ul>

        <h2>Data and ethics</h2>
        <p>
          The source data comes from ICE through Freedom of Information Act requests, processed by the
          Deportation Data Project. It contains known limitations and may be revised. This tool reconstructs
          recorded detention history, not a confirmed deportation outcome or a real-time location. Absence
          of a record is not evidence of absence in reality.
        </p>
        <p>
          Treat pathways as investigative leads, verify consequential claims against primary records, and
          handle even anonymized data responsibly. This project is independent and is not affiliated with
          the Deportation Data Project or with ICE.
        </p>
        <p>
          <a href="https://github.com/remypicciano/ICE-Detention-Path-finder">Source code on GitHub</a> ·{" "}
          <Link to="/help">How to read a pathway</Link> · <Link to="/datasets">Dataset status</Link>
        </p>
      </div>
    </div>
  )
}

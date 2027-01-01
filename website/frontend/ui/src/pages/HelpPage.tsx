export function HelpPage() {
  return (
    <div className="article">
      <div className="page-head">
        <p className="kicker">Help / About</p>
        <h1 className="page-title">How to read a pathway.</h1>
      </div>
      <div className="prose">
        <h2>How to search</h2>
        <ol>
          <li>
            Paste a <code>unique_identifier</code>, <code>stay_ID</code>, or <code>stint_ID</code> into the
            search bar and select Search (or press Return).
          </li>
          <li>
            The lookup finds every detention and arrest record for that identifier, groups detentions into
            stays, and orders each stay by book-in time.
          </li>
          <li>
            A popup shows the full pathway with all details first, then a simple version with just the
            detention centers in order. The Table view shows the same result as structured tables.
          </li>
          <li>
            Use Copy for the text currently shown, or Export JSON for the recorded pathway as structured
            data.
          </li>
          <li>Recent lookups stay in this browser; use Past lookups for the full, filterable list.</li>
        </ol>

        <h2>Full pathway and simple version</h2>
        <p>
          The full pathway is the complete detailed output, byte-identical to the desktop formatter:
          watermark line, then each stay, arrest, book-in/book-out, facility, provenance, and summary. Then
          a simple version lists just the detention centers in recorded order, numbered; a center with no
          book-out date is marked currently there.
        </p>

        <h2>What you cannot change here</h2>
        <p>
          Arrest location is deliberately not editable in the web app. A public visitor must not be able to
          print an invented address into a pathway. Other recorded fields can still be corrected with
          Manual entries…; each correction is tagged inline with the value it replaced, and Export JSON
          always contains source data only.
        </p>

        <h2>Separate stays</h2>
        <p>
          A person may be detained more than once. Each continuous period in custody is a stay, and each
          facility placement inside a stay is a stint. Multiple stays are labelled{" "}
          <code>[STAY n of total]</code> with the gap between them shown, for example, as{" "}
          <code>=== RELEASED (Paroled); NOT IN ICE CUSTODY FOR 396 days ===</code>. Separate stays are
          never joined into one pathway.
        </p>

        <h2>Missing records and impossible dates</h2>
        <p>
          A stay with no arrest record is labelled <code>NO ARREST RECORD IN THIS DATASET</code>. This is
          normal: the arrests table covers ICE arrests, so someone transferred from Border Patrol can have
          detention records and no arrest record. Impossible chronology is retained but marked{" "}
          <code>(DISCREPANCY: …)</code>, and a missing book-out date appears as{" "}
          <code>UNKNOWN - CURRENTLY HELD (?)</code> because the data cannot confirm release.
        </p>

        <h2>Watermark</h2>
        <p>
          The first line of every result names the dataset generation and how far its records run, for
          example <code>dataset-NEW data-up-to=2026-08-06</code>. When a manual entry was applied, a second{" "}
          <code>edited-manual=…</code> line names exactly which fields changed. A block with no such line is
          source data as published.
        </p>

        <h2>Bulk search</h2>
        <p>
          Bulk Search reads a JSON file or pasted list of identifiers, searches each one, shows a per-row
          status, and exports one JSON bundle or a readable text report. Failures are listed individually
          and never stop the batch. The web app limits a batch to 200 identifiers.
        </p>

        <h2>Interpretation</h2>
        <p>
          This tool reconstructs recorded detention history, not a confirmed deportation outcome or a
          real-time location. Absence of a record is not evidence of absence in reality. The source data
          comes from ICE through FOIA requests, has known limitations, and may be revised. Treat pathways as
          investigative leads and verify consequential claims against primary records.
        </p>
      </div>
    </div>
  )
}

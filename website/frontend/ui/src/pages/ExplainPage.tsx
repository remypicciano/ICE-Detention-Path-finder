import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useManifest } from "@/context/AppData"

export function ExplainPage() {
  const manifest = useManifest()
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState("")

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const entered = identifier.trim()
    if (!entered) return
    const params = new URLSearchParams({ q: entered, release: manifest.default_release })
    navigate(`/?${params.toString()}`)
  }

  return (
    <div className="mx-auto max-w-[1040px]">
      <section className="explain-hero">
        <p className="kicker">Public ICE records → one readable path</p>
        <h1>Every recorded detention, in the right order.</h1>
        <p className="hero-lede">
          Give it one identifier. It finds every arrest and detention record, groups them into stays, and
          keeps separate stays apart, so 73 days never reads as 16 months.
        </p>
        <div className="hero-actions">
          <Button asChild size="lg">
            <Link to="/demo">See a worked example →</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link to="/about">Read the case study</Link>
          </Button>
        </div>
        <p className="hero-note">Fabricated example. One click, no identifier needed.</p>
      </section>

      <section className="mission" aria-label="Mission statement">
        <h2>Why this exists</h2>
        <p className="mission-lede">
          ICE publishes detention records as linked tables. Each row is accurate, but the story is hard to
          read. A careless join chains separate detentions into one fake path. People deserve the recorded
          order, with gaps and unknowns shown.
        </p>
        <div className="mission-grid">
          <div>
            <h3>Why it is being done</h3>
            <p>
              Someone released and detained again months later should not read as one unbroken stay. The tool
              exists to stop that error and to show what the record actually says.
            </p>
          </div>
          <div>
            <h3>Who it is built for</h3>
            <p>
              Families trying to understand a custody record, immigration lawyers and paralegals, reporters
              and researchers, and anyone building on public ICE data.
            </p>
          </div>
          <div>
            <h3>How it helps others</h3>
            <p>
              One identifier becomes a readable timeline in seconds. Every stay stays separate, missing dates
              print as UNKNOWN, and every value traces to its source row. No account and no fee.
            </p>
          </div>
        </div>
      </section>

      <section className="home-sample" aria-label="What the output looks like">
        <div className="sample-card">
          <div className="sample-head">
            <span className="sample-id">UFAKE-0001</span>
            <span className="inline-flex border border-brand px-1.5 py-0.5 font-sans text-[10px] font-bold tracking-[0.08em] text-brand uppercase">
              Fabricated example
            </span>
          </div>
          <ol className="sample-stays">
            <li>
              <span className="sample-stay-label">Stay 1 of 2</span>
              <span className="sample-path">NO ARREST RECORD → Montgomery Processing Center</span>
              <span className="sample-meta">Book-in 2024-09-16 · Book-out 2024-11-29</span>
            </li>
            <li className="sample-gap">Released (Paroled) · not in ICE custody for 396 days</li>
            <li>
              <span className="sample-stay-label">Stay 2 of 2</span>
              <span className="sample-path">Arrest in New York → NYC Hold Room → MDC Brooklyn</span>
              <span className="sample-meta">Book-out UNKNOWN · currently held (?)</span>
            </li>
          </ol>
          <p className="sample-foot">
            Two stays stay separate. Missing dates print as UNKNOWN, not as a guess.
          </p>
        </div>
        <ul className="home-facts">
          <li>
            <strong>10.6M</strong> indexed keys across 2 public releases
          </li>
          <li>
            <strong>104</strong> automated tests, lint, and type checks in CI
          </li>
          <li>
            <strong>$0</strong> server cost: Cloudflare Workers Free and R2 Free
          </li>
          <li>
            <strong>Byte-identical</strong> output in the desktop app and the web app
          </li>
        </ul>
      </section>

      <section className="built-with" aria-label="How this was built">
        <h2>Built with free tools only</h2>
        <p>
          Public{" "}
          <a href="https://deportationdata.org/data/processed/ice.html">
            FOIA data from the Deportation Data Project
          </a>
          ,{" "}
          <a href="https://github.com/remypicciano/ICE-Detention-Path-finder">open-source code</a>, and{" "}
          <a href="https://workers.cloudflare.com/">Cloudflare's free tier</a>. No paid services and no
          accounts.
        </p>
      </section>

      <section className="home-search">
        <p className="home-search-label">Or look up a real identifier</p>
        <form className="lookup-row" role="search" onSubmit={handleSubmit}>
          <Label className="sr-only" htmlFor="explain-identifier">
            Unique identifier, stay ID, or stint ID
          </Label>
          <Input
            id="explain-identifier"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            maxLength={200}
            autoComplete="off"
            spellCheck={false}
            placeholder="Unique identifier…"
            className="font-mono text-[14.5px]"
          />
          <Button type="submit">Search</Button>
        </form>
        <p className="lookup-hint text-center">
          Paste a <code>unique_identifier</code>, <code>stay_ID</code>, or <code>stint_ID</code>. Records
          come from public FOIA releases.
        </p>
      </section>
    </div>
  )
}

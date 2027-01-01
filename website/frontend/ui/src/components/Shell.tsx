import { useEffect } from "react"
import { Link, NavLink, Outlet, useLocation } from "react-router-dom"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { LineCounter } from "@/components/LineCounter"
import { useAppData } from "@/context/AppData"

const SECTION_LINKS = [
  { to: "/", label: "Look up a record", end: true },
  { to: "/explain", label: "Why this exists" },
  { to: "/tracker", label: "Movement map" },
  { to: "/datasets", label: "Datasets" },
  { to: "/help", label: "Help" },
  { to: "/about", label: "About" },
]

const TITLES: Record<string, string> = {
  "/": "Search",
  "/explain": "Why this exists",
  "/tracker": "Movement map",
  "/table": "Table",
  "/demo": "UFAKE-0001",
  "/about": "About",
  "/help": "Help / About",
  "/datasets": "Datasets",
  "/bulk": "Bulk search",
  "/history": "Past lookups",
}

function issueDate(): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "America/New_York",
    }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

export function Shell() {
  const location = useLocation()
  const { manifest, manifestError, loading, retryManifest } = useAppData()
  const watermark = manifest?.releases[0]?.watermark ?? ""

  useEffect(() => {
    const title = TITLES[location.pathname] ?? "Page"
    document.title = `${title} · Bronx`
  }, [location.pathname])

  return (
    <div className="flex min-h-screen flex-col">
      <a className="skip-link sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:border focus:border-ink focus:bg-panel focus:px-3 focus:py-2" href="#main">
        Skip to content
      </a>
      <LineCounter />
      <header className="masthead">
        <div className="masthead-meta">
          <span>Independent public-records desk</span>
          <span>{issueDate()}</span>
        </div>
        <div className="masthead-plate">
          <Link className="masthead-title" to="/">
            Bronx
          </Link>
          <p className="masthead-tagline">ICE detention pathways, in the recorded order.</p>
        </div>
        <nav className="masthead-nav" aria-label="Sections">
          {SECTION_LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end}>
              {link.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="site-main" id="main">
        {loading ? (
          <p className="status-line text-center">Loading the public record…</p>
        ) : manifestError ? (
          <Alert variant="destructive" className="mx-auto max-w-2xl">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3 font-serif text-base">
              <span>{manifestError}</span>
              <Button variant="outline" size="sm" onClick={retryManifest}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <Outlet />
        )}
      </main>
      <footer className="site-footer">
        <p>
          Independent tool. Recorded history, not confirmed outcomes. Verify consequential claims against
          primary records. <span className="watermark">{watermark}</span>
        </p>
        <p className="footer-links">
          <Link to="/about">About this project</Link> · <Link to="/help">Help</Link> ·{" "}
          <Link to="/datasets">Datasets</Link> · <Link to="/bulk">Bulk search</Link> ·{" "}
          <Link to="/history">Past lookups</Link> · <Link to="/tracker">Movement map</Link>
        </p>
      </footer>
    </div>
  )
}

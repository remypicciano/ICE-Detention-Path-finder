import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useManifest } from "@/context/AppData"

export function DatasetsPage() {
  const manifest = useManifest()
  return (
    <section className="mx-auto max-w-[980px]">
      <div className="page-head">
        <p className="kicker">Datasets</p>
        <h1 className="page-title">The data behind the lookups.</h1>
        <p className="page-lede">
          Datasets are precomputed and served from Cloudflare R2. Visitors cannot replace them; every
          result carries the watermark of the release actually read.
        </p>
      </div>

      {manifest.releases.length ? (
        <div className="data-table-wrap">
          <Table className="editorial-table">
            <TableHeader>
              <TableRow>
                <TableHead>Release</TableHead>
                <TableHead>Watermark</TableHead>
                <TableHead>Keys</TableHead>
                <TableHead>Shards</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {manifest.releases.map((release) => (
                <TableRow key={release.key}>
                  <TableCell>{release.label}</TableCell>
                  <TableCell>
                    <code>{release.watermark}</code>
                  </TableCell>
                  <TableCell>{release.identifiers.toLocaleString("en-US")}</TableCell>
                  <TableCell>{release.shards.toLocaleString("en-US")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <Alert variant="destructive">
          <AlertDescription className="font-serif text-sm">
            No datasets are installed. Build the index with website.offline.build_index and upload it to
            R2.
          </AlertDescription>
        </Alert>
      )}

      <p className="lookup-hint mt-4">
        Required source files: <code>arrests-latest.parquet</code>,{" "}
        <code>detention-stints-latest.parquet</code>, <code>facilities-latest.parquet</code>. Identifiers
        are re-salted by the publisher at each release, so an identifier from an older dataset will not
        resolve in a newer one.
      </p>

      <p className="lookup-hint mt-2">
        App v{manifest.app_version} · built {manifest.built_at} · default{" "}
        <code>{manifest.default_release}</code>
      </p>

      <section className="ops-block">
        <h2>Refresh the data</h2>
        <ol>
          <li>
            The build reads <code>data-sources.json</code> and downloads a Parquet file when it is missing,
            older than seven days, or its URL changed since the last build. Use <code>--refresh-data</code>{" "}
            to force fresh bytes.
          </li>
          <li>
            Rebuild the index:
            <pre>.venv/bin/python -m website.offline.build_index --refresh-data --out website/.build/r2</pre>
          </li>
          <li>
            Build the frontend and upload the full build to staging first:
            <pre>cd website/frontend/ui &amp;&amp; pnpm install &amp;&amp; pnpm build</pre>
            <pre>
              .venv/bin/python -m website.offline.upload_index \{"\n"}
              {"  "}--build-dir website/.build/r2 \{"\n"}
              {"  "}--bucket bronx-data-staging
            </pre>
          </li>
          <li>
            Deploy staging:
            <pre>npx wrangler deploy --config website/wrangler.toml --env staging</pre>
          </li>
          <li>
            Repeat with <code>--bucket bronx-data</code>, then deploy with <code>--env=""</code> when ready.
          </li>
        </ol>
      </section>
    </section>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { fetchTracker } from "@/lib/api"
import type {
  FlowsData,
  FlowsEdge,
  FlowsNode,
  StateFeature,
} from "@/lib/types"

const LON_MIN = -125
const LON_MAX = -66
const LAT_MIN = 24
const LAT_MAX = 50
const EXCLUDED = new Set(["Alaska", "Hawaii", "Puerto Rico"])

const RAD = Math.PI / 180
const PHI1 = 29.5 * RAD
const PHI2 = 45.5 * RAD
const LAM0 = -96 * RAD
const PHI0 = 38 * RAD
const N = (Math.sin(PHI1) + Math.sin(PHI2)) / 2
const C = Math.cos(PHI1) ** 2 + 2 * N * Math.sin(PHI1)
const RHO0 = Math.sqrt(C - 2 * N * Math.sin(PHI0)) / N

function albers(lon: number, lat: number): [number, number] {
  const theta = N * (lon * RAD - LAM0)
  const rho = Math.sqrt(Math.max(C - 2 * N * Math.sin(lat * RAD), 0)) / N
  return [rho * Math.sin(theta), RHO0 - rho * Math.cos(theta)]
}

function hexRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex || "")
  if (!match) return fallback
  const n = parseInt(match[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function cssVar(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

type DisplayEdge = FlowsEdge & {
  key: string
  a: FlowsNode
  b: FlowsNode
  cx: number
  cy: number
  t: number
  samples: [number, number][]
  dash: number
  gap: number
  speed: number
  phase: number
}

type Tooltip = { left: number; top: number; content: ReactNode }

type Engine = {
  setTopN: (value: number) => void
  setPaused: (value: boolean) => void
  setFilter: (code: string) => void
  pinEdge: (key: string | null) => void
}

export function TrackerPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<Engine | null>(null)

  const [flows, setFlows] = useState<FlowsData | null>(null)
  const [states, setStates] = useState<StateFeature[]>([])
  const [error, setError] = useState<string | null>(null)
  const [topN, setTopN] = useState(220)
  const [paused, setPaused] = useState(
    () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  )
  const [filterCode, setFilterCode] = useState("")
  const [note, setNote] = useState("Loading the flow map…")
  const [tooltip, setTooltip] = useState<Tooltip | null>(null)

  useEffect(() => {
    let active = true
    fetchTracker()
      .then(({ flows: nextFlows, states: nextStates }) => {
        if (!active) return
        setFlows(nextFlows)
        setStates(nextStates)
      })
      .catch((err: Error) => {
        if (!active) return
        setError(err.message)
        setNote("Tracker data is not available yet.")
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap || !flows) return
    if (!Array.isArray(flows.nodes) || !flows.nodes.length) {
      setError("This release has no detention centers with map coordinates.")
      setNote("No drawable facilities.")
      return
    }

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const flowData = flows
    const nodes: FlowsNode[] = flowData.nodes.map((node) => ({ ...node, px: 0, py: 0, onMap: false }))
    const nodeByCode = new Map(nodes.map((node) => [node.code, node]))
    const byCode = (code: string) => nodeByCode.get(code) || null
    const accent = cssVar("--brand", "#8d2b22")
    const ink = cssVar("--ink", "#171512")
    const background = cssVar("--map-bg", "#ece6d9")
    const RGB = hexRgb(accent, [141, 43, 34])
    const INK_RGB = hexRgb(ink, [23, 21, 18])
    const BG_RGB = hexRgb(background, [236, 230, 217])
    const rgba = (rgb: [number, number, number], alpha: number) =>
      `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`

    const maxMoves = Math.max(1, ...(flowData.edges || []).map((edge) => edge.moves), 1)
    const maxPeople = Math.max(1, ...nodes.map((node) => node.people), 1)
    const fmt = (value: number | undefined) => Number(value || 0).toLocaleString()

    let topLimit = topN
    let isPaused = paused
    let filter = ""
    let pinnedEdge = ""
    let hover: { type: "node"; code: string } | { type: "edge"; key: string } | null = null
    let displayed: DisplayEdge[] = []
    let timeSec = 0
    let lastTs = 0
    let dirty = true
    let width = 0
    let height = 0
    let dpr = 1
    let proj: ((lon: number, lat: number) => [number, number]) | null = null
    let baseLayer: HTMLCanvasElement | null = null
    let frameId = 0

    function intensity(moves: number) {
      return Math.max(0.04, Math.min(1, Math.log(moves + 1) / Math.log(maxMoves + 1)))
    }

    function nodeRadius(people: number) {
      return 2.6 + 10.5 * Math.sqrt(people / maxPeople)
    }

    function edgeKey(edge: FlowsEdge) {
      return `${edge.from}>${edge.to}`
    }

    function buildProjection() {
      let minX = Infinity
      let maxX = -Infinity
      let minY = Infinity
      let maxY = -Infinity
      const add = (lon: number, lat: number) => {
        const [x, y] = albers(lon, lat)
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
      for (const feature of states) {
        if (EXCLUDED.has(feature.properties?.name || "")) continue
        const geometry = feature.geometry as
          | { type: "Polygon"; coordinates: number[][][] }
          | { type: "MultiPolygon"; coordinates: number[][][][] }
          | undefined
        if (!geometry) continue
        const polys =
          geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : []
        for (const poly of polys) {
          for (const ring of poly) {
            for (const point of ring) add(point[0], point[1])
          }
        }
      }
      if (!Number.isFinite(minX)) {
        add(LON_MIN, LAT_MIN)
        add(LON_MAX, LAT_MAX)
      }
      const pad = 20
      const scale = Math.min((width - pad * 2) / (maxX - minX), (height - pad * 2) / (maxY - minY))
      const offX = (width - (maxX - minX) * scale) / 2
      const offY = (height - (maxY - minY) * scale) / 2
      proj = (lon: number, lat: number) => {
        const [x, y] = albers(lon, lat)
        return [offX + (x - minX) * scale, offY + (maxY - y) * scale]
      }
      for (const node of nodes) {
        const onMap =
          node.lng >= LON_MIN && node.lng <= LON_MAX && node.lat >= LAT_MIN && node.lat <= LAT_MAX
        node.onMap = onMap
        if (onMap) {
          const [px, py] = proj(node.lng, node.lat)
          node.px = px
          node.py = py
        }
      }
    }

    function makeEdge(edge: FlowsEdge, index: number): DisplayEdge | null {
      const a = byCode(edge.from)
      const b = byCode(edge.to)
      if (!a || !b || !a.onMap || !b.onMap) return null
      const dx = b.px - a.px
      const dy = b.py - a.py
      const dist = Math.hypot(dx, dy) || 1
      const curve = Math.min(80, Math.max(10, dist * 0.14))
      const nx = -dy / dist
      const ny = dx / dist
      const cx = (a.px + b.px) / 2 + nx * curve
      const cy = (a.py + b.py) / 2 + ny * curve
      const t = intensity(edge.moves)
      const samples: [number, number][] = []
      for (let i = 0; i <= 14; i += 1) {
        const u = i / 14
        const v = 1 - u
        samples.push([
          v * v * a.px + 2 * v * u * cx + u * u * b.px,
          v * v * a.py + 2 * v * u * cy + u * u * b.py,
        ])
      }
      return {
        ...edge,
        key: edgeKey(edge),
        a,
        b,
        cx,
        cy,
        t,
        samples,
        dash: 4 + 9 * t,
        gap: 13 + 22 * (1 - t),
        speed: 14 + 105 * t,
        phase: (index * 11) % 29,
      }
    }

    function curvePath(edge: DisplayEdge) {
      if (!ctx) return
      ctx.beginPath()
      ctx.moveTo(edge.a.px, edge.a.py)
      ctx.quadraticCurveTo(edge.cx, edge.cy, edge.b.px, edge.b.py)
    }

    function updateNote() {
      const totals = flowData.totals || ({} as FlowsData["totals"])
      const totalEdges = totals.edges != null ? totals.edges : (flowData.edges || []).length
      const offMap = nodes.filter((node) => !node.onMap).length
      const noCoords = totals.facilities_without_coordinates || 0
      const parts: string[] = []
      if (flowData.watermark) parts.push(flowData.watermark)
      parts.push(`${fmt(displayed.length)} of ${fmt(totalEdges)} route pairs shown`)
      if (offMap) parts.push(`${fmt(offMap)} centers outside the lower 48 not drawn`)
      if (noCoords) parts.push(`${fmt(noCoords)} centers lack coordinates`)
      parts.push("Lower 48 only. Recorded history, not confirmed outcomes.")
      setNote(parts.join(" · "))
    }

    function drawBase() {
      if (!ctx || !proj) return
      if (!baseLayer) baseLayer = document.createElement("canvas")
      baseLayer.width = canvas!.width
      baseLayer.height = canvas!.height
      const bctx = baseLayer.getContext("2d")
      if (!bctx) return
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      bctx.fillStyle = background
      bctx.fillRect(0, 0, width, height)

      bctx.lineWidth = 1
      bctx.strokeStyle = rgba(INK_RGB, 0.22)
      bctx.fillStyle = rgba(INK_RGB, 0.035)
      for (const feature of states) {
        if (EXCLUDED.has(feature.properties?.name || "")) continue
        const geometry = feature.geometry as
          | { type: "Polygon"; coordinates: number[][][] }
          | { type: "MultiPolygon"; coordinates: number[][][][] }
          | undefined
        if (!geometry) continue
        const polys =
          geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : []
        bctx.beginPath()
        for (const poly of polys) {
          for (const ring of poly) {
            ring.forEach(([lon, lat], i) => {
              const [x, y] = proj!(lon, lat)
              if (i === 0) bctx.moveTo(x, y)
              else bctx.lineTo(x, y)
            })
            bctx.closePath()
          }
        }
        bctx.fill()
        bctx.stroke()
      }

      for (const edge of displayed) {
        const active =
          edge.key === pinnedEdge || (hover?.type === "edge" && hover.key === edge.key)
        bctx.beginPath()
        bctx.moveTo(edge.a.px, edge.a.py)
        bctx.quadraticCurveTo(edge.cx, edge.cy, edge.b.px, edge.b.py)
        bctx.lineWidth = 0.7 + 2.4 * edge.t + (active ? 1.6 : 0)
        bctx.strokeStyle = rgba(RGB, active ? 0.82 : 0.07 + 0.2 * edge.t)
        bctx.stroke()
      }
    }

    function draw() {
      if (!ctx || !proj) return
      ctx.clearRect(0, 0, width, height)
      if (baseLayer) ctx.drawImage(baseLayer, 0, 0, width, height)

      for (const edge of displayed) {
        const active =
          edge.key === pinnedEdge || (hover?.type === "edge" && hover.key === edge.key)
        curvePath(edge)
        const span = edge.dash + edge.gap
        ctx.setLineDash([edge.dash, edge.gap])
        ctx.lineDashOffset = -((timeSec * edge.speed + edge.phase) % span)
        ctx.lineWidth = 1.0 + 2.0 * edge.t + (active ? 1.4 : 0)
        ctx.strokeStyle = active ? rgba(INK_RGB, 0.95) : rgba(RGB, 0.2 + 0.62 * edge.t)
        ctx.stroke()
        ctx.setLineDash([])
      }

      for (const node of nodes) {
        if (!node.onMap) continue
        const radius = nodeRadius(node.people)
        const active =
          node.code === filter || (hover?.type === "node" && hover.code === node.code)
        ctx.beginPath()
        ctx.arc(node.px, node.py, radius + (active ? 1.5 : 0), 0, Math.PI * 2)
        ctx.fillStyle = active ? accent : rgba(INK_RGB, 0.78)
        ctx.fill()
        ctx.lineWidth = 1
        ctx.strokeStyle = active ? ink : rgba(RGB, 0.55)
        ctx.stroke()
      }

      ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
      ctx.textBaseline = "middle"
      const labelled = new Set<string>()
      const top = nodes
        .filter((node) => node.onMap)
        .slice()
        .sort((a, b) => b.people - a.people)
        .slice(0, 10)
      for (const node of top) labelled.add(node.code)
      if (hover?.type === "node") labelled.add(hover.code)
      if (filter) labelled.add(filter)
      const placed: [number, number][] = []
      for (const node of nodes) {
        if (!node.onMap || !labelled.has(node.code)) continue
        const radius = nodeRadius(node.people)
        const text = node.name.length > 28 ? `${node.name.slice(0, 27)}…` : node.name
        const textWidth = ctx.measureText(text).width
        let x = node.px + radius + 5
        if (x + textWidth > width - 4) x = node.px - radius - 5 - textWidth
        if (x < 4) x = 4
        const y = node.py
        if (placed.some(([px, py]) => Math.abs(px - x) < 80 && Math.abs(py - y) < 13)) continue
        placed.push([x, y])
        ctx.lineWidth = 3
        ctx.strokeStyle = rgba(BG_RGB, 0.94)
        ctx.strokeText(text, x, y)
        ctx.fillStyle = rgba(INK_RGB, 0.92)
        ctx.fillText(text, x, y)
      }
    }

    function rebuildDisplay() {
      if (!proj) return
      const all = (flowData.edges || []).filter((edge) => byCode(edge.from)?.onMap && byCode(edge.to)?.onMap)
      const source = filter
        ? all.filter((edge) => edge.from === filter || edge.to === filter)
        : all.slice(0, topLimit)
      displayed = []
      source.forEach((edge, index) => {
        const made = makeEdge(edge, index)
        if (made) displayed.push(made)
      })
      const hovered = hover
      if (hovered?.type === "edge" && !displayed.some((edge) => edge.key === hovered.key)) hover = null
      drawBase()
      updateNote()
      dirty = true
    }

    function resize() {
      const rect = wrap!.getBoundingClientRect()
      width = Math.max(320, Math.floor(rect.width))
      height = Math.max(360, Math.floor(canvas!.getBoundingClientRect().height || 520))
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas!.width = Math.floor(width * dpr)
      canvas!.height = Math.floor(height * dpr)
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
      buildProjection()
      rebuildDisplay()
      // Paint once now so the map is visible before the first animation frame.
      draw()
    }

    function frame(ts: number) {
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0
      lastTs = ts
      if (!isPaused) timeSec += dt
      if (!isPaused || dirty) {
        dirty = false
        draw()
      }
      frameId = window.requestAnimationFrame(frame)
    }

    function canvasPoint(event: PointerEvent): [number, number] {
      const rect = canvas!.getBoundingClientRect()
      return [event.clientX - rect.left, event.clientY - rect.top]
    }

    function hitTest(x: number, y: number) {
      for (let i = nodes.length - 1; i >= 0; i -= 1) {
        const node = nodes[i]
        if (!node.onMap) continue
        const radius = nodeRadius(node.people) + 5
        if (Math.hypot(x - node.px, y - node.py) <= radius) {
          return { type: "node" as const, code: node.code }
        }
      }
      let best: DisplayEdge | null = null
      let bestDist = 6
      for (const edge of displayed) {
        if (edge.t < 0.12 && displayed.length > 120) continue
        for (const [sx, sy] of edge.samples) {
          const d = Math.hypot(x - sx, y - sy)
          if (d < bestDist) {
            bestDist = d
            best = edge
          }
        }
      }
      return best ? { type: "edge" as const, key: best.key } : null
    }

    function showTooltip(hit: ReturnType<typeof hitTest>, x: number, y: number) {
      if (!hit) {
        setTooltip(null)
        return
      }
      if (hit.type === "node") {
        const node = byCode(hit.code)
        if (!node) return
        setTooltip({
          left: Math.min(x + 12, Math.max(6, width - 280)),
          top: Math.min(y + 12, Math.max(6, height - 110)),
          content: (
            <>
              <strong>{node.name}</strong>
              <span className="tt-meta">
                {[node.city, node.state].filter(Boolean).join(", ") || "Location not listed"} · {node.code}
              </span>
              <br />
              <span className="tt-meta">
                {fmt(node.people)} people · {fmt(node.stints)} stints
              </span>
            </>
          ),
        })
      } else {
        const edge = displayed.find((item) => item.key === hit.key)
        if (!edge) return
        setTooltip({
          left: Math.min(x + 12, Math.max(6, width - 280)),
          top: Math.min(y + 12, Math.max(6, height - 110)),
          content: (
            <>
              <strong>
                {edge.a.name} <span className="tt-arrow">→</span> {edge.b.name}
              </strong>
              <span className="tt-meta">
                {fmt(edge.moves)} recorded moves · {fmt(edge.people)} people
              </span>
            </>
          ),
        })
      }
    }

    function onPointerMove(event: PointerEvent) {
      const [x, y] = canvasPoint(event)
      hover = hitTest(x, y)
      canvas!.style.cursor = hover ? "pointer" : "default"
      showTooltip(hover, x, y)
      dirty = true
    }

    function onPointerLeave() {
      hover = null
      setTooltip(null)
      dirty = true
    }

    function onClick(event: MouseEvent) {
      const [x, y] = canvasPoint(event as unknown as PointerEvent)
      const hit = hitTest(x, y)
      if (!hit) return
      if (hit.type === "node") {
        filter = filter === hit.code ? "" : hit.code
        setFilterCode(filter)
        rebuildDisplay()
      } else {
        pinnedEdge = pinnedEdge === hit.key ? "" : hit.key
        drawBase()
        dirty = true
      }
    }

    const observer =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            window.cancelAnimationFrame(frameId)
            frameId = window.requestAnimationFrame(resize)
          })
        : null
    observer?.observe(wrap)
    if (!observer) window.addEventListener("resize", resize)

    canvas.addEventListener("pointermove", onPointerMove)
    canvas.addEventListener("pointerleave", onPointerLeave)
    canvas.addEventListener("click", onClick)

    engineRef.current = {
      setTopN(value: number) {
        topLimit = value
        rebuildDisplay()
      },
      setPaused(value: boolean) {
        isPaused = value
        dirty = true
      },
      setFilter(code: string) {
        filter = code
        rebuildDisplay()
      },
      pinEdge(key: string | null) {
        pinnedEdge = key || ""
        drawBase()
        dirty = true
      },
    }

    resize()
    frameId = window.requestAnimationFrame(frame)

    return () => {
      window.cancelAnimationFrame(frameId)
      observer?.disconnect()
      if (!observer) window.removeEventListener("resize", resize)
      canvas.removeEventListener("pointermove", onPointerMove)
      canvas.removeEventListener("pointerleave", onPointerLeave)
      canvas.removeEventListener("click", onClick)
      engineRef.current = null
    }
    // topN and paused are read once per engine; controls update the engine through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flows, states])

  const routes = useMemo(() => {
    if (!flows) return []
    const nodeByCode = new Map(flows.nodes.map((node) => [node.code, node]))
    return (flows.edges || [])
      .slice(0, 16)
      .map((edge) => ({ edge, a: nodeByCode.get(edge.from), b: nodeByCode.get(edge.to) }))
      .filter((item) => item.a && item.b)
  }, [flows])

  const stats = flows
    ? [
        ["People", flows.totals.people],
        ["Stays", flows.totals.stays],
        ["Stints", flows.totals.stints],
        ["Recorded moves", flows.totals.moves],
        ["Centers drawn", flows.nodes.length],
      ]
    : []

  const handlePause = useCallback(() => {
    setPaused((value) => {
      const next = !value
      engineRef.current?.setPaused(next)
      return next
    })
  }, [])

  const handleTopChange = useCallback((values: number[]) => {
    const value = values[0] ?? 220
    setTopN(value)
    engineRef.current?.setTopN(value)
  }, [])

  const handleClearFilter = useCallback(() => {
    setFilterCode("")
    engineRef.current?.setFilter("")
  }, [])

  return (
    <section className="mx-auto max-w-[1180px]">
      <div className="page-head tracker-head !text-left">
        <div className="max-w-[760px]">
          <p className="kicker">Tracker</p>
          <h1 className="page-title !mx-0">Movement flows between detention centers.</h1>
          <p className="page-lede !mx-0">
            Recorded transfers aggregated across this release. Thickness, brightness, and current speed
            grow with the number of moves. A move is two consecutive stints inside one stay; separate stays
            are never joined, so a release gap never becomes a flow.
          </p>
        </div>
        <div className="tracker-stats">
          {stats.map(([label, value]) => (
            <div className="tracker-stat" key={label as string}>
              <strong>{Number(value).toLocaleString()}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>

      {error && !flows ? (
        <div className="tracker-map-wrap grid place-items-center">
          <p className="tracker-empty !relative">
            {error} Build it with <code>python -m website.offline.build_tracker</code> and upload the build
            to R2.
          </p>
        </div>
      ) : (
        <div className="tracker-body">
          <figure className="tracker-map-wrap" ref={wrapRef}>
            <canvas
              ref={canvasRef}
              id="tracker-canvas"
              className="tracker-canvas"
              aria-label="Map of aggregated detention center transfer flows in the lower 48 states"
            />
            {tooltip ? (
              <div
                className="tracker-tooltip"
                role="tooltip"
                style={{ left: `${tooltip.left}px`, top: `${tooltip.top}px` }}
              >
                {tooltip.content}
              </div>
            ) : null}
          </figure>
          <aside className="tracker-side">
            <div className="tracker-controls">
              <label htmlFor="tracker-top">
                Routes shown <output>{topN}</output>
              </label>
              <Slider
                id="tracker-top"
                min={40}
                max={500}
                step={20}
                value={[topN]}
                onValueChange={handleTopChange}
                aria-label="Routes shown"
              />
              <Button type="button" variant="outline" onClick={handlePause}>
                {paused ? "Play flow" : "Pause flow"}
              </Button>
              {filterCode ? (
                <Button type="button" variant="outline" onClick={handleClearFilter}>
                  Show all routes
                </Button>
              ) : null}
            </div>
            <ul className="tracker-legend">
              <li>
                <span className="legend-dot" aria-hidden="true" />
                Center sized by people recorded there
              </li>
              <li>
                <span className="legend-arc" aria-hidden="true" />
                Thicker, faster current = more recorded moves
              </li>
              <li>Click a center to show only its routes</li>
            </ul>
            <h2 className="tracker-side-title">Busiest routes</h2>
            <ol className="tracker-routes">
              {routes.map(({ edge, a, b }) => {
                const key = `${edge.from}>${edge.to}`
                return (
                  <li className="tracker-route" key={key}>
                    <button
                      type="button"
                      title={`${a!.name} → ${b!.name}: ${edge.moves.toLocaleString()} recorded moves`}
                      onMouseEnter={() => engineRef.current?.pinEdge(key)}
                      onMouseLeave={() => engineRef.current?.pinEdge(null)}
                      onFocus={() => engineRef.current?.pinEdge(key)}
                      onBlur={() => engineRef.current?.pinEdge(null)}
                    >
                      <span className="route-name">
                        {a!.name} → {b!.name}
                      </span>
                      <span className="route-count">{edge.moves.toLocaleString()}</span>
                    </button>
                  </li>
                )
              })}
            </ol>
            <p className="lookup-hint tracker-note">{note}</p>
          </aside>
        </div>
      )}
    </section>
  )
}

import { useEffect, useRef, useState } from "react"
import { useAppData } from "@/context/AppData"

export function LineCounter({ inline = false }: { inline?: boolean }) {
  const { stats } = useAppData()
  const lines = Number(stats?.lines || 0)
  const shown = lines.toLocaleString()
  const previous = useRef<number | null>(null)
  const [flipping, setFlipping] = useState(false)

  useEffect(() => {
    if (stats == null) return
    if (previous.current !== null && previous.current !== lines) {
      const reduced =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      if (!reduced) {
        setFlipping(true)
        const timer = window.setTimeout(() => setFlipping(false), 430)
        previous.current = lines
        return () => window.clearTimeout(timer)
      }
    }
    previous.current = lines
  }, [lines, stats])

  if (stats == null) return null

  return (
    <div
      className={`line-counter${inline ? " line-counter-inline" : ""}${flipping ? " is-flipping" : ""}`}
      title="Detention rows returned by lookups on this site"
      aria-label={`${shown} detention lines pulled`}
    >
      <span className="line-counter-label">Lines pulled</span>
      <span className="line-counter-value">{shown}</span>
    </div>
  )
}

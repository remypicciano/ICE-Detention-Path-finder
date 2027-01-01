import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { fetchManifest, fetchStats } from "@/lib/api"
import type { Manifest, Stats } from "@/lib/types"

type AppDataValue = {
  manifest: Manifest | null
  manifestError: string | null
  loading: boolean
  stats: Stats | null
  setStats: (stats: Stats | null) => void
  refreshStats: () => Promise<void>
  retryManifest: () => void
}

const AppDataContext = createContext<AppDataValue | null>(null)

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [manifest, setManifest] = useState<Manifest | null>(null)
  const [manifestError, setManifestError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<Stats | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setManifestError(null)
    fetchManifest()
      .then((value) => {
        if (!active) return
        setManifest(value)
        setLoading(false)
      })
      .catch((error: Error) => {
        if (!active) return
        setManifestError(error.message)
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [attempt])

  const refreshStats = useCallback(async () => {
    try {
      setStats(await fetchStats())
    } catch {
      // The counter is optional.
    }
  }, [])

  useEffect(() => {
    void refreshStats()
  }, [refreshStats])

  const retryManifest = useCallback(() => setAttempt((value) => value + 1), [])

  const value = useMemo<AppDataValue>(
    () => ({ manifest, manifestError, loading, stats, setStats, refreshStats, retryManifest }),
    [manifest, manifestError, loading, stats, refreshStats, retryManifest],
  )

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
}

export function useAppData(): AppDataValue {
  const value = useContext(AppDataContext)
  if (!value) throw new Error("useAppData must be used inside AppDataProvider")
  return value
}

export function useManifest(): Manifest {
  const { manifest } = useAppData()
  if (!manifest) throw new Error("Manifest is not loaded yet")
  return manifest
}

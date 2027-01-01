import { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { centerCode } from "@/lib/format"
import type { FacilityDetail, SimpleCenter } from "@/lib/types"

let cachedDetail: Record<string, FacilityDetail> | null = null

async function loadFacilityDetail(): Promise<Record<string, FacilityDetail>> {
  if (cachedDetail) return cachedDetail
  try {
    const response = await fetch("/facility-detail.json", { credentials: "same-origin" })
    cachedDetail = response.ok ? ((await response.json()) as Record<string, FacilityDetail>) : {}
  } catch {
    cachedDetail = {}
  }
  return cachedDetail
}

type Props = {
  center: SimpleCenter | null
  number: number | null
  onOpenChange: (open: boolean) => void
}

export function CenterDialog({ center, number, onOpenChange }: Props) {
  const [detail, setDetail] = useState<FacilityDetail | null>(null)

  useEffect(() => {
    if (!center) {
      setDetail(null)
      return
    }
    let active = true
    void loadFacilityDetail().then((all) => {
      if (!active) return
      const code = (center.code || centerCode(center.name)).toUpperCase()
      setDetail(all[code] || null)
    })
    return () => {
      active = false
    }
  }, [center])

  const rows: [string, string][] = []
  if (center) {
    rows.push(["Status", center.currentlyThere ? "Currently there (no book-out)" : "Released"])
    rows.push(["Detention center", center.name])
    if (detail) {
      const optional: [string, string | undefined][] = [
        ["Code", detail.code],
        ["Address", detail.addressFull || detail.address],
        ["City", detail.city],
        ["State", detail.state],
        ["ZIP", detail.zip],
        ["County", detail.county],
        ["Field office", detail.fieldOffice],
        ["Court", detail.courtDistrict],
        ["Court circuit", detail.courtCircuit],
        ["Metro area", detail.cbsa],
        [
          "Coordinates",
          typeof detail.lat === "number" && typeof detail.lng === "number"
            ? `${detail.lat}, ${detail.lng}`
            : undefined,
        ],
      ]
      for (const [label, value] of optional) {
        if (value != null && value !== "") rows.push([label, String(value)])
      }
    }
  }

  return (
    <Dialog open={Boolean(center)} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(480px,94vw)] p-6">
        <DialogHeader>
          <DialogTitle className="text-[22px] leading-tight">
            {number != null ? `${number}. ` : ""}
            {center?.name || "Detention center"}
          </DialogTitle>
          <DialogDescription className="sr-only">Recorded details for this detention center</DialogDescription>
        </DialogHeader>
        <dl className={`center-panel-dl${center?.currentlyThere ? " text-brand" : ""}`}>
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  )
}

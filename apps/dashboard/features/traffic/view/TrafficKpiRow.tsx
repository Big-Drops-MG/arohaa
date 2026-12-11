"use client"

import {
  Eye,
  LogOut,
  MousePointerClick,
  UsersRound,
  type LucideIcon,
} from "lucide-react"
import type {
  TrafficKpi,
  TrafficKpiMetricId,
} from "@/features/traffic/model/traffic"
import {
  V2KpiCard,
  type V2KpiIconTone,
} from "@/features/overview/view/V2KpiCard"

type TrafficKpiRowProps = {
  kpis: TrafficKpi[]
  activeKpiId: TrafficKpiMetricId
  onKpiSelect: (id: TrafficKpiMetricId) => void
}

const TRAFFIC_KPI_ICON_META: Partial<
  Record<TrafficKpiMetricId, { icon: LucideIcon; tone: V2KpiIconTone }>
> = {
  visitors: { icon: UsersRound, tone: "blue" },
  sessions: { icon: MousePointerClick, tone: "purple" },
  "page-views": { icon: Eye, tone: "teal" },
  "bounce-rate": { icon: LogOut, tone: "amber" },
}

export function TrafficKpiRow({
  kpis,
  activeKpiId,
  onKpiSelect,
}: TrafficKpiRowProps) {
  return (
    <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-2 lg:grid-cols-5">
      {kpis.map((kpi) => {
        const meta = TRAFFIC_KPI_ICON_META[kpi.id]
        const isLiveCard = kpi.id === "active-users"

        return (
          <V2KpiCard
            key={kpi.id}
            label={kpi.label}
            value={kpi.value}
            icon={meta?.icon}
            iconTone={meta?.tone}
            change={kpi.change}
            changeVariant={kpi.changeVariant}
            active={kpi.id === activeKpiId}
            onClick={() => onKpiSelect(kpi.id)}
            footer={
              isLiveCard ? (
                <div className="flex items-center gap-[6px]">
                  <span
                    className="size-[7px] shrink-0 rounded-full bg-[#15803d]"
                    aria-hidden
                  />
                  <span className="text-[12px] leading-[20px] font-medium text-[#15803d]">
                    Live activity
                  </span>
                </div>
              ) : undefined
            }
          />
        )
      })}
    </div>
  )
}

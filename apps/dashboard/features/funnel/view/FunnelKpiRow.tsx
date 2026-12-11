"use client"

import {
  FileInput,
  MousePointerClick,
  Send,
  UsersRound,
  type LucideIcon,
} from "lucide-react"
import type {
  FunnelKpiMetricId,
  FunnelMetricKpi,
} from "@/features/funnel/model/funnel"
import {
  V2KpiCard,
  type V2KpiIconTone,
} from "@/features/overview/view/V2KpiCard"

type FunnelKpiRowProps = {
  metrics: FunnelMetricKpi[]
  activeKpiId: FunnelKpiMetricId
  onKpiSelect: (id: FunnelKpiMetricId) => void
}

const FUNNEL_KPI_ICON_META: Record<
  FunnelKpiMetricId,
  { icon: LucideIcon; tone: V2KpiIconTone }
> = {
  "landing-page-visits": { icon: UsersRound, tone: "blue" },
  interactions: { icon: MousePointerClick, tone: "purple" },
  "form-started": { icon: FileInput, tone: "teal" },
  "form-submitted": { icon: Send, tone: "amber" },
}

export function FunnelKpiRow({
  metrics,
  activeKpiId,
  onKpiSelect,
}: FunnelKpiRowProps) {
  return (
    <div
      className={
        metrics.length <= 3
          ? "grid grid-cols-1 gap-[10px] sm:grid-cols-3"
          : "grid grid-cols-1 gap-[10px] sm:grid-cols-2 lg:grid-cols-4"
      }
    >
      {metrics.map((metric) => {
        const meta = FUNNEL_KPI_ICON_META[metric.id]
        return (
          <V2KpiCard
            key={metric.id}
            label={metric.label}
            value={metric.value}
            icon={meta.icon}
            iconTone={meta.tone}
            change={metric.change}
            changeVariant={metric.changeVariant}
            active={metric.id === activeKpiId}
            onClick={() => onKpiSelect(metric.id)}
          />
        )
      })}
    </div>
  )
}

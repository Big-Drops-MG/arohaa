"use client"

import {
  FileInput,
  Phone,
  Send,
  Target,
  Zap,
  type LucideIcon,
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import type {
  EventTrackingKpi,
  EventTrackingMetricId,
} from "@/features/event-tracking/model/event-tracking"
import {
  overviewStaggerContainer,
  overviewStaggerItem,
} from "@/features/overview/view/overview-motion"
import {
  V2KpiCard,
  type V2KpiIconTone,
} from "@/features/overview/view/V2KpiCard"

type EventTrackingKpiRowProps = {
  kpis: EventTrackingKpi[]
  activeKpiId: EventTrackingMetricId
  onKpiSelect: (id: EventTrackingMetricId) => void
}

const EVENT_KPI_ICON_META: Record<
  EventTrackingMetricId,
  { icon: LucideIcon; tone: V2KpiIconTone }
> = {
  "total-events": { icon: Zap, tone: "blue" },
  "call-clicks": { icon: Phone, tone: "purple" },
  "form-started": { icon: FileInput, tone: "sky" },
  "form-submitted": { icon: Send, tone: "teal" },
  "success-rate": { icon: Target, tone: "amber" },
}

function gridClassName(count: number): string {
  if (count <= 4) {
    return "grid grid-cols-1 gap-[10px] sm:grid-cols-2 xl:grid-cols-4"
  }
  return "grid grid-cols-1 gap-[10px] sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
}

export function EventTrackingKpiRow({
  kpis,
  activeKpiId,
  onKpiSelect,
}: EventTrackingKpiRowProps) {
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      variants={overviewStaggerContainer}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      className={gridClassName(kpis.length)}
    >
      {kpis.map((kpi) => {
        const meta = EVENT_KPI_ICON_META[kpi.id]
        const kpiWithChange = kpi as EventTrackingKpi & {
          change?: string
          changeVariant?: "positive" | "negative" | "neutral"
        }

        return (
          <motion.div
            key={kpi.id}
            variants={overviewStaggerItem}
            className="flex"
          >
            <V2KpiCard
              label={kpi.label}
              value={kpi.value}
              icon={meta?.icon}
              iconTone={meta?.tone}
              change={kpiWithChange.change}
              changeVariant={kpiWithChange.changeVariant}
              active={kpi.id === activeKpiId}
              onClick={() => onKpiSelect(kpi.id)}
              className="w-full"
            />
          </motion.div>
        )
      })}
    </motion.div>
  )
}

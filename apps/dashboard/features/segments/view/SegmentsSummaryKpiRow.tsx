"use client"

import {
  CalendarCheck,
  Clock3,
  MapPin,
  Monitor,
  Target,
  type LucideIcon,
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import type { SegmentsSummaryKpi } from "@/features/segments/model/segments"
import {
  overviewStaggerContainer,
  overviewStaggerItem,
} from "@/features/overview/view/overview-motion"
import {
  V2KpiCard,
  type V2KpiIconTone,
} from "@/features/overview/view/V2KpiCard"

type SegmentsSummaryKpiRowProps = {
  kpis: SegmentsSummaryKpi[]
  activeKpiId: string
  onKpiSelect: (id: string) => void
}

function metaForLabel(label: string): {
  icon: LucideIcon
  tone: V2KpiIconTone
} {
  const lower = label.toLowerCase()
  if (lower.includes("region") || lower.includes("city")) {
    return { icon: MapPin, tone: "blue" }
  }
  if (lower.includes("device")) {
    return { icon: Monitor, tone: "purple" }
  }
  if (lower.includes("day")) {
    return { icon: CalendarCheck, tone: "teal" }
  }
  if (lower.includes("time")) {
    return { icon: Clock3, tone: "amber" }
  }
  return { icon: Target, tone: "sky" }
}

export function SegmentsSummaryKpiRow({
  kpis,
  activeKpiId,
  onKpiSelect,
}: SegmentsSummaryKpiRowProps) {
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      variants={overviewStaggerContainer}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      className={
        kpis.length <= 4
          ? "grid grid-cols-1 gap-[10px] sm:grid-cols-2 xl:grid-cols-4"
          : "grid grid-cols-1 gap-[10px] sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
      }
    >
      {kpis.map((kpi) => {
        const meta = metaForLabel(kpi.label)
        return (
          <motion.div
            key={kpi.label}
            variants={overviewStaggerItem}
            className="flex"
          >
            <V2KpiCard
              label={kpi.label}
              value={kpi.value}
              icon={meta.icon}
              iconTone={meta.tone}
              active={kpi.label === activeKpiId}
              onClick={() => onKpiSelect(kpi.label)}
              className="min-h-[115px] w-full"
            />
          </motion.div>
        )
      })}
    </motion.div>
  )
}

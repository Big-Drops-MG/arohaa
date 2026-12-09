"use client"

import {
  Eye,
  LogOut,
  MousePointerClick,
  Send,
  Target,
  UsersRound,
  type LucideIcon,
} from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import type {
  OverviewKpi,
  OverviewKpiMetricId,
} from "@/features/overview/model/overview"
import {
  overviewStaggerContainer,
  overviewStaggerItem,
} from "@/features/overview/view/overview-motion"
import {
  V2KpiCard,
  type V2KpiIconTone,
} from "@/features/overview/view/V2KpiCard"

type OverviewKpiRowProps = {
  kpis: OverviewKpi[]
  activeKpiId: OverviewKpiMetricId
  onKpiSelect: (id: OverviewKpiMetricId) => void
}

const KPI_ICON_META: Record<
  OverviewKpiMetricId,
  { icon: LucideIcon; tone: V2KpiIconTone }
> = {
  visitors: { icon: UsersRound, tone: "blue" },
  sessions: { icon: MousePointerClick, tone: "purple" },
  "page-views": { icon: Eye, tone: "teal" },
  "form-submitted": { icon: Send, tone: "amber" },
  fsr: { icon: Target, tone: "sky" },
  "bounce-rate": { icon: LogOut, tone: "violet" },
}

export function OverviewKpiRow({
  kpis,
  activeKpiId,
  onKpiSelect,
}: OverviewKpiRowProps) {
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      variants={overviewStaggerContainer}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      className="grid grid-cols-2 gap-[10px] md:grid-cols-3 xl:grid-cols-6"
    >
      {kpis.map((kpi) => {
        const meta = KPI_ICON_META[kpi.id]
        return (
          <motion.div
            key={kpi.id}
            variants={overviewStaggerItem}
            className="flex"
          >
            <V2KpiCard
              label={kpi.label}
              value={kpi.value}
              icon={meta.icon}
              iconTone={meta.tone}
              change={kpi.change}
              changeVariant={kpi.changeVariant}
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

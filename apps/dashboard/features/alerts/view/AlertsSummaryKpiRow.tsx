"use client"

import { useMemo } from "react"
import { AlertTriangle, Bell, CircleAlert } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { countAlertsBySeverity } from "@/features/alerts/utils/alert-severity-filter"
import type { OverviewAlert } from "@/features/overview/model/overview"
import {
  overviewStaggerContainer,
  overviewStaggerItem,
} from "@/features/overview/view/overview-motion"
import { V2KpiCard } from "@/features/overview/view/V2KpiCard"

type AlertsSummaryKpiRowProps = {
  items: OverviewAlert[]
}

export function AlertsSummaryKpiRow({ items }: AlertsSummaryKpiRowProps) {
  const reduceMotion = useReducedMotion()
  const counts = useMemo(() => countAlertsBySeverity(items), [items])

  const cards = [
    {
      id: "error",
      label: "Errors",
      value: counts.error.toLocaleString("en-US"),
      icon: CircleAlert,
      iconClass: "text-[#dc2626]",
    },
    {
      id: "warning",
      label: "Warnings",
      value: counts.warning.toLocaleString("en-US"),
      icon: AlertTriangle,
      iconClass: "text-[#ea580c]",
    },
    {
      id: "alert",
      label: "Alerts",
      value: counts.alert.toLocaleString("en-US"),
      icon: Bell,
      iconClass: "text-[#3b82f6]",
    },
  ] as const

  return (
    <motion.div
      variants={overviewStaggerContainer}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      className="grid grid-cols-1 gap-[10px] sm:grid-cols-3"
    >
      {cards.map((card) => (
        <motion.div
          key={card.id}
          variants={overviewStaggerItem}
          className="flex"
        >
          <V2KpiCard
            label={card.label}
            value={card.value}
            icon={card.icon}
            bareIconClassName={card.iconClass}
            className="min-h-[115px] w-full"
          />
        </motion.div>
      ))}
    </motion.div>
  )
}

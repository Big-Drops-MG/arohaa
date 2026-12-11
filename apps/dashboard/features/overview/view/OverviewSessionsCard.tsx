"use client"

import { motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"
import { Card, CardContent } from "@workspace/ui/components/card"
import type { OverviewTrafficStat } from "@/features/overview/model/overview"
import {
  v2CardShellClassName,
  v2SectionHeadingClassName,
} from "@/features/overview/view/overview-card-density"
import { overviewCardPointerFocusResetClassName } from "@/features/overview/view/overview-focus-styles"
import { overviewScaleIn } from "@/features/overview/view/overview-motion"
import { parseTrafficNumericValue } from "@/features/traffic/utils/sort-traffic-table-rows"

type OverviewSessionsCardProps = {
  stats: OverviewTrafficStat[]
  totalSessions: string
}

export function OverviewSessionsCard({
  stats,
  totalSessions,
}: OverviewSessionsCardProps) {
  const reduceMotion = useReducedMotion()

  const uniqueVisitorsStat =
    stats.find((s) => s.label.toLowerCase().includes("visitor")) ?? stats[0]
  const avgDurationStat =
    stats.find((s) => s.label.toLowerCase().includes("duration")) ?? stats[1]

  const uniqueVisitorsValue = uniqueVisitorsStat?.value ?? "0"
  const avgDurationValue = avgDurationStat?.value ?? "-"

  const visitorsCount = parseTrafficNumericValue(uniqueVisitorsValue)
  const sessionsCount = parseTrafficNumericValue(totalSessions)
  const rawRatio =
    sessionsCount > 0
      ? Math.min(1, Math.max(0.08, visitorsCount / sessionsCount))
      : visitorsCount > 0
        ? 0.78
        : 0

  // Semi-circle arc path from (15, 90) to (175, 90) with radius 80 -> length = pi * 80
  const radius = 80
  const arcLength = Math.PI * radius
  const dashOffset = arcLength * (1 - rawRatio)

  return (
    <motion.div
      variants={overviewScaleIn}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      className="h-full min-h-0"
    >
      <Card
        className={cn(
          overviewCardPointerFocusResetClassName,
          v2CardShellClassName,
          "flex h-full flex-col justify-between px-[22px] py-[25px]"
        )}
      >
        <p className={v2SectionHeadingClassName}>Sessions</p>

        <CardContent className="flex flex-col items-center gap-[22px] p-0 pt-5">
          <div className="relative h-[96px] w-[190px]">
            <svg
              viewBox="0 0 190 98"
              className="h-full w-full overflow-visible"
              aria-hidden
            >
              <path
                d="M 15 90 A 80 80 0 0 1 175 90"
                fill="none"
                stroke="#e5e7eb"
                strokeWidth="8"
                strokeLinecap="round"
              />
              {rawRatio > 0 ? (
                <path
                  d="M 15 90 A 80 80 0 0 1 175 90"
                  fill="none"
                  stroke="#15803d"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={arcLength}
                  strokeDashoffset={dashOffset}
                />
              ) : null}
            </svg>
            <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-[6px] text-center">
              <p className="font-heading text-[22px] leading-none font-bold text-[#111827] tabular-nums">
                {uniqueVisitorsValue}
              </p>
              <p className="text-[12px] leading-normal font-normal text-[#4b5563]">
                {uniqueVisitorsStat?.label ?? "Unique Visitors"}
              </p>
            </div>
          </div>

          <div className="h-px w-full bg-[#dde1e6]" />

          <div className="flex w-full flex-col gap-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] leading-normal font-medium text-[#4b5563]">
                Total Sessions
              </span>
              <span className="text-[13px] leading-none font-semibold text-[#111827] tabular-nums">
                {totalSessions}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] leading-normal font-medium text-[#4b5563]">
                {avgDurationStat?.label ?? "Avg Session Duration"}
              </span>
              <span className="text-[13px] leading-none font-semibold text-[#111827] tabular-nums">
                {avgDurationValue}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  )
}

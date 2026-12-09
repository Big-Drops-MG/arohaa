"use client"

import { useMemo } from "react"
import { motion, useReducedMotion } from "motion/react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { cn } from "@workspace/ui/lib/utils"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import type {
  EventTrackingKpiSegment,
  EventTrackingSubmissionRow,
} from "@/features/event-tracking/model/event-tracking"
import { eventTrackingDetailCardShellClassName } from "@/features/event-tracking/view/event-tracking-card-layout"
import {
  conversionSubmitLabel,
  type OverviewLandingFormType,
} from "@/features/overview/model/overview"
import {
  v2CardHeaderClassName,
  v2CardShellClassName,
  v2SectionHeadingClassName,
} from "@/features/overview/view/overview-card-density"
import {
  overviewCardPointerFocusResetClassName,
  overviewRechartsPointerFocusResetClassName,
} from "@/features/overview/view/overview-focus-styles"
import { overviewScaleIn } from "@/features/overview/view/overview-motion"
import { parseTrafficNumericValue } from "@/features/traffic/utils/sort-traffic-table-rows"
import { TrafficExpandableCard } from "@/features/traffic/view/TrafficExpandableCard"

type EventActivityOverTimeCardProps = {
  formType: OverviewLandingFormType
  rows: EventTrackingSubmissionRow[]
  segments: EventTrackingKpiSegment[]
  emptyMessage?: string
  expandable?: boolean
}

type ActivityPoint = {
  date: string
  submitted: number
  callClicks: number
}

function primarySeriesLabel(formType: OverviewLandingFormType): string {
  if (formType === "zip") return "Zip Submitted"
  if (formType === "none") return "Service Clicks"
  return conversionSubmitLabel(formType)
}

function EventActivityChartBody({
  chartData,
  primaryLabel,
  emptyMessage,
  heightClassName = "h-[245px]",
}: {
  chartData: ActivityPoint[]
  primaryLabel: string
  emptyMessage: string
  heightClassName?: string
}) {
  const hasAnyValues = chartData.some(
    (point) => point.submitted > 0 || point.callClicks > 0
  )

  if (chartData.length === 0 || !hasAnyValues) {
    return (
      <p className="flex flex-1 items-center justify-center py-12 text-sm text-[#4b5563]">
        {emptyMessage}
      </p>
    )
  }

  return (
    <div className="flex flex-1 flex-col justify-between gap-[18px]">
      <div className={cn("w-full min-w-0", heightClassName)}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 10, right: 8, left: -12, bottom: 0 }}
            barGap={6}
            barCategoryGap="24%"
          >
            <CartesianGrid
              stroke="#e5e7eb"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: "#6b7280" }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#6b7280" }}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
            />
            <Tooltip
              contentStyle={{
                borderRadius: 10,
                border: "1px solid #dde1e6",
                fontSize: 12,
                boxShadow: "0 4px 12px rgba(0, 0, 0, 0.08)",
              }}
              cursor={{ fill: "#f2f5fa" }}
            />
            <Bar
              dataKey="submitted"
              name={primaryLabel}
              fill="#3b82f6"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
            <Bar
              dataKey="callClicks"
              name="Call Clicks"
              fill="#93c5fd"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-[20px]">
        <div className="flex items-center gap-[6px]">
          <span
            className="size-[10px] shrink-0 rounded-[2px] bg-[#3b82f6]"
            aria-hidden
          />
          <span className="text-[12px] leading-[18px] font-normal text-[#4b5563]">
            {primaryLabel}
          </span>
        </div>
        <div className="flex items-center gap-[6px]">
          <span
            className="size-[10px] shrink-0 rounded-[2px] bg-[#93c5fd]"
            aria-hidden
          />
          <span className="text-[12px] leading-[18px] font-normal text-[#4b5563]">
            Call Clicks
          </span>
        </div>
      </div>
    </div>
  )
}

export function EventActivityOverTimeCard({
  formType,
  rows,
  segments,
  emptyMessage = "No event activity for this period.",
  expandable = false,
}: EventActivityOverTimeCardProps) {
  const reduceMotion = useReducedMotion()
  const primaryLabel = primarySeriesLabel(formType)

  const chartData = useMemo<ActivityPoint[]>(() => {
    if (rows.length > 0) {
      return rows.map((row) => ({
        date: row.date,
        submitted: parseTrafficNumericValue(row.formSubmitted),
        callClicks: parseTrafficNumericValue(
          (row as EventTrackingSubmissionRow & { callClicks?: string })
            .callClicks
        ),
      }))
    }

    // Fallback summary bar when period totals exist without daily rows
    const submittedSegment = segments.find(
      (s) => s.id === "zip-submit" || s.id === "form-submitted"
    )
    const callClicksSegment = segments.find((s) => s.id === "call-clicks")
    const submittedTotal = submittedSegment?.value ?? 0
    const callTotal = callClicksSegment?.value ?? 0

    if (submittedTotal > 0 || callTotal > 0) {
      return [
        {
          date: "Period Total",
          submitted: submittedTotal,
          callClicks: callTotal,
        },
      ]
    }
    return []
  }, [rows, segments])

  const body = (
    <motion.div
      variants={overviewScaleIn}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      className="h-full"
    >
      <Card
        className={cn(
          overviewCardPointerFocusResetClassName,
          overviewRechartsPointerFocusResetClassName,
          v2CardShellClassName,
          eventTrackingDetailCardShellClassName,
          "h-full"
        )}
      >
        <CardHeader className={v2CardHeaderClassName}>
          <CardTitle className={v2SectionHeadingClassName}>
            Event Activity Over Time
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col px-[22px] py-[25px]">
          <EventActivityChartBody
            chartData={chartData}
            primaryLabel={primaryLabel}
            emptyMessage={emptyMessage}
          />
        </CardContent>
      </Card>
    </motion.div>
  )

  if (!expandable) return body

  return (
    <TrafficExpandableCard
      title="Event Activity Over Time"
      dialogClassName="max-w-4xl"
      expandedContent={
        <div className="p-6">
          <EventActivityChartBody
            chartData={chartData}
            primaryLabel={primaryLabel}
            emptyMessage={emptyMessage}
            heightClassName="h-[360px]"
          />
        </div>
      }
    >
      {body}
    </TrafficExpandableCard>
  )
}

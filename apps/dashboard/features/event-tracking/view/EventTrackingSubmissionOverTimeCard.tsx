"use client"

import { motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import type { EventTrackingSubmissionRow } from "@/features/event-tracking/model/event-tracking"
import {
  eventTrackingSubmissionColumnLabels,
  eventTrackingSubmissionOverTimeTitle,
} from "@/features/event-tracking/utils/event-tracking-segment-labels"
import type { OverviewLandingFormType } from "@/features/overview/model/overview"
import {
  v2CardHeaderClassName,
  v2CardShellClassName,
  v2SectionHeadingClassName,
  v2TableBodyCellClassName,
  v2TableBodyRowClassName,
  v2TableHeaderCellClassName,
  v2TableHeaderRowClassName,
} from "@/features/overview/view/overview-card-density"
import { overviewCardPointerFocusResetClassName } from "@/features/overview/view/overview-focus-styles"
import { overviewScaleIn } from "@/features/overview/view/overview-motion"
import { TrafficExpandableCard } from "@/features/traffic/view/TrafficExpandableCard"
import {
  eventTrackingDetailCardContentClassName,
  eventTrackingDetailCardShellClassName,
} from "@/features/event-tracking/view/event-tracking-card-layout"

type EventTrackingSubmissionOverTimeCardProps = {
  formType: OverviewLandingFormType
  rows: EventTrackingSubmissionRow[]
  emptyMessage?: string
  expandable?: boolean
  previewRowLimit?: number
}

function EventTrackingSubmissionTable({
  formType,
  rows,
  emptyMessage,
}: {
  formType: OverviewLandingFormType
  rows: EventTrackingSubmissionRow[]
  emptyMessage: string
}) {
  const columns = eventTrackingSubmissionColumnLabels(formType)

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[280px] border-collapse text-[14px]">
        <thead>
          <tr className={v2TableHeaderRowClassName}>
            <th
              scope="col"
              className={cn(v2TableHeaderCellClassName, "text-left")}
            >
              Date
            </th>
            <th
              scope="col"
              className={cn(v2TableHeaderCellClassName, "text-right")}
            >
              {columns.formSubmitted}
            </th>
            <th
              scope="col"
              className={cn(v2TableHeaderCellClassName, "text-right")}
            >
              {columns.share}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={3}
                className="px-[22px] py-8 text-center text-sm text-[#4b5563]"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.date} className={v2TableBodyRowClassName}>
                <td className={cn(v2TableBodyCellClassName, "text-left")}>
                  {row.date}
                </td>
                <td
                  className={cn(
                    v2TableBodyCellClassName,
                    "text-right tabular-nums"
                  )}
                >
                  {row.formSubmitted}
                </td>
                <td
                  className={cn(
                    v2TableBodyCellClassName,
                    "text-right tabular-nums"
                  )}
                >
                  {row.share ?? "—"}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

function EventTrackingSubmissionOverTimeCardBody({
  formType,
  rows,
  emptyMessage = "No submission data for this period.",
}: EventTrackingSubmissionOverTimeCardProps) {
  const reduceMotion = useReducedMotion()
  const title = eventTrackingSubmissionOverTimeTitle(formType)

  return (
    <motion.div
      variants={overviewScaleIn}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      className="h-full"
    >
      <Card
        className={cn(
          overviewCardPointerFocusResetClassName,
          v2CardShellClassName,
          eventTrackingDetailCardShellClassName,
          "h-full"
        )}
      >
        <CardHeader className={cn(v2CardHeaderClassName, "border-b-0")}>
          <CardTitle className={v2SectionHeadingClassName}>{title}</CardTitle>
        </CardHeader>
        <CardContent className={eventTrackingDetailCardContentClassName}>
          <EventTrackingSubmissionTable
            formType={formType}
            rows={rows}
            emptyMessage={emptyMessage}
          />
        </CardContent>
      </Card>
    </motion.div>
  )
}

export function EventTrackingSubmissionOverTimeCard({
  formType,
  rows,
  emptyMessage = "No submission data for this period.",
  expandable = false,
  previewRowLimit,
}: EventTrackingSubmissionOverTimeCardProps) {
  const title = eventTrackingSubmissionOverTimeTitle(formType)
  const previewRows =
    previewRowLimit != null ? rows.slice(0, previewRowLimit) : rows

  const body = (
    <EventTrackingSubmissionOverTimeCardBody
      formType={formType}
      rows={previewRows}
      emptyMessage={emptyMessage}
    />
  )

  if (!expandable) {
    return body
  }

  return (
    <TrafficExpandableCard
      title={title}
      dialogClassName="max-w-3xl"
      expandedContent={
        <EventTrackingSubmissionTable
          formType={formType}
          rows={rows}
          emptyMessage={emptyMessage}
        />
      }
    >
      {body}
    </TrafficExpandableCard>
  )
}

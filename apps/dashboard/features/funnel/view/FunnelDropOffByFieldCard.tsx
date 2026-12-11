"use client"

import { motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import type { FunnelFieldDropOff } from "@/features/funnel/model/funnel"
import { parseTrafficNumericValue } from "@/features/traffic/utils/sort-traffic-table-rows"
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
import {
  trafficBreakdownCardContentClassName,
  trafficBreakdownCardShellClassName,
} from "@/features/traffic/view/traffic-card-layout"

type FunnelDropOffByFieldCardProps = {
  fields: FunnelFieldDropOff[]
  emptyMessage?: string
}

export function FunnelDropOffByFieldCard({
  fields,
  emptyMessage = "No drop-off data for this period.",
}: FunnelDropOffByFieldCardProps) {
  const reduceMotion = useReducedMotion()

  const rows = [...fields].sort(
    (a, b) =>
      parseTrafficNumericValue(b.dropOffs) -
      parseTrafficNumericValue(a.dropOffs)
  )

  return (
    <motion.div
      variants={overviewScaleIn}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
    >
      <Card
        className={cn(
          overviewCardPointerFocusResetClassName,
          v2CardShellClassName,
          trafficBreakdownCardShellClassName
        )}
      >
        <CardHeader className={cn(v2CardHeaderClassName, "border-b-0")}>
          <CardTitle className={v2SectionHeadingClassName}>
            Form Drop-Off by Field
          </CardTitle>
        </CardHeader>
        <CardContent className={trafficBreakdownCardContentClassName}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[280px] border-collapse text-[14px]">
              <thead>
                <tr className={v2TableHeaderRowClassName}>
                  <th
                    scope="col"
                    className={cn(v2TableHeaderCellClassName, "text-left")}
                  >
                    Field Name
                  </th>
                  <th
                    scope="col"
                    className={cn(v2TableHeaderCellClassName, "text-right")}
                  >
                    Drop-offs
                  </th>
                  <th
                    scope="col"
                    className={cn(v2TableHeaderCellClassName, "text-right")}
                  >
                    % Drop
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
                    <tr key={row.fieldName} className={v2TableBodyRowClassName}>
                      <td className={cn(v2TableBodyCellClassName, "text-left")}>
                        {row.fieldName}
                      </td>
                      <td
                        className={cn(
                          v2TableBodyCellClassName,
                          "text-right tabular-nums"
                        )}
                      >
                        {row.dropOffs}
                      </td>
                      <td
                        className={cn(
                          v2TableBodyCellClassName,
                          "text-right tabular-nums"
                        )}
                      >
                        {row.dropPercent}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  )
}

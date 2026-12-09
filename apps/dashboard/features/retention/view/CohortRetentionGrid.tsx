"use client"

import { useEffect, useMemo, useState } from "react"
import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"
import {
  v2TableBodyCellClassName,
  v2TableBodyRowClassName,
  v2TableHeaderCellClassName,
  v2TableHeaderRowClassName,
} from "@/features/overview/view/overview-card-density"
import {
  buildRetentionMatrix,
  type CohortRetentionRow,
} from "../utils/retention-matrix"

const PAGE_SIZE = 15

type Props = {
  data: CohortRetentionRow[]
  maxWeeks?: number
}

export function CohortRetentionGrid({ data, maxWeeks = 8 }: Props) {
  const matrix = useMemo(
    () => buildRetentionMatrix(data, maxWeeks),
    [data, maxWeeks]
  )
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [data])

  const visibleRows = matrix.slice(0, visibleCount)
  const hasMore = visibleCount < matrix.length
  const remaining = Math.max(0, matrix.length - visibleCount)

  return (
    <div className="min-h-0 flex-1">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-[14px]">
          <thead>
            <tr className={v2TableHeaderRowClassName}>
              <th
                scope="col"
                className={cn(
                  v2TableHeaderCellClassName,
                  "text-left whitespace-nowrap"
                )}
              >
                Cohort
              </th>
              <th
                scope="col"
                className={cn(
                  v2TableHeaderCellClassName,
                  "text-left whitespace-nowrap"
                )}
              >
                Users
              </th>
              {Array.from({ length: maxWeeks + 1 }).map((_, i) => (
                <th
                  key={i}
                  scope="col"
                  className={cn(
                    v2TableHeaderCellClassName,
                    "px-2 text-center whitespace-nowrap"
                  )}
                >
                  Week {i}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr
                key={`${row.cohortWeek}-${row.channel || "all"}`}
                className={v2TableBodyRowClassName}
              >
                <td
                  className={cn(
                    v2TableBodyCellClassName,
                    "py-[12px] whitespace-nowrap"
                  )}
                >
                  <div>{row.cohortWeek}</div>
                  {row.channel !== undefined ? (
                    <div
                      className="mt-0.5 max-w-[140px] truncate text-xs font-normal text-[#4b5563]"
                      title={row.channel}
                    >
                      {row.channel}
                    </div>
                  ) : null}
                </td>
                <td
                  className={cn(
                    v2TableBodyCellClassName,
                    "py-[12px] tabular-nums"
                  )}
                >
                  {row.totalUsers.toLocaleString()}
                </td>
                {row.weeks.map((week) => {
                  if (week.activeUsers === null) {
                    return <td key={week.weekNumber} className="px-2 py-2" />
                  }

                  const isWeekZero = week.weekNumber === 0

                  return (
                    <td
                      key={week.weekNumber}
                      className="min-w-[78px] px-1.5 py-[10px]"
                    >
                      <div
                        className={cn(
                          "flex h-[34px] w-full cursor-default items-center justify-center rounded-[4px] px-[10px]",
                          isWeekZero ? "bg-[#3b82f6]" : "bg-[#e5e7eb]"
                        )}
                        title={`Week ${week.weekNumber}: ${week.activeUsers} users · ${week.retentionPercent.toFixed(1)}%`}
                      >
                        <span
                          className={cn(
                            "text-[13px] leading-none tabular-nums",
                            isWeekZero
                              ? "font-semibold text-white"
                              : "font-normal text-[#111827]"
                          )}
                        >
                          {week.retentionPercent.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>

        {matrix.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-muted-foreground sm:px-6">
            No retention data for this range yet.
          </div>
        ) : null}
      </div>

      {matrix.length > 0 ? (
        <div className="mt-3 flex flex-col items-center gap-2 border-t border-border pt-3">
          <p className="text-xs text-muted-foreground">
            Showing {visibleRows.length} of {matrix.length} cohorts
          </p>
          {hasMore ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-lg border-neutral-200 bg-white shadow-xs"
              onClick={() =>
                setVisibleCount((count) =>
                  Math.min(count + PAGE_SIZE, matrix.length)
                )
              }
            >
              Load more ({Math.min(PAGE_SIZE, remaining)} more)
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

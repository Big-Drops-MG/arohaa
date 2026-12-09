"use client"

import { useMemo } from "react"
import { motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  conversionRateLabel,
  type OverviewLandingFormType,
} from "@/features/overview/model/overview"
import {
  v2CardHeaderClassName,
  v2CardShellClassName,
  v2SectionHeadingClassName,
} from "@/features/overview/view/overview-card-density"
import { overviewCardPointerFocusResetClassName } from "@/features/overview/view/overview-focus-styles"
import { overviewScaleIn } from "@/features/overview/view/overview-motion"
import type { TrafficBreakdownTable } from "@/features/traffic/model/traffic"
import { parseTrafficNumericValue } from "@/features/traffic/utils/sort-traffic-table-rows"

type ExperimentsZsrChartCardProps = {
  formType: OverviewLandingFormType
  table: TrafficBreakdownTable
}

const BAR_COLORS = ["#3b82f6", "#93c5fd", "#bfdbfe", "#d1d5db"] as const

export function ExperimentsZsrChartCard({
  formType,
  table,
}: ExperimentsZsrChartCardProps) {
  const reduceMotion = useReducedMotion()
  const rateTitle = conversionRateLabel(formType)

  const { items, axisMax, ticks } = useMemo(() => {
    const parsed = table.rows.map((row, idx) => {
      const rateRaw = row.fsr ?? row.rate ?? "0%"
      const rate = parseTrafficNumericValue(rateRaw)
      return {
        label: row.variant ?? `Variant ${idx + 1}`,
        rateRaw,
        rate,
        color: BAR_COLORS[idx % BAR_COLORS.length]!,
      }
    })

    const maxRate = Math.max(...parsed.map((item) => item.rate), 0)
    const computedMax = maxRate <= 20 ? 20 : Math.ceil(maxRate / 10) * 10
    const step = computedMax / 4
    const tickValues = [0, step, step * 2, step * 3, computedMax].map((t) =>
      Number.isInteger(t) ? String(t) : t.toFixed(1)
    )

    return { items: parsed, axisMax: computedMax, ticks: tickValues }
  }, [table.rows])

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
          "flex h-full flex-col"
        )}
      >
        <CardHeader className={v2CardHeaderClassName}>
          <CardTitle className={v2SectionHeadingClassName}>
            {rateTitle} by Variant
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-center px-[25px] pt-[30px] pb-[20px]">
          {items.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#4b5563]">
              No variant data for this period.
            </p>
          ) : (
            <div className="flex flex-col gap-[12px]">
              <div className="flex items-stretch gap-[14px]">
                {/* Variant labels */}
                <div className="flex w-[72px] shrink-0 flex-col justify-between gap-[18px]">
                  {items.map((item) => (
                    <div
                      key={item.label}
                      className="flex h-[28px] items-center justify-end"
                    >
                      <span className="truncate text-[12px] leading-[18px] font-medium text-[#6b7280]">
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Horizontal bars + vertical gridlines */}
                <div className="relative flex min-w-0 flex-1 flex-col gap-[18px] pb-2">
                  <div
                    className="pointer-events-none absolute inset-0 grid grid-cols-4"
                    aria-hidden
                  >
                    {[0, 1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className="h-full border-l border-[#f3f4f6]"
                      />
                    ))}
                  </div>

                  {items.map((item) => {
                    const widthPct =
                      axisMax > 0
                        ? Math.min(
                            100,
                            Math.max(
                              item.rate > 0 ? 2 : 0.4,
                              (item.rate / axisMax) * 100
                            )
                          )
                        : 0
                    return (
                      <div
                        key={item.label}
                        className="relative z-10 flex h-[28px] w-full items-center overflow-hidden rounded-[3px] bg-[#f3f4f6]"
                        title={`${item.label}: ${item.rateRaw}`}
                      >
                        <div
                          className="h-full rounded-[3px] transition-[width] duration-300"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* X-axis scale */}
              <div className="flex items-center pl-[86px]">
                <div className="flex w-full justify-between text-[12px] leading-[18px] font-normal text-[#6b7280] tabular-nums">
                  {ticks.map((tick) => (
                    <span key={tick}>{tick}</span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  )
}

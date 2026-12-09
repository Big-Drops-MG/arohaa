"use client"

import { useMemo } from "react"
import { TrendingDown, TrendingUp } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"
import { Card, CardContent } from "@workspace/ui/components/card"
import {
  v2CardShellClassName,
  v2SectionHeadingClassName,
} from "@/features/overview/view/overview-card-density"
import { overviewCardPointerFocusResetClassName } from "@/features/overview/view/overview-focus-styles"
import { overviewScaleIn } from "@/features/overview/view/overview-motion"
import type {
  OverviewFunnelChangeVariant,
  OverviewFunnelStep,
} from "@/features/overview/model/overview"
import { parseTrafficNumericValue } from "@/features/traffic/utils/sort-traffic-table-rows"

type OverviewFunnelCardProps = {
  steps: OverviewFunnelStep[]
  conversionRate?: string
  conversionChange?: string
  conversionChangeVariant?: OverviewFunnelChangeVariant
  showConversionHeader?: boolean
}

const BARS_PER_STEP = 5
const MAX_BAR_HEIGHT = 210

function shortStepLabel(label: string): string {
  if (label === "Landing Page Visits") return "Page Visits"
  return label
}

export function OverviewFunnelCard({
  steps,
  conversionRate,
  conversionChange,
  conversionChangeVariant,
  showConversionHeader = true,
}: OverviewFunnelCardProps) {
  const reduceMotion = useReducedMotion()

  const { bars, stepPercents, computedRate } = useMemo(() => {
    if (steps.length === 0) {
      return { bars: [], stepPercents: [], computedRate: "0%" }
    }

    const counts = steps.map((s) => parseTrafficNumericValue(s.value))
    const base = counts[0] ?? 0
    const percents = counts.map((c, idx) => {
      if (base <= 0) return 0
      if (idx === 0) return 100
      return Math.min(100, Math.round((c / base) * 100))
    })

    const barItems: Array<{
      key: string
      heightPx: number
      isStepStart: boolean
      pctLabel?: string
    }> = []

    for (let s = 0; s < steps.length; s++) {
      const startPct = percents[s] ?? 0
      const endPct =
        s < steps.length - 1 ? (percents[s + 1] ?? startPct) : startPct

      for (let slot = 0; slot < BARS_PER_STEP; slot++) {
        const t = slot / BARS_PER_STEP
        const interpolatedPct = startPct + (endPct - startPct) * t
        const heightPx =
          base > 0
            ? Math.max(24, Math.round((interpolatedPct / 100) * MAX_BAR_HEIGHT))
            : 18

        barItems.push({
          key: `${s}-${slot}`,
          heightPx,
          isStepStart: slot === 0,
          pctLabel: slot === 0 ? `${startPct}%` : undefined,
        })
      }
    }

    const lastPct = percents[percents.length - 1] ?? 0
    return {
      bars: barItems,
      stepPercents: percents,
      computedRate: `${lastPct}%`,
    }
  }, [steps])

  const displayRate = conversionRate ?? computedRate
  const isNegative = conversionChangeVariant === "negative"
  const TrendIcon = isNegative ? TrendingDown : TrendingUp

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
          "flex h-full min-h-[400px] flex-col justify-between gap-[24px] px-[22px] py-[25px]"
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <p className={v2SectionHeadingClassName}>Funnel</p>

          {showConversionHeader ? (
            <div className="flex flex-col items-end gap-[6px]">
              <span className="text-[12px] leading-normal font-normal text-[#111827]">
                Conversion Rate
              </span>
              <div className="flex items-center gap-[8px]">
                <span className="font-heading text-[24px] leading-none font-bold text-[#111827] tabular-nums">
                  {displayRate}
                </span>
                {conversionChange ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-[3px] rounded-[20px] px-[6px] py-[2px] text-[12px] leading-[18px] font-medium tabular-nums",
                      isNegative
                        ? "bg-[#fee2e2] text-[#dc2626]"
                        : "bg-[#dcfce7] text-[#15803d]"
                    )}
                  >
                    <TrendIcon className="size-3 shrink-0" aria-hidden />
                    {conversionChange.replace(/^[+-]/, "")}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <CardContent className="flex min-h-0 flex-1 flex-col justify-end gap-[14px] p-0">
          {steps.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#4b5563]">
              No funnel data for this period.
            </p>
          ) : (
            <>
              <div className="relative flex h-[238px] items-end gap-[5px] pt-[24px]">
                {/* Dashed horizontal background lines */}
                <div
                  className="pointer-events-none absolute inset-x-0 top-[28px] bottom-0 flex flex-col justify-between"
                  aria-hidden
                >
                  {[0, 1, 2, 3].map((line) => (
                    <div
                      key={line}
                      className="w-full border-t border-dashed border-[#e5e7eb]"
                    />
                  ))}
                </div>

                {bars.map((bar) => (
                  <div
                    key={bar.key}
                    className="relative z-10 flex flex-1 flex-col items-center justify-end"
                  >
                    {bar.pctLabel !== undefined ? (
                      <span
                        className="mb-[6px] text-[12px] leading-none font-semibold text-[#111827] tabular-nums"
                        aria-hidden
                      >
                        {bar.pctLabel}
                      </span>
                    ) : null}
                    <div
                      className={cn(
                        "w-full rounded-[99px] transition-[height] duration-300",
                        bar.isStepStart ? "bg-[#3b82f6]" : "bg-[#e5e7eb]"
                      )}
                      style={{ height: `${bar.heightPx}px` }}
                    />
                  </div>
                ))}
              </div>

              <div
                className={cn(
                  "grid gap-3 pt-1",
                  steps.length === 3
                    ? "grid-cols-3"
                    : "grid-cols-2 sm:grid-cols-4"
                )}
              >
                {steps.map((step, idx) => (
                  <div
                    key={step.label}
                    className="flex min-w-0 flex-col gap-[6px]"
                  >
                    <p className="truncate text-[12px] leading-normal font-medium text-[#4b5563]">
                      {shortStepLabel(step.label)}
                    </p>
                    <p className="font-heading text-[14px] leading-none font-semibold text-[#111827] tabular-nums">
                      {step.value}
                      <span className="sr-only">
                        {" "}
                        ({stepPercents[idx] ?? 0}%)
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </motion.div>
  )
}

"use client"

import { useMemo } from "react"
import { ArrowDown, TrendingUp } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import type { FunnelStep } from "@/features/funnel/model/funnel"
import {
  v2CardHeaderClassName,
  v2CardShellClassName,
  v2SectionHeadingClassName,
  v2TableBodyRowClassName,
} from "@/features/overview/view/overview-card-density"
import { overviewCardPointerFocusResetClassName } from "@/features/overview/view/overview-focus-styles"
import { overviewScaleIn } from "@/features/overview/view/overview-motion"
import { parseTrafficNumericValue } from "@/features/traffic/utils/sort-traffic-table-rows"

type FunnelMultiStepTrackingCardProps = {
  steps: FunnelStep[]
}

export function FunnelMultiStepTrackingCard({
  steps,
}: FunnelMultiStepTrackingCardProps) {
  const reduceMotion = useReducedMotion()

  const progressByIndex = useMemo(() => {
    const values = steps.map((step) => parseTrafficNumericValue(step.value))
    const max = Math.max(...values, 1)
    return values.map((value) => (value / max) * 100)
  }, [steps])

  return (
    <motion.div
      variants={overviewScaleIn}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
    >
      <Card
        className={cn(
          overviewCardPointerFocusResetClassName,
          v2CardShellClassName
        )}
      >
        <CardHeader className={v2CardHeaderClassName}>
          <CardTitle className={v2SectionHeadingClassName}>
            Multi-Step Form Tracking
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col p-0">
          {steps.length === 0 ? (
            <p className="px-[22px] py-8 text-center text-sm text-[#4b5563]">
              No multi-step data for this period. Add{" "}
              <code className="text-xs">data-arohaa-step</code> and{" "}
              <code className="text-xs">data-arohaa-step-name</code> on each
              step to track step views.
            </p>
          ) : (
            steps.map((step, index) => {
              const isNegative = step.changeVariant === "negative"
              const TrendIcon = isNegative ? ArrowDown : TrendingUp
              return (
                <motion.div
                  key={`${step.label}-${index}`}
                  initial={reduceMotion ? false : { opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    delay: index * 0.06,
                    duration: 0.45,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={cn(
                    v2TableBodyRowClassName,
                    "group flex items-center justify-between gap-4 px-[22px] py-[20px]"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-[12px]">
                    <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-[#e8f0ff] text-[14px] leading-none font-semibold text-[#3b82f6] tabular-nums group-even:bg-white">
                      {index + 1}
                    </span>
                    <div className="flex min-w-0 flex-col gap-[10px]">
                      <p className="truncate text-[14px] leading-none font-normal text-[#111827]">
                        {step.label}
                      </p>
                      <p className="font-heading text-[16px] leading-none font-semibold text-[#111827] tabular-nums">
                        {step.value}
                      </p>
                    </div>
                  </div>
                  <div className="flex w-[180px] shrink-0 flex-col items-end gap-[8px] sm:w-[260px]">
                    {step.change ? (
                      <span
                        className={cn(
                          "inline-flex items-center gap-[3px] rounded-[20px] px-[6px] py-[2px] text-[12px] leading-[18px] font-medium tabular-nums",
                          isNegative
                            ? "bg-[#fee2e2] text-[#dc2626]"
                            : "bg-[#dcfce7] text-[#15803d]"
                        )}
                      >
                        <TrendIcon className="size-3 shrink-0" aria-hidden />
                        {step.change}
                      </span>
                    ) : null}
                    <div className="h-[7px] w-full overflow-hidden rounded-[99px] bg-[#f3f4f6] group-even:bg-white">
                      <motion.div
                        className="h-full rounded-[99px] bg-[#3b82f6]"
                        initial={
                          reduceMotion
                            ? { width: `${progressByIndex[index]}%` }
                            : { width: 0 }
                        }
                        animate={{ width: `${progressByIndex[index]}%` }}
                        transition={{
                          delay: 0.15 + index * 0.08,
                          duration: reduceMotion ? 0 : 0.55,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      />
                    </div>
                  </div>
                </motion.div>
              )
            })
          )}
        </CardContent>
      </Card>
    </motion.div>
  )
}

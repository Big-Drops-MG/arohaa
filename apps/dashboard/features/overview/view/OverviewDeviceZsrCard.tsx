"use client"

import { useMemo } from "react"
import { motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"
import { Card, CardContent } from "@workspace/ui/components/card"
import {
  conversionRateLabel,
  hasConversionMetrics,
  type OverviewLandingFormType,
} from "@/features/overview/model/overview"
import {
  v2CardShellClassName,
  v2SectionHeadingClassName,
} from "@/features/overview/view/overview-card-density"
import { overviewCardPointerFocusResetClassName } from "@/features/overview/view/overview-focus-styles"
import { overviewScaleIn } from "@/features/overview/view/overview-motion"
import type { TrafficTableSection } from "@/features/traffic/model/traffic"
import { parseTrafficNumericValue } from "@/features/traffic/utils/sort-traffic-table-rows"

type OverviewDeviceZsrCardProps = {
  formType: OverviewLandingFormType
  deviceSection?: TrafficTableSection | null
}

type DeviceBarConfig = {
  key: string
  label: string
  rateText: string
  rateValue: number
  lineColor: string
  badgeBgClass: string
  badgeTextClass: string
  pillBgClass: string
}

const DEVICE_STYLES = [
  {
    key: "desktop",
    label: "Desktop",
    lineColor: "#3b82f6",
    badgeBgClass: "bg-[#e8f0ff]",
    badgeTextClass: "text-[#3b82f6]",
    pillBgClass: "bg-[#3b82f6]",
  },
  {
    key: "mobile",
    label: "Mobile",
    lineColor: "#7c3aed",
    badgeBgClass: "bg-[#f0eafe]",
    badgeTextClass: "text-[#7c3aed]",
    pillBgClass: "bg-[#7c3aed]",
  },
  {
    key: "tablet",
    label: "Tablet",
    lineColor: "#0d9488",
    badgeBgClass: "bg-[#dff7f2]",
    badgeTextClass: "text-[#0d9488]",
    pillBgClass: "bg-[#0d9488]",
  },
] as const

function subtitleForFormType(formType: OverviewLandingFormType): string {
  if (formType === "none") return "Service Click Rate"
  if (formType === "zip") return "ZIP Submission Rate"
  return "Form Submission Rate"
}

export function OverviewDeviceZsrCard({
  formType,
  deviceSection,
}: OverviewDeviceZsrCardProps) {
  const reduceMotion = useReducedMotion()
  const showConversion = hasConversionMetrics(formType)

  const bars: DeviceBarConfig[] = useMemo(() => {
    const rows = deviceSection?.rows ?? []

    return DEVICE_STYLES.map((style) => {
      const match = rows.find(
        (r) => r.device?.trim().toLowerCase() === style.key
      )
      const rawRate = showConversion
        ? (match?.fsr ?? match?.rate ?? "0.0%")
        : (match?.visitors ?? "0")
      const numeric = parseTrafficNumericValue(rawRate)

      return {
        ...style,
        rateText: rawRate,
        rateValue: numeric,
      }
    })
  }, [deviceSection?.rows, showConversion])

  const maxValue = useMemo(
    () => Math.max(...bars.map((b) => b.rateValue), 1),
    [bars]
  )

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
          "flex h-full flex-col justify-between gap-[20px] px-[22px] py-[25px]"
        )}
      >
        <div className="flex flex-col gap-[6px]">
          <p className={v2SectionHeadingClassName}>Traffic by device</p>
          <p className="text-[12px] leading-normal font-normal text-[#4b5563]">
            {showConversion
              ? subtitleForFormType(formType)
              : `Visitors (${conversionRateLabel(formType)} N/A)`}
          </p>
        </div>

        <CardContent className="flex flex-1 flex-col justify-end p-0">
          <div className="relative h-[126px] w-full">
            {/* Horizontal dashed guides */}
            <div
              className="pointer-events-none absolute inset-x-0 top-1 bottom-0 flex flex-col justify-between"
              aria-hidden
            >
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="w-full border-t border-dashed border-[#e5e7eb]"
                />
              ))}
            </div>

            {/* Three vertical device spikes + rate badges */}
            <div className="relative z-10 grid h-full grid-cols-3 items-end gap-[10px]">
              {bars.map((bar) => {
                const heightPx =
                  bar.rateValue > 0
                    ? Math.max(24, Math.round((bar.rateValue / maxValue) * 112))
                    : 14
                return (
                  <div
                    key={bar.key}
                    className="relative flex h-full items-end justify-center"
                  >
                    <div className="relative flex w-full items-end justify-start pl-[10px]">
                      <div
                        className="w-0 border-l-[1.5px] border-dashed transition-all duration-300"
                        style={{
                          height: `${heightPx}px`,
                          borderColor: bar.lineColor,
                        }}
                      />
                      <span
                        className={cn(
                          "ml-[6px] self-start rounded-[20px] px-[6px] py-[2px] text-[12px] leading-normal font-semibold tabular-nums",
                          bar.badgeBgClass,
                          bar.badgeTextClass
                        )}
                        style={{
                          marginTop: `${Math.max(0, 126 - heightPx - 6)}px`,
                        }}
                      >
                        {bar.rateText}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Bottom colored device pills */}
          <div className="mt-2 grid grid-cols-3 gap-[10px]">
            {bars.map((bar) => (
              <div
                key={bar.key}
                className={cn(
                  "flex items-center justify-center rounded-[100px] px-[8px] py-[4px] text-[12px] leading-normal font-medium text-white",
                  bar.pillBgClass
                )}
              >
                {bar.label}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  )
}

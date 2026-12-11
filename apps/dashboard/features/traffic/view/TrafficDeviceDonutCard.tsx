"use client"

import { useMemo } from "react"
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts"
import { cn } from "@workspace/ui/lib/utils"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  v2CardHeaderClassName,
  v2CardShellClassName,
  v2SectionHeadingClassName,
} from "@/features/overview/view/overview-card-density"
import {
  overviewCardPointerFocusResetClassName,
  overviewRechartsPointerFocusResetClassName,
} from "@/features/overview/view/overview-focus-styles"
import type { TrafficTableSection } from "@/features/traffic/model/traffic"
import { parseTrafficNumericValue } from "@/features/traffic/utils/sort-traffic-table-rows"
import { TrafficDataTableCard } from "@/features/traffic/view/TrafficDataTableCard"
import { TrafficExpandableCard } from "@/features/traffic/view/TrafficExpandableCard"

type TrafficDeviceDonutCardProps = {
  section: TrafficTableSection
  expandable?: boolean
}

type DeviceSlice = {
  name: string
  displayCount: string
  value: number
  percent: number
  color: string
}

const DEVICE_META: ReadonlyArray<{
  key: string
  label: string
  color: string
}> = [
  { key: "desktop", label: "Desktop", color: "#3b82f6" },
  { key: "mobile", label: "Mobile", color: "#93c5fd" },
  { key: "tablet", label: "Tablet", color: "#bfdbfe" },
]

function formatCompactTotal(total: number): string {
  if (total >= 1_000_000) return `${(total / 1_000_000).toFixed(1)}M`
  if (total >= 10_000) return `${(total / 1_000).toFixed(1)}K`
  if (total >= 1_000) return total.toLocaleString("en-US")
  return String(total)
}

export function TrafficDeviceDonutCard({
  section,
  expandable = true,
}: TrafficDeviceDonutCardProps) {
  const { slices, total, activeSlices } = useMemo(() => {
    const rows = section.rows ?? []
    const items = DEVICE_META.map((meta) => {
      const match = rows.find(
        (row) => row.device?.trim().toLowerCase() === meta.key
      )
      const displayCount = match?.visitors ?? "0"
      const value = parseTrafficNumericValue(displayCount)
      return {
        name: meta.label,
        displayCount,
        value,
        color: meta.color,
      }
    })

    // Include any unexpected device category beyond Desktop/Mobile/Tablet
    for (const row of rows) {
      const name = row.device?.trim()
      if (name && !DEVICE_META.some((m) => m.key === name.toLowerCase())) {
        const displayCount = row.visitors ?? "0"
        items.push({
          name,
          displayCount,
          value: parseTrafficNumericValue(displayCount),
          color: "#cbd5e1",
        })
      }
    }

    const totalSum = items.reduce((sum, item) => sum + item.value, 0)
    const computed: DeviceSlice[] = items.map((item) => ({
      ...item,
      percent: totalSum > 0 ? Math.round((item.value / totalSum) * 100) : 0,
    }))

    return {
      slices: computed,
      total: totalSum,
      activeSlices: computed.filter((item) => item.value > 0),
    }
  }, [section.rows])

  const body = (
    <Card
      className={cn(
        overviewCardPointerFocusResetClassName,
        overviewRechartsPointerFocusResetClassName,
        v2CardShellClassName,
        "flex h-full flex-col"
      )}
    >
      <CardHeader className={v2CardHeaderClassName}>
        <CardTitle className={v2SectionHeadingClassName}>
          {section.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-center px-[25px] py-5">
        {activeSlices.length === 0 ? (
          <p className="py-12 text-center text-sm text-[#4b5563]">
            No device traffic for this period.
          </p>
        ) : (
          <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-between sm:gap-[30px]">
            <div className="relative h-[240px] w-[240px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={activeSlices}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={68}
                    outerRadius={106}
                    paddingAngle={2}
                    stroke="#ffffff"
                    strokeWidth={2}
                  >
                    {activeSlices.map((slice) => (
                      <Cell key={slice.name} fill={slice.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, _name, item) => [
                      `${Number(value ?? 0).toLocaleString("en-US")} (${(item?.payload as DeviceSlice | undefined)?.percent ?? 0}%)`,
                      String(
                        (item?.payload as DeviceSlice | undefined)?.name ?? ""
                      ),
                    ]}
                    contentStyle={{
                      borderRadius: 10,
                      border: "1px solid #dde1e6",
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-[4px] text-center">
                <span className="text-[13px] leading-normal font-medium text-[#4b5563]">
                  Total Visitors
                </span>
                <span className="font-heading text-[18px] leading-none font-semibold text-[#111827] tabular-nums">
                  {formatCompactTotal(total)}
                </span>
              </div>
            </div>

            <div className="flex w-full max-w-[210px] flex-col gap-[18px]">
              {slices.map((slice) => (
                <div
                  key={slice.name}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-[8px]">
                    <span
                      className="size-[10px] shrink-0 rounded-[2px]"
                      style={{ backgroundColor: slice.color }}
                      aria-hidden
                    />
                    <span className="text-[14px] leading-6 font-normal text-[#4b5563]">
                      {slice.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-[6px] text-right tabular-nums">
                    <span className="text-[14px] leading-6 font-medium text-[#111827]">
                      {slice.displayCount}
                    </span>
                    <span className="text-[13px] leading-6 font-normal text-[#374151]">
                      ({slice.percent}%)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )

  if (!expandable) return body

  return (
    <TrafficExpandableCard
      title={section.title}
      expandedContent={<TrafficDataTableCard section={section} />}
    >
      {body}
    </TrafficExpandableCard>
  )
}

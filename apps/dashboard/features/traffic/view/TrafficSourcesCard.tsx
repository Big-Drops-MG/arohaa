"use client"

import { useState } from "react"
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
  v2TableBodyRowClassName,
} from "@/features/overview/view/overview-card-density"
import { overviewCardPointerFocusResetClassName } from "@/features/overview/view/overview-focus-styles"
import type {
  TrafficReferrerRow,
  TrafficUtmParamKey,
  TrafficUtmParamTab,
} from "@/features/traffic/model/traffic"
import { TrafficExpandableCard } from "@/features/traffic/view/TrafficExpandableCard"
import {
  trafficBreakdownCardContentClassName,
  trafficBreakdownCardShellClassName,
} from "@/features/traffic/view/traffic-card-layout"
import { useDashboardPreference } from "@/hooks/use-dashboard-preference"

type TrafficSourcesCardProps = {
  referrers: TrafficReferrerRow[]
  utmByParam: TrafficUtmParamTab[]
  expandable?: boolean
  previewRowLimit?: number
  projectId: string
}

type SourcesTab = "referrers" | "utm"

type SourceListRow = {
  label: string
  visitors: string
}

const tabButtonClassName =
  "flex h-[44px] items-center text-[14px] leading-none transition-colors outline-none"

const trafficSourcesTabBarClassName =
  "flex shrink-0 items-center justify-between gap-4 border-y border-[#dce5f0] bg-[#f2f5fa] px-[22px]"

const utmParamTabBarClassName =
  "flex shrink-0 gap-[15px] overflow-x-auto border-b border-[#dde1e6] bg-white px-[22px]"

function SourcesTabButton({
  active,
  label,
  onClick,
  className,
}: {
  active: boolean
  label: string
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        tabButtonClassName,
        "-mb-px border-b",
        active
          ? "border-black font-medium text-[#111827]"
          : "border-transparent font-medium text-[#4b5563] hover:text-[#111827]",
        className
      )}
    >
      {label}
    </button>
  )
}

function UtmParamTabButton({
  active,
  label,
  onClick,
}: {
  active: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "-mb-px flex h-[38px] shrink-0 items-center border-b text-[13px] leading-none transition-colors outline-none",
        active
          ? "border-black font-medium text-[#111827]"
          : "border-transparent font-normal text-[#4b5563] hover:text-[#111827]"
      )}
    >
      {label}
    </button>
  )
}

function limitRows(rows: SourceListRow[], limit?: number): SourceListRow[] {
  if (limit == null) return rows
  return rows.slice(0, limit)
}

function TrafficSourcesList({
  rows,
  emptyMessage,
}: {
  rows: SourceListRow[]
  emptyMessage: string
}) {
  if (rows.length === 0) {
    return (
      <p className="px-[22px] py-8 text-center text-sm text-[#4b5563]">
        {emptyMessage}
      </p>
    )
  }

  return (
    <div>
      {rows.map((row, index) => (
        <div
          key={`${row.label}-${index}`}
          className={cn(
            v2TableBodyRowClassName,
            "flex items-center justify-between gap-3 px-[22px] py-[20px]"
          )}
        >
          <span className="min-w-0 truncate text-[14px] leading-none font-normal text-[#111827]">
            {row.label}
          </span>
          <span className="shrink-0 text-[14px] leading-none font-normal text-[#111827] tabular-nums">
            {row.visitors}
          </span>
        </div>
      ))}
    </div>
  )
}

function TrafficSourcesCardContent({
  referrers,
  utmByParam,
  previewRowLimit,
  projectId,
  emptyMessage = "No data for this period.",
}: TrafficSourcesCardProps & { emptyMessage?: string }) {
  const [activeTab, setActiveTab] = useDashboardPreference<SourcesTab>(
    projectId,
    "traffic:sources-tab",
    (raw): SourcesTab => (raw === "utm" ? "utm" : "referrers")
  )
  const [activeUtmKey, setActiveUtmKey] = useState<TrafficUtmParamKey | null>(
    null
  )

  const resolvedUtmKey =
    activeUtmKey && utmByParam.some((tab) => tab.key === activeUtmKey)
      ? activeUtmKey
      : (utmByParam[0]?.key ?? null)

  const activeUtmTab =
    utmByParam.find((tab) => tab.key === resolvedUtmKey) ?? utmByParam[0]

  const rows =
    activeTab === "referrers"
      ? limitRows(
          referrers.map((row) => ({
            label: row.domain,
            visitors: row.visitors,
          })),
          previewRowLimit
        )
      : limitRows(
          (activeUtmTab?.rows ?? []).map((row) => ({
            label: row.value,
            visitors: row.visitors,
          })),
          previewRowLimit
        )

  const utmEmptyMessage =
    utmByParam.length === 0
      ? "No UTM parameters for this period."
      : emptyMessage

  return (
    <>
      <div className={trafficSourcesTabBarClassName}>
        <div className="flex gap-[15px]">
          <SourcesTabButton
            active={activeTab === "referrers"}
            label="Referrers"
            onClick={() => setActiveTab("referrers")}
          />
          <SourcesTabButton
            active={activeTab === "utm"}
            label="UTM Parameters"
            onClick={() => setActiveTab("utm")}
          />
        </div>
        <span className="shrink-0 text-[14px] leading-none font-medium text-[#111827]">
          Visitors
        </span>
      </div>
      {activeTab === "utm" && utmByParam.length > 0 ? (
        <div className={utmParamTabBarClassName}>
          {utmByParam.map((tab) => (
            <UtmParamTabButton
              key={tab.key}
              active={tab.key === resolvedUtmKey}
              label={tab.label}
              onClick={() => setActiveUtmKey(tab.key)}
            />
          ))}
        </div>
      ) : null}
      <TrafficSourcesList
        rows={rows}
        emptyMessage={activeTab === "utm" ? utmEmptyMessage : emptyMessage}
      />
    </>
  )
}

function TrafficSourcesCardBody({
  referrers,
  utmByParam,
  previewRowLimit,
  projectId,
  emptyMessage = "No data for this period.",
}: TrafficSourcesCardProps & { emptyMessage?: string }) {
  return (
    <Card
      className={cn(
        overviewCardPointerFocusResetClassName,
        v2CardShellClassName,
        trafficBreakdownCardShellClassName
      )}
    >
      <CardHeader className={cn(v2CardHeaderClassName, "border-b-0")}>
        <CardTitle className={v2SectionHeadingClassName}>
          Traffic sources
        </CardTitle>
      </CardHeader>
      <CardContent className={trafficBreakdownCardContentClassName}>
        <TrafficSourcesCardContent
          referrers={referrers}
          utmByParam={utmByParam}
          previewRowLimit={previewRowLimit}
          projectId={projectId}
          emptyMessage={emptyMessage}
        />
      </CardContent>
    </Card>
  )
}

export function TrafficSourcesCard({
  referrers,
  utmByParam,
  expandable = false,
  previewRowLimit,
  projectId,
}: TrafficSourcesCardProps) {
  const body = (
    <TrafficSourcesCardBody
      referrers={referrers}
      utmByParam={utmByParam}
      previewRowLimit={previewRowLimit}
      projectId={projectId}
    />
  )

  if (!expandable) {
    return body
  }

  return (
    <TrafficExpandableCard
      title="Traffic sources"
      expandedContent={
        <TrafficSourcesCardContent
          referrers={referrers}
          utmByParam={utmByParam}
          projectId={projectId}
        />
      }
    >
      {body}
    </TrafficExpandableCard>
  )
}

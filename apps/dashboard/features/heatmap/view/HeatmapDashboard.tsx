"use client"

import { useCallback, useEffect, useState } from "react"
import { cn } from "@workspace/ui/lib/utils"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import type { OverviewDateRangeId } from "@/features/overview/model/overview"
import { HeatmapDashboardSkeleton } from "@/features/dashboard/view/dashboard-skeletons"
import { OverviewHeader } from "@/features/overview/view/OverviewHeader"
import {
  overviewSelectContentClassName,
  overviewSelectItemClassName,
  overviewSelectTriggerClassName,
} from "@/features/overview/view/overview-select-styles"
import {
  HEATMAP_DEFAULT_OPACITY,
  HEATMAP_DEVICES,
  HEATMAP_MODES,
  parseHeatmapDevice,
  parseHeatmapMode,
  type HeatmapDashboardData,
  type HeatmapDevice,
  type HeatmapMode,
} from "@/features/heatmap/model/heatmap"
import {
  canonicalizeHeatmapPageUrl,
  heatmapPreviewSrc,
  heatmapStepLabel,
} from "@/features/heatmap/utils/heatmap-page-steps"
import { HeatmapCanvas } from "@/features/heatmap/view/HeatmapCanvas"
import { useDashboardDateRange } from "@/hooks/use-dashboard-date-range"
import { useDashboardQueryParam } from "@/hooks/use-dashboard-query-param"
import { useDashboardUtmFilter } from "@/hooks/use-dashboard-utm-filter"
import type { AnalyticsFetchMode } from "@/lib/dashboard/analytics-fetch-mode"
import {
  buildAnalyticsApiPath,
  shouldUseInitialTabData,
} from "@/lib/dashboard/analytics-query"
import { resolvePreviewHeatmapData } from "@/lib/dashboard/local-preview-dummy"

type HeatmapDashboardProps = {
  data: HeatmapDashboardData
  projectId: string
  isActive?: boolean
  isLoading?: boolean
  allowedModes?: string[] | null
}

function normalizeDevice(device: HeatmapDevice): HeatmapDevice {
  return device === "all" ? "desktop" : parseHeatmapDevice(device)
}

export function HeatmapDashboard({
  data: initialData,
  projectId,
  isActive = true,
  isLoading: isTabLoading = false,
  allowedModes = null,
}: HeatmapDashboardProps) {
  const visibleModes = allowedModes
    ? HEATMAP_MODES.filter((mode) => allowedModes.includes(mode.value))
    : HEATMAP_MODES
  const defaultMode = visibleModes[0]?.value ?? "click"
  const { dateRangeId, customRange, setDateRangeId, setCustomRange } =
    useDashboardDateRange()
  const { utmFilter } = useDashboardUtmFilter()
  const [dashboardData, setDashboardData] = useState(initialData)
  const [mode, setMode] = useDashboardQueryParam("mode", {
    parse: (raw) => {
      const parsed = parseHeatmapMode(raw)
      if (allowedModes && !allowedModes.includes(parsed)) {
        return defaultMode as HeatmapMode
      }
      return parsed
    },
    projectId,
    omitDefault: true,
  })
  const [device, setDevice] = useDashboardQueryParam("device", {
    parse: (raw) => normalizeDevice(parseHeatmapDevice(raw)),
    projectId,
    omitDefault: true,
  })
  const [isBlockingLoad, setIsBlockingLoad] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const fetchHeatmap = useCallback(
    async (
      rangeId: OverviewDateRangeId,
      next: {
        mode: HeatmapMode
        device: HeatmapDevice
      },
      signal?: AbortSignal,
      fetchMode: AnalyticsFetchMode = "blocking"
    ) => {
      if (fetchMode === "blocking") setIsBlockingLoad(true)
      else setIsRefreshing(true)
      const url = buildAnalyticsApiPath(
        `/api/landing-pages/${encodeURIComponent(projectId)}/heatmap`,
        {
          rangeId,
          customRange,
          utmFilter,
          extra: {
            mode: next.mode,
            device: next.device,
          },
        }
      )
      try {
        const res = await fetch(url, { cache: "no-store", signal })
        if (!res.ok) {
          if (process.env.NODE_ENV === "development") {
            console.error(`[heatmap] client fetch ${res.status}`, url)
          }
          setDashboardData((prev) => ({
            ...prev,
            defaultDateRangeId: rangeId,
            mode: next.mode,
            device: next.device,
            cells: [],
            points: [],
            scrollBuckets: [],
            sections: [],
            fields: [],
            maxValue: 0,
            totalEvents: 0,
            analyticsUnavailable: true,
          }))
          return
        }
        const payload = (await res.json()) as HeatmapDashboardData
        setDashboardData({ ...payload, analyticsUnavailable: false })
      } catch (err) {
        if (signal?.aborted) return
        if (process.env.NODE_ENV === "development") {
          console.error("[heatmap] client fetch failed", err)
        }
        setDashboardData((prev) => ({
          ...prev,
          analyticsUnavailable: true,
        }))
      } finally {
        if (!signal?.aborted) {
          if (fetchMode === "blocking") setIsBlockingLoad(false)
          else setIsRefreshing(false)
        }
      }
    },
    [projectId, customRange, utmFilter]
  )

  useEffect(() => {
    if (!isActive) return

    const initialDevice = normalizeDevice(initialData.device)
    const canUseInitial =
      shouldUseInitialTabData(
        dateRangeId,
        initialData.defaultDateRangeId,
        utmFilter,
        customRange
      ) &&
      mode === initialData.mode &&
      device === initialDevice

    if (canUseInitial) {
      setDashboardData(initialData)
      setIsBlockingLoad(false)
      return
    }

    const controller = new AbortController()
    void fetchHeatmap(
      dateRangeId,
      { mode, device },
      controller.signal,
      "background"
    )
    return () => controller.abort()
  }, [
    isActive,
    customRange,
    dateRangeId,
    device,
    fetchHeatmap,
    initialData,
    mode,
    utmFilter,
  ])

  const previewData = resolvePreviewHeatmapData(dashboardData)
  const pageUrl = canonicalizeHeatmapPageUrl(previewData.pageUrl ?? "")
  const previewSrc = pageUrl ? heatmapPreviewSrc(pageUrl) || null : null

  const hasEvents =
    previewData.totalEvents > 0 ||
    previewData.cells.length > 0 ||
    previewData.points.length > 0 ||
    previewData.scrollBuckets.length > 0 ||
    previewData.fields.length > 0

  const analyticsUnavailable = Boolean(previewData.analyticsUnavailable)

  const emptyMessage = analyticsUnavailable
    ? "Analytics is unavailable. Heatmap figures below are empty placeholders, not a page with zero clicks."
    : mode === "form"
      ? "No form field heat for this range yet. Focus and clicks on form fields appear after the SDK update collects traffic on the redirect page."
      : "No heatmap data for this range yet. Clicks, scroll depth, and attention will appear here after the SDK starts collecting."

  const showEmptyOverlay = !isRefreshing && !hasEvents

  return (
    <div className="flex flex-col gap-4 pb-6">
      {analyticsUnavailable ? (
        <div
          role="alert"
          className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          Analytics is unavailable. Check ingest API configuration, or wait
          until the data store recovers. An empty heatmap here is not live click
          data.
        </div>
      ) : null}
      <OverviewHeader
        title="Heatmap"
        projectId={projectId}
        dateRangeOptions={previewData.dateRangeOptions}
        dateRangeId={dateRangeId}
        onDateRangeChange={setDateRangeId}
        customRange={customRange}
        onCustomRangeChange={setCustomRange}
        helpContent={
          <div className="space-y-2">
            <p className="font-semibold text-white">How to read this heatmap</p>
            <ul className="list-disc space-y-1.5 pl-4 text-neutral-200">
              <li>Scroll the preview to move down the landing page.</li>
              <li>
                Heat is mapped with page-relative coordinates onto the same
                device-width layout visitors used, so clicks sit on the real
                controls.
              </li>
              <li>
                Desktop / Tablet / Mobile each show every click, scroll, and
                attention event captured on that device type — independent of
                the screen you are viewing the dashboard on.
              </li>
            </ul>
          </div>
        }
        actions={
          <>
            <Select
              value={mode}
              onValueChange={(value) => setMode(value as HeatmapMode)}
            >
              <SelectTrigger
                aria-label="Heatmap mode"
                className={cn(
                  overviewSelectTriggerClassName,
                  "w-full sm:w-auto sm:min-w-32"
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent
                align="end"
                className={overviewSelectContentClassName}
              >
                {visibleModes.map((option) => (
                  <SelectItem
                    key={option.value}
                    value={option.value}
                    className={overviewSelectItemClassName}
                  >
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={device === "all" ? "desktop" : device}
              onValueChange={(value) => setDevice(parseHeatmapDevice(value))}
            >
              <SelectTrigger
                aria-label="Heatmap device"
                className={cn(
                  overviewSelectTriggerClassName,
                  "w-full sm:w-auto sm:min-w-32"
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent
                align="end"
                className={overviewSelectContentClassName}
              >
                {HEATMAP_DEVICES.map((option) => (
                  <SelectItem
                    key={option.value}
                    value={option.value}
                    className={overviewSelectItemClassName}
                  >
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div
              className="flex h-9 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 shadow-xs"
              title="Heat intensity legend"
            >
              <div className="flex min-w-24 flex-col gap-0.5 sm:min-w-28">
                <div
                  className="h-1.5 w-full rounded-full"
                  style={{
                    background:
                      "linear-gradient(to right, #3b82f6, #22d3ee, #facc15, #ef4444)",
                  }}
                />
                <div className="flex justify-between text-[9px] leading-none text-neutral-400">
                  <span>Low</span>
                  <span>High</span>
                </div>
              </div>
            </div>
          </>
        }
      />

      {isTabLoading || isBlockingLoad ? (
        <HeatmapDashboardSkeleton />
      ) : (
        <div
          className={cn(
            "flex flex-col gap-4 transition-opacity",
            isRefreshing && "opacity-80"
          )}
          aria-busy={isRefreshing}
        >
          <div className="relative">
            <HeatmapCanvas
              mode={mode}
              device={device}
              cells={previewData.cells}
              points={previewData.points}
              scrollBuckets={previewData.scrollBuckets}
              maxValue={previewData.maxValue}
              opacity={HEATMAP_DEFAULT_OPACITY}
              backgroundUrl={pageUrl || previewData.pageUrl}
              previewSrc={previewSrc}
              emptyState={showEmptyOverlay}
              emptyMessage={emptyMessage}
            />
          </div>

          {mode === "attention" && previewData.sections.length > 0 ? (
            <div className="rounded-lg border border-neutral-200 bg-white p-4">
              <h3 className="mb-2 text-sm font-semibold text-neutral-900">
                Section dwell
              </h3>
              <ul className="divide-y divide-neutral-100 text-sm">
                {previewData.sections.slice(0, 12).map((section) => (
                  <li
                    key={section.selector}
                    className="flex items-center justify-between gap-4 py-2"
                  >
                    <code className="truncate text-xs text-neutral-700">
                      {section.selector}
                    </code>
                    <span className="shrink-0 text-neutral-500">
                      {Math.round(section.dwellMs / 1000)}s · {section.views}{" "}
                      views
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {mode === "form" && previewData.fields.length > 0 ? (
            <div className="rounded-lg border border-neutral-200 bg-white p-4">
              <h3 className="mb-2 text-sm font-semibold text-neutral-900">
                Field focus
              </h3>
              <ul className="divide-y divide-neutral-100 text-sm">
                {previewData.fields.slice(0, 12).map((field) => (
                  <li
                    key={field.fieldName}
                    className="flex items-center justify-between gap-4 py-2"
                  >
                    <code className="truncate text-xs text-neutral-700">
                      {field.fieldName}
                    </code>
                    <span className="shrink-0 text-neutral-500">
                      {field.count.toLocaleString()} events
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {hasEvents ? (
            <p className="text-xs text-neutral-500">
              {previewData.totalEvents.toLocaleString()} events in selected
              range
              {pageUrl ? ` · ${heatmapStepLabel(pageUrl)}` : ""}
            </p>
          ) : null}
        </div>
      )}
    </div>
  )
}

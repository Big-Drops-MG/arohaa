"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"
import type { AlertsDashboardData } from "@/features/alerts/model/alerts"
import type { FunnelDashboardData } from "@/features/funnel/model/funnel"
import type {
  TrafficDashboardData,
  TrafficTableSection,
} from "@/features/traffic/model/traffic"
import {
  OverviewDashboardSkeleton,
  DashboardAnalyticCardSkeleton,
} from "@/features/dashboard/view/dashboard-skeletons"
import {
  hasConversionMetrics,
  overviewKpiLabelsForFormType,
  overviewKpiMetricOrder,
  type OverviewAlert,
  type OverviewDashboardData,
  type OverviewFunnelStep,
  type OverviewKpiMetricId,
} from "@/features/overview/model/overview"
import { dashboardGridFunnelChartClassName } from "@/features/overview/view/overview-card-density"
import { overviewChartPointsForRange } from "@/features/overview/utils/overview-chart-buckets"
import { overviewKpisForDateRange } from "@/features/overview/utils/overview-kpi-row"
import { overviewRechartsPointerFocusResetClassName } from "@/features/overview/view/overview-focus-styles"
import { OverviewAlertsCard } from "@/features/overview/view/OverviewAlertsCard"
import { OverviewDeviceZsrCard } from "@/features/overview/view/OverviewDeviceZsrCard"
import { OverviewFunnelCard } from "@/features/overview/view/OverviewFunnelCard"
import { OverviewHeader } from "@/features/overview/view/OverviewHeader"
import { OverviewKpiRow } from "@/features/overview/view/OverviewKpiRow"
import { OverviewPerformanceChart } from "@/features/overview/view/OverviewPerformanceChart"
import { OverviewSessionsCard } from "@/features/overview/view/OverviewSessionsCard"
import {
  overviewStaggerContainer,
  overviewStaggerItem,
} from "@/features/overview/view/overview-motion"
import { useDashboardDateRange } from "@/hooks/use-dashboard-date-range"
import { useDashboardPreference } from "@/hooks/use-dashboard-preference"
import { useDashboardUtmFilter } from "@/hooks/use-dashboard-utm-filter"
import { useDashboardSegmentFilter } from "@/hooks/use-dashboard-segment-filter"
import {
  buildAnalyticsApiPath,
  shouldUseInitialTabData,
} from "@/lib/dashboard/analytics-query"
import {
  resolvePreviewFunnelSteps,
  resolvePreviewOverviewAlerts,
  resolvePreviewOverviewData,
  resolvePreviewOverviewDeviceSection,
} from "@/lib/dashboard/local-preview-dummy"

type OverviewDashboardProps = {
  data: OverviewDashboardData
  projectId: string
  isLoading?: boolean
  allowedSections?: string[] | null
}

function valueSuffixForMetric(id: OverviewKpiMetricId): string | undefined {
  if (id === "fsr" || id === "bounce-rate") return "%"
  return undefined
}

function hasCompleteKpiSeries(
  data: OverviewDashboardData,
  rangeId: OverviewDashboardData["defaultDateRangeId"]
): boolean {
  const series = data.kpiSeriesByDateRange?.[rangeId]
  const metrics = overviewKpiMetricOrder(data.formType)
  return metrics.every((metricId) => (series?.[metricId]?.length ?? 0) > 0)
}

function funnelStepsFromApiPayload(
  payload: FunnelDashboardData
): OverviewFunnelStep[] {
  return payload.metrics.map((metric) => ({
    label: metric.label,
    value: metric.value,
    change: metric.change,
    changeVariant: metric.changeVariant,
  }))
}

export function OverviewDashboard({
  data,
  projectId,
  isLoading: isTabLoading = false,
  allowedSections = null,
}: OverviewDashboardProps) {
  const showSection = (id: string) =>
    !allowedSections || allowedSections.includes(id)
  const reduceMotion = useReducedMotion()
  const { dateRangeId, customRange, setDateRangeId, setCustomRange } =
    useDashboardDateRange()
  const { utmFilter } = useDashboardUtmFilter()
  const { segmentId } = useDashboardSegmentFilter()
  const [overviewData, setOverviewData] = useState(data)
  const [activeKpiId, setActiveKpiId] = useDashboardPreference(
    projectId,
    "kpi:overview",
    (raw) => {
      const order = overviewKpiMetricOrder(data.formType)
      if (raw && (order as readonly string[]).includes(raw)) {
        return raw as OverviewKpiMetricId
      }
      return data.defaultKpiMetricId
    }
  )
  const [funnelSteps, setFunnelSteps] = useState<OverviewFunnelStep[]>(
    data.funnel
  )
  const [alerts, setAlerts] = useState<OverviewAlert[]>(data.alerts)
  const [deviceSection, setDeviceSection] =
    useState<TrafficTableSection | null>(null)
  const [isFunnelLoading, setIsFunnelLoading] = useState(false)
  const [isBlockingLoad, setIsBlockingLoad] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [chartNowNonce, setChartNowNonce] = useState(0)

  useEffect(() => {
    setOverviewData(data)
    setFunnelSteps(data.funnel)
    setAlerts(data.alerts)
    const order = overviewKpiMetricOrder(data.formType)
    setActiveKpiId((current) =>
      (order as readonly string[]).includes(current)
        ? current
        : data.defaultKpiMetricId
    )
  }, [data, setActiveKpiId])

  useEffect(() => {
    if (
      shouldUseInitialTabData(
        dateRangeId,
        data.defaultDateRangeId,
        utmFilter,
        customRange,
        undefined,
        segmentId
      ) &&
      hasCompleteKpiSeries(data, dateRangeId)
    ) {
      setOverviewData(data)
      setIsBlockingLoad(false)
      setIsRefreshing(false)
      return
    }

    const controller = new AbortController()
    const hasContent = hasCompleteKpiSeries(overviewData, dateRangeId)
    if (hasContent) setIsRefreshing(true)
    else setIsBlockingLoad(true)

    const url = buildAnalyticsApiPath(
      `/api/landing-pages/${encodeURIComponent(projectId)}/overview`,
      { rangeId: dateRangeId, customRange, utmFilter, segmentId }
    )

    void fetch(url, { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!payload) return
        setOverviewData(payload as OverviewDashboardData)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (process.env.NODE_ENV === "development") {
          console.error("[overview] overview fetch failed", err)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsBlockingLoad(false)
          setIsRefreshing(false)
        }
      })

    return () => controller.abort()
  }, [customRange, data, projectId, dateRangeId, utmFilter, segmentId])

  useEffect(() => {
    let cancelled = false
    const url = buildAnalyticsApiPath(
      `/api/landing-pages/${encodeURIComponent(projectId)}/alerts`,
      { rangeId: dateRangeId, customRange, utmFilter, segmentId }
    )

    void fetch(url, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (cancelled || !payload) return
        const apiAlerts = (payload as AlertsDashboardData).items
        setAlerts((prev) => {
          const builtIn = prev.filter((item) => item.id === "no-events-24h")
          return [...apiAlerts, ...builtIn]
        })
      })
      .catch((err) => {
        if (process.env.NODE_ENV === "development") {
          console.error("[overview] alerts fetch failed", err)
        }
      })

    return () => {
      cancelled = true
    }
  }, [customRange, projectId, dateRangeId, utmFilter, segmentId])

  useEffect(() => {
    if (allowedSections && !allowedSections.includes("traffic")) return

    const controller = new AbortController()
    const url = buildAnalyticsApiPath(
      `/api/landing-pages/${encodeURIComponent(projectId)}/traffic`,
      { rangeId: dateRangeId, customRange, utmFilter, segmentId }
    )

    void fetch(url, { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!payload) return
        setDeviceSection((payload as TrafficDashboardData).trafficByDevice)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (process.env.NODE_ENV === "development") {
          console.error("[overview] traffic device fetch failed", err)
        }
      })

    return () => controller.abort()
  }, [
    allowedSections,
    customRange,
    projectId,
    dateRangeId,
    utmFilter,
    segmentId,
  ])

  useEffect(() => {
    const id = window.setInterval(() => {
      setChartNowNonce((n) => n + 1)
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])

  const fetchFunnelForRange = useCallback(
    async (rangeId: typeof dateRangeId, signal?: AbortSignal) => {
      setIsFunnelLoading(true)

      const url = buildAnalyticsApiPath(
        `/api/landing-pages/${encodeURIComponent(projectId)}/funnel`,
        { rangeId, customRange, utmFilter, segmentId }
      )
      try {
        const res = await fetch(url, { cache: "no-store", signal })
        if (!res.ok) return
        const payload = (await res.json()) as FunnelDashboardData
        setFunnelSteps(funnelStepsFromApiPayload(payload))
      } catch (err) {
        if (signal?.aborted) return
        if (process.env.NODE_ENV === "development") {
          console.error("[overview] funnel fetch failed", err)
        }
      } finally {
        if (!signal?.aborted) {
          setIsFunnelLoading(false)
        }
      }
    },
    [projectId, customRange, utmFilter, segmentId]
  )

  useEffect(() => {
    if (
      shouldUseInitialTabData(
        dateRangeId,
        data.defaultDateRangeId,
        utmFilter,
        customRange,
        undefined,
        segmentId
      )
    ) {
      setFunnelSteps(data.funnel)
      setIsFunnelLoading(false)
      return
    }

    const controller = new AbortController()
    void fetchFunnelForRange(dateRangeId, controller.signal)
    return () => controller.abort()
  }, [
    customRange,
    dateRangeId,
    utmFilter,
    segmentId,
    data,
    fetchFunnelForRange,
  ])

  const effectiveOverviewData = useMemo(
    () =>
      resolvePreviewOverviewData(
        projectId,
        overviewData,
        dateRangeId,
        customRange
      ),
    [projectId, overviewData, dateRangeId, customRange]
  )

  const effectiveDeviceSection = useMemo(
    () =>
      resolvePreviewOverviewDeviceSection(
        projectId,
        effectiveOverviewData.formType,
        deviceSection
      ),
    [projectId, effectiveOverviewData.formType, deviceSection]
  )

  const effectiveAlerts = useMemo(
    () => resolvePreviewOverviewAlerts(projectId, alerts),
    [projectId, alerts]
  )

  const chartPoints = useMemo(() => {
    void chartNowNonce
    const fromApi =
      effectiveOverviewData.kpiSeriesByDateRange?.[dateRangeId]?.[activeKpiId]
    if (fromApi !== undefined && fromApi.length > 0) {
      return fromApi
    }
    return overviewChartPointsForRange(dateRangeId, new Date(), customRange)
  }, [
    effectiveOverviewData.kpiSeriesByDateRange,
    dateRangeId,
    activeKpiId,
    chartNowNonce,
    customRange,
  ])

  const kpis = useMemo(
    () => overviewKpisForDateRange(effectiveOverviewData, dateRangeId),
    [effectiveOverviewData, dateRangeId]
  )

  const activeKpiLabel = useMemo(() => {
    return overviewKpiLabelsForFormType(effectiveOverviewData.formType)[
      activeKpiId
    ]
  }, [effectiveOverviewData.formType, activeKpiId])

  const chartKey = `${dateRangeId}-${customRange?.from ?? ""}-${customRange?.to ?? ""}-${activeKpiId}`
  const showSkeleton = isTabLoading || isBlockingLoad
  const stateMetrics =
    effectiveOverviewData.kpiByStateByDateRange?.[dateRangeId] ?? []
  const fsrKpi = kpis.find((kpi) => kpi.id === "fsr")
  const totalSessions = kpis.find((kpi) => kpi.id === "sessions")?.value ?? "0"
  const { steps: displayFunnelSteps, isPreview: isPreviewFunnel } = useMemo(
    () => resolvePreviewFunnelSteps(funnelSteps),
    [funnelSteps]
  )

  return (
    <motion.div
      variants={overviewStaggerContainer}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      className={cn(
        "flex flex-col gap-5 pb-6",
        overviewRechartsPointerFocusResetClassName,
        isRefreshing && "opacity-80"
      )}
      aria-busy={isRefreshing || isFunnelLoading}
    >
      <motion.div variants={overviewStaggerItem}>
        <OverviewHeader
          title="Overview"
          projectId={projectId}
          dateRangeOptions={data.dateRangeOptions}
          dateRangeId={dateRangeId}
          customRange={customRange}
          onDateRangeChange={setDateRangeId}
          onCustomRangeChange={setCustomRange}
        />
      </motion.div>

      {overviewData.analyticsUnavailable ? (
        <motion.div variants={overviewStaggerItem}>
          <div
            role="alert"
            className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          >
            Analytics is unavailable. Check ingest API configuration, or wait
            until the data store recovers. Figures below are empty placeholders,
            not live traffic.
          </div>
        </motion.div>
      ) : null}

      {showSkeleton ? (
        <OverviewDashboardSkeleton />
      ) : (
        <>
          {showSection("kpis") ? (
            <motion.div variants={overviewStaggerItem}>
              <OverviewKpiRow
                kpis={kpis}
                activeKpiId={activeKpiId}
                onKpiSelect={setActiveKpiId}
              />
            </motion.div>
          ) : null}

          {showSection("funnel") || showSection("performance") ? (
            <motion.div
              variants={overviewStaggerItem}
              className={dashboardGridFunnelChartClassName}
            >
              {showSection("funnel") ? (
                isFunnelLoading ? (
                  <DashboardAnalyticCardSkeleton rows={5} className="h-full" />
                ) : (
                  <OverviewFunnelCard
                    steps={displayFunnelSteps}
                    conversionRate={isPreviewFunnel ? undefined : fsrKpi?.value}
                    conversionChange={isPreviewFunnel ? "+5%" : fsrKpi?.change}
                    conversionChangeVariant={
                      isPreviewFunnel ? "positive" : fsrKpi?.changeVariant
                    }
                    showConversionHeader={
                      isPreviewFunnel ||
                      hasConversionMetrics(overviewData.formType)
                    }
                  />
                )
              ) : (
                <div />
              )}
              {showSection("performance") ? (
                <OverviewPerformanceChart
                  points={chartPoints}
                  metricId={activeKpiId}
                  metricLabel={activeKpiLabel}
                  valueSuffix={valueSuffixForMetric(activeKpiId)}
                  chartKey={chartKey}
                  stateMetrics={stateMetrics}
                  projectId={projectId}
                  dateRangeId={dateRangeId}
                  customRange={customRange}
                />
              ) : (
                <div />
              )}
            </motion.div>
          ) : null}

          {showSection("traffic") || showSection("alerts") ? (
            <motion.div
              variants={overviewStaggerItem}
              className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-[260px_300px_1fr]"
            >
              {showSection("traffic") ? (
                <OverviewSessionsCard
                  stats={effectiveOverviewData.traffic}
                  totalSessions={totalSessions}
                />
              ) : null}
              {showSection("traffic") ? (
                <OverviewDeviceZsrCard
                  formType={effectiveOverviewData.formType}
                  deviceSection={effectiveDeviceSection}
                />
              ) : null}
              {showSection("alerts") ? (
                <OverviewAlertsCard alerts={effectiveAlerts} />
              ) : null}
            </motion.div>
          ) : null}
        </>
      )}
    </motion.div>
  )
}

"use client"

import { useMemo } from "react"
import { AlertTriangle, Bell, CircleAlert } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"
import { AlertSeverityIcon } from "@/features/alerts/view/AlertSeverityIcon"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import {
  v2CardShellClassName,
  v2SectionHeadingClassName,
} from "@/features/overview/view/overview-card-density"
import { overviewCardPointerFocusResetClassName } from "@/features/overview/view/overview-focus-styles"
import {
  overviewScaleIn,
  overviewStaggerContainer,
  overviewStaggerItem,
} from "@/features/overview/view/overview-motion"
import type {
  OverviewAlert,
  OverviewAlertSeverity,
} from "@/features/overview/model/overview"

type OverviewAlertsCardProps = {
  alerts: OverviewAlert[]
}

const severityOrder: OverviewAlertSeverity[] = ["error", "warning", "alert"]

function countBySeverity(
  items: OverviewAlert[]
): Record<OverviewAlertSeverity, number> {
  const counts: Record<OverviewAlertSeverity, number> = {
    warning: 0,
    alert: 0,
    error: 0,
  }
  for (const a of items) {
    counts[a.severity] += 1
  }
  return counts
}

function defaultSeverityTab(
  counts: Record<OverviewAlertSeverity, number>
): OverviewAlertSeverity {
  for (const s of severityOrder) {
    if (counts[s] > 0) return s
  }
  return "warning"
}

function alertsForSeverity(
  items: OverviewAlert[],
  severity: OverviewAlertSeverity
): OverviewAlert[] {
  return items.filter((a) => a.severity === severity)
}

function rowClassName(severity: OverviewAlertSeverity) {
  return cn(
    "flex h-[60px] items-center gap-[10px] px-[22px] text-[14px] leading-snug text-[#111827]",
    severity === "warning" && "bg-white even:bg-[#fff8f2]",
    severity === "alert" && "bg-white even:bg-[#f5f9ff]",
    severity === "error" && "bg-white even:bg-[#fef2f2]"
  )
}

function RowIcon({ severity }: { severity: OverviewAlertSeverity }) {
  return (
    <AlertSeverityIcon severity={severity} className="size-[18px] shrink-0" />
  )
}

const tabsListClassName =
  "flex h-[40px] w-[190px] shrink-0 items-center gap-[6px] rounded-[6px] border-0 bg-[#f2f5fa] p-[5px]"

const tabsTriggerClassName =
  "h-full flex-1 gap-[6px] rounded-[4px] border-0 px-[10px] py-[6px] text-[12px] leading-none font-medium text-[#111827] transition-colors data-[state=active]:bg-white data-[state=active]:shadow-[0px_0px_1px_rgba(0,0,0,0.06)]"

function emptyTabMessage(severity: OverviewAlertSeverity): string {
  if (severity === "warning") return "No warnings. All good."
  if (severity === "alert") return "No alerts. All good."
  return "No errors. All clear."
}

function AlertTabPanel({
  items,
  severity,
}: {
  items: OverviewAlert[]
  severity: OverviewAlertSeverity
}) {
  const reduceMotion = useReducedMotion()

  if (items.length === 0) {
    return (
      <motion.p
        initial={reduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex min-h-0 flex-1 items-center justify-center py-6 text-center text-sm text-muted-foreground"
      >
        {emptyTabMessage(severity)}
      </motion.p>
    )
  }

  return (
    <motion.div
      variants={overviewStaggerContainer}
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      className="flex flex-col"
    >
      <AnimatePresence initial={false}>
        {items.map((alert) => (
          <motion.div
            key={alert.id}
            variants={overviewStaggerItem}
            layout={!reduceMotion}
            initial={reduceMotion ? false : { opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, x: 6 }}
            className={rowClassName(alert.severity)}
          >
            <RowIcon severity={alert.severity} />
            <span className="min-w-0 flex-1 truncate font-normal">
              {alert.message}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  )
}

export function OverviewAlertsCard({ alerts }: OverviewAlertsCardProps) {
  const reduceMotion = useReducedMotion()
  const counts = useMemo(() => countBySeverity(alerts), [alerts])
  const defaultTab = useMemo(() => defaultSeverityTab(counts), [counts])

  const bySeverity = useMemo(
    () => ({
      warning: alertsForSeverity(alerts, "warning"),
      alert: alertsForSeverity(alerts, "alert"),
      error: alertsForSeverity(alerts, "error"),
    }),
    [alerts]
  )

  const tabsResetKey = useMemo(
    () =>
      [
        counts.warning,
        counts.alert,
        counts.error,
        ...alerts.map((a) => `${a.id}:${a.severity}`),
      ].join("|"),
    [alerts, counts]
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
          "flex h-full min-h-[272px] flex-col"
        )}
      >
        <Tabs
          key={tabsResetKey}
          defaultValue={defaultTab}
          className="flex h-full min-h-0 flex-col gap-0"
        >
          <CardHeader className="flex h-[66px] shrink-0 flex-row items-center justify-between gap-2 border-b border-[#dde1e6] px-[22px] py-0">
            <CardTitle
              className={cn(v2SectionHeadingClassName, "min-w-0 shrink")}
            >
              Alerts
            </CardTitle>
            <TabsList className={tabsListClassName}>
              <TabsTrigger
                value="warning"
                className={tabsTriggerClassName}
                aria-label={`Warnings, ${counts.warning}`}
              >
                <AlertTriangle
                  className="size-4 shrink-0 text-orange-600"
                  aria-hidden
                />
                <span className="tabular-nums">{counts.warning}</span>
              </TabsTrigger>
              <TabsTrigger
                value="alert"
                className={tabsTriggerClassName}
                aria-label={`Alerts, ${counts.alert}`}
              >
                <Bell className="size-4 shrink-0 text-sky-600" aria-hidden />
                <span className="tabular-nums">{counts.alert}</span>
              </TabsTrigger>
              <TabsTrigger
                value="error"
                className={tabsTriggerClassName}
                aria-label={`Errors, ${counts.error}`}
              >
                <CircleAlert
                  className="size-4 shrink-0 text-red-600"
                  aria-hidden
                />
                <span className="tabular-nums">{counts.error}</span>
              </TabsTrigger>
            </TabsList>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col p-0">
            <TabsContent
              value="warning"
              className="mt-0 flex min-h-0 flex-1 flex-col gap-2 outline-none focus:outline-none focus-visible:outline-none data-[state=inactive]:hidden"
            >
              <AlertTabPanel items={bySeverity.warning} severity="warning" />
            </TabsContent>
            <TabsContent
              value="alert"
              className="mt-0 flex min-h-0 flex-1 flex-col gap-2 outline-none focus:outline-none focus-visible:outline-none data-[state=inactive]:hidden"
            >
              <AlertTabPanel items={bySeverity.alert} severity="alert" />
            </TabsContent>
            <TabsContent
              value="error"
              className="mt-0 flex min-h-0 flex-1 flex-col gap-2 outline-none focus:outline-none focus-visible:outline-none data-[state=inactive]:hidden"
            >
              <AlertTabPanel items={bySeverity.error} severity="error" />
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>
    </motion.div>
  )
}

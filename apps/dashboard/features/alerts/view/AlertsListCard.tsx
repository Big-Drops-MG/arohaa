"use client"

import { useMemo } from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"
import { AlertSeverityIcon } from "@/features/alerts/view/AlertSeverityIcon"
import {
  countAlertsBySeverity,
  emptyAlertsFilterMessage,
  filterAlertsBySeverity,
  type AlertsSeverityFilterValue,
} from "@/features/alerts/utils/alert-severity-filter"
import { useDashboardPreference } from "@/hooks/use-dashboard-preference"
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
  v2CardHeaderClassName,
  v2CardShellClassName,
  v2SectionHeadingClassName,
  v2TableBodyRowClassName,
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

type AlertsListCardProps = {
  items: OverviewAlert[]
  projectId: string
}

const filterTabs: AlertsSeverityFilterValue[] = [
  "all",
  "error",
  "warning",
  "alert",
]

function rowClassName() {
  return cn(
    v2TableBodyRowClassName,
    "flex h-[60px] items-center gap-[10px] px-[22px] text-[14px] text-[#111827]"
  )
}

function RowIcon({ severity }: { severity: OverviewAlertSeverity }) {
  return (
    <AlertSeverityIcon severity={severity} className="size-[18px] shrink-0" />
  )
}

const tabsListClassName =
  "grid h-auto min-h-[44px] w-full grid-cols-2 gap-[6px] rounded-none border-y border-[#dce5f0] bg-[#f2f5fa] px-[8px] py-[6px] sm:grid-cols-4"

const tabsTriggerClassName =
  "h-full w-full justify-center rounded-[4px] border-0 px-[15px] py-[8px] text-[13px] leading-none font-medium text-[#111827] transition-colors data-[state=active]:bg-white data-[state=active]:font-medium data-[state=active]:shadow-[0px_0px_1px_rgba(0,0,0,0.06)]"

function AlertTabPanel({
  items,
  filter,
}: {
  items: OverviewAlert[]
  filter: AlertsSeverityFilterValue
}) {
  const reduceMotion = useReducedMotion()

  if (items.length === 0) {
    return (
      <motion.p
        initial={reduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        className="py-6 text-center text-sm text-muted-foreground"
      >
        {emptyAlertsFilterMessage(filter)}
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
            className={rowClassName()}
          >
            <RowIcon severity={alert.severity} />
            <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
              <span className="min-w-0 truncate font-normal text-[#111827]">
                {alert.message}
              </span>
              {alert.dateLabel ? (
                <span className="shrink-0 text-[13px] leading-none text-[#4b5563] tabular-nums">
                  {alert.dateLabel}
                </span>
              ) : null}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  )
}

export function AlertsListCard({ items, projectId }: AlertsListCardProps) {
  const reduceMotion = useReducedMotion()
  const counts = useMemo(() => countAlertsBySeverity(items), [items])
  const [severityFilter, setSeverityFilter] = useDashboardPreference(
    projectId,
    "alerts:severity",
    (raw) =>
      raw === "warning" || raw === "alert" || raw === "error" || raw === "all"
        ? raw
        : "all"
  )

  const byFilter = useMemo(
    () =>
      Object.fromEntries(
        filterTabs.map((filter) => [
          filter,
          filterAlertsBySeverity(items, filter),
        ])
      ) as Record<AlertsSeverityFilterValue, OverviewAlert[]>,
    [items]
  )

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
        <Tabs
          value={severityFilter}
          onValueChange={(value) =>
            setSeverityFilter(value as AlertsSeverityFilterValue)
          }
          className="flex flex-col gap-0"
        >
          <CardHeader className={cn(v2CardHeaderClassName, "border-b-0")}>
            <CardTitle className={v2SectionHeadingClassName}>
              Alert Activity
            </CardTitle>
          </CardHeader>
          <TabsList className={tabsListClassName}>
            <TabsTrigger value="all" className={tabsTriggerClassName}>
              All Alerts ({items.length})
            </TabsTrigger>
            <TabsTrigger value="error" className={tabsTriggerClassName}>
              Errors ({counts.error})
            </TabsTrigger>
            <TabsTrigger value="warning" className={tabsTriggerClassName}>
              Warnings ({counts.warning})
            </TabsTrigger>
            <TabsTrigger value="alert" className={tabsTriggerClassName}>
              Alerts ({counts.alert})
            </TabsTrigger>
          </TabsList>
          <CardContent className="flex flex-col p-0">
            {filterTabs.map((filter) => (
              <TabsContent
                key={filter}
                value={filter}
                className="mt-0 flex flex-col gap-2 outline-none focus:outline-none focus-visible:outline-none data-[state=inactive]:hidden"
              >
                <AlertTabPanel items={byFilter[filter]} filter={filter} />
              </TabsContent>
            ))}
          </CardContent>
        </Tabs>
      </Card>
    </motion.div>
  )
}

"use client"

import type { ReactNode } from "react"
import { ArrowDown, TrendingUp, type LucideIcon } from "lucide-react"
import { cn } from "@workspace/ui/lib/utils"
import type { OverviewFunnelChangeVariant } from "@/features/overview/model/overview"

export type V2KpiIconTone =
  | "blue"
  | "purple"
  | "teal"
  | "amber"
  | "sky"
  | "violet"

const ICON_TONE_CLASS: Record<V2KpiIconTone, string> = {
  blue: "bg-[#e8f0ff] text-[#3b82f6]",
  purple: "bg-[#f0eafe] text-[#7c3aed]",
  teal: "bg-[#dff7f2] text-[#0d9488]",
  amber: "bg-[#fff0df] text-[#ea580c]",
  sky: "bg-[#e7f5ff] text-[#0284c7]",
  violet: "bg-[#f3e8ff] text-[#9333ea]",
}

type V2KpiCardProps = {
  label: string
  value: string
  icon?: LucideIcon
  iconTone?: V2KpiIconTone
  /** Bare icon without pastel pill background (used on Alerts summary cards). */
  bareIconClassName?: string
  change?: string
  changeVariant?: OverviewFunnelChangeVariant
  comparisonLabel?: string
  footer?: ReactNode
  active?: boolean
  onClick?: () => void
  className?: string
}

function formatDeltaText(change: string): string {
  return change.replace(/^[+-]/, "").trim()
}

export function V2KpiCard({
  label,
  value,
  icon: Icon,
  iconTone = "blue",
  bareIconClassName,
  change,
  changeVariant,
  comparisonLabel = "vs last month",
  footer,
  active = false,
  onClick,
  className,
}: V2KpiCardProps) {
  const showDelta = Boolean(change)
  const isNegative = changeVariant === "negative"
  const isNeutral = changeVariant === "neutral"

  const inner = (
    <div className="flex w-full min-w-0 flex-col">
      <div className="flex w-full items-center justify-between gap-2">
        <p
          title={label}
          className="min-w-0 flex-1 truncate text-[14px] leading-[21px] font-medium text-[#4b5563]"
        >
          {label}
        </p>

        {Icon ? (
          bareIconClassName ? (
            <Icon
              className={cn("size-[18px] shrink-0", bareIconClassName)}
              aria-hidden
            />
          ) : (
            <span
              className={cn(
                "flex size-[24px] shrink-0 items-center justify-center rounded-[5px]",
                ICON_TONE_CLASS[iconTone]
              )}
            >
              <Icon className="size-[15px]" aria-hidden />
            </span>
          )
        ) : null}
      </div>

      <div className="mt-[20px] flex w-full min-w-0 flex-col gap-[12px]">
        <p
          title={value}
          className="truncate font-heading text-[28px] leading-[1.25] font-semibold tracking-tight text-[#111827] tabular-nums"
        >
          {value}
        </p>
        {showDelta ? (
          <div className="flex min-w-0 items-center gap-[4px] text-[12px] leading-[20px] font-medium whitespace-nowrap">
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-[3px]",
                isNeutral
                  ? "text-[#4b5563]"
                  : isNegative
                    ? "text-[#dc2626]"
                    : "text-[#15803d]"
              )}
            >
              {!isNeutral ? (
                isNegative ? (
                  <ArrowDown className="size-4 shrink-0" aria-hidden />
                ) : (
                  <TrendingUp className="size-4 shrink-0" aria-hidden />
                )
              ) : null}
              <span className="tabular-nums">{formatDeltaText(change!)}</span>
            </span>
            <span className="truncate text-[#7c8a92]">{comparisonLabel}</span>
          </div>
        ) : (
          (footer ?? null)
        )}
      </div>
    </div>
  )

  const shellClassName = cn(
    "flex h-full w-full cursor-default flex-col justify-start rounded-[20px] border bg-white p-[20px] text-left transition-[border-color,box-shadow] outline-none",
    active ? "border-[#3b82f6] ring-1 ring-[#3b82f6]/25" : "border-[#dde1e6]",
    onClick && "focus-visible:ring-2 focus-visible:ring-[#3b82f6]/40",
    className
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={shellClassName}
      >
        {inner}
      </button>
    )
  }

  return <div className={shellClassName}>{inner}</div>
}

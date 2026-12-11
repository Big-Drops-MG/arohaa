import { cn } from "@workspace/ui/lib/utils"
import type { ExperimentTableHighlight } from "@/features/experiments/model/experiments"
import {
  v2TableBodyCellClassName,
  v2TableBodyRowClassName,
  v2TableHeaderCellClassName,
  v2TableHeaderRowClassName,
} from "@/features/overview/view/overview-card-density"
import type { TrafficBreakdownTable } from "@/features/traffic/model/traffic"

type ExperimentsBreakdownTableViewProps = {
  table: TrafficBreakdownTable
  emptyMessage?: string
  highlight?: ExperimentTableHighlight
}

function isBoldRow(
  row: Record<string, string>,
  highlight: ExperimentTableHighlight | undefined
): boolean {
  const variantId = row.variantId?.trim()
  if (!variantId || !highlight?.boldRowVariantIds?.length) return false
  return highlight.boldRowVariantIds.includes(variantId)
}

function isBoldCell(
  columnId: string,
  highlight: ExperimentTableHighlight | undefined
): boolean {
  if (!highlight?.boldColumnIds?.length) return false
  return highlight.boldColumnIds.includes(columnId)
}

export function ExperimentsBreakdownTableView({
  table,
  emptyMessage = "No data for this period.",
  highlight,
}: ExperimentsBreakdownTableViewProps) {
  const { columns, rows } = table

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[280px] border-collapse text-[14px]">
        <thead>
          <tr className={v2TableHeaderRowClassName}>
            {columns.map((col) => (
              <th
                key={col.id}
                scope="col"
                className={cn(
                  v2TableHeaderCellClassName,
                  col.align === "right" ? "text-right" : "text-left",
                  isBoldCell(col.id, highlight) && "font-bold text-[#111827]"
                )}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-[22px] py-8 text-center text-sm text-[#4b5563]"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row, rowIndex) => {
              const boldRow = isBoldRow(row, highlight)

              return (
                <tr
                  key={`${rowIndex}-${row[columns[0]?.id ?? "row"]}`}
                  className={v2TableBodyRowClassName}
                >
                  {columns.map((col) => (
                    <td
                      key={col.id}
                      className={cn(
                        v2TableBodyCellClassName,
                        col.align === "right"
                          ? "text-right tabular-nums"
                          : "text-left",
                        boldRow || isBoldCell(col.id, highlight)
                          ? "font-semibold"
                          : "font-normal"
                      )}
                    >
                      {row[col.id] ?? "-"}
                    </td>
                  ))}
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}

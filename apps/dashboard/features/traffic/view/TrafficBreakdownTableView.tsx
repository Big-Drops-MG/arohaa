import { cn } from "@workspace/ui/lib/utils"
import {
  v2TableBodyCellClassName,
  v2TableBodyRowClassName,
  v2TableHeaderCellClassName,
  v2TableHeaderRowClassName,
} from "@/features/overview/view/overview-card-density"
import type { TrafficBreakdownTable } from "@/features/traffic/model/traffic"
import { sortTrafficTableRows } from "@/features/traffic/utils/sort-traffic-table-rows"

type TrafficBreakdownTableViewProps = {
  table: TrafficBreakdownTable
  emptyMessage?: string
  sortByColumnId?: string | null
}

export function TrafficBreakdownTableView({
  table,
  emptyMessage = "No data for this period.",
  sortByColumnId,
}: TrafficBreakdownTableViewProps) {
  const { columns, rows } = sortTrafficTableRows(table, sortByColumnId)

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
                  col.align === "right" ? "text-right" : "text-left"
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
            rows.map((row, rowIndex) => (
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
                        : "text-left"
                    )}
                  >
                    {row[col.id] ?? "-"}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

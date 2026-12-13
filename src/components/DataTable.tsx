import type { SqlValue } from '../types/schema'
import { formatValue } from '../lib/display'
import { cn } from './ui'

export function ResultTable({
  columns,
  rows,
  compact,
  maxHeight,
  className,
  emptyLabel = 'No rows returned.',
}: {
  columns: string[]
  rows: SqlValue[][]
  compact?: boolean
  maxHeight?: string
  className?: string
  emptyLabel?: string
}) {
  if (rows.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-dashed border-line bg-panel-2/50 px-4 py-8 text-[11px] text-muted-2">
        {emptyLabel}
      </div>
    )
  }
  return (
    <div
      className={cn('overflow-auto rounded-lg border border-line bg-panel', className)}
      style={maxHeight ? { maxHeight } : undefined}
    >
      <table className="w-full border-collapse text-left text-[11px]">
        <thead className="sticky top-0 z-10 bg-panel-2/95 backdrop-blur">
          <tr>
            <th className="w-9 border-b border-line px-2 py-1.5 text-right text-[10px] font-medium text-muted-2">
              #
            </th>
            {columns.map((column, index) => (
              <th
                key={`${column}-${index}`}
                className={cn(
                  'whitespace-nowrap border-b border-line px-2.5 py-1.5 text-[11px] font-semibold text-ink',
                  compact && 'py-1',
                )}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="group border-b border-line/70 last:border-0 hover:bg-panel-2/70">
              <td className="w-9 px-2 py-1 text-right font-mono text-[10px] tabular-nums text-muted-2">
                {rowIndex + 1}
              </td>
              {row.map((value, cellIndex) => (
                <td
                  key={cellIndex}
                  className={cn(
                    'max-w-[28rem] truncate whitespace-nowrap px-2.5 text-ink',
                    compact ? 'py-1' : 'py-1.5',
                    value === null && 'font-mono text-[10px] italic text-muted-2',
                    typeof value === 'number' && 'num-mono text-[10px]',
                  )}
                  title={formatValue(value, { long: true })}
                >
                  {formatValue(value)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

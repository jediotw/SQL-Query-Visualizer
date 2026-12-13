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
      <div className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-xs text-slate-400">
        {emptyLabel}
      </div>
    )
  }
  return (
    <div
      className={cn('overflow-auto rounded-lg border border-slate-200 bg-white', className)}
      style={maxHeight ? { maxHeight } : undefined}
    >
      <table className="w-full border-collapse text-left text-xs">
        <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur">
          <tr>
            <th className="w-9 border-b border-slate-200 px-2 py-1.5 text-right text-[10px] font-medium text-slate-400">
              #
            </th>
            {columns.map((column, index) => (
              <th
                key={`${column}-${index}`}
                className={cn(
                  'whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5 font-semibold text-slate-600',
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
            <tr key={rowIndex} className="group border-b border-slate-100 last:border-0 hover:bg-slate-50/70">
              <td className="w-9 px-2 py-1 text-right text-[10px] tabular-nums text-slate-300">{rowIndex + 1}</td>
              {row.map((value, cellIndex) => (
                <td
                  key={cellIndex}
                  className={cn(
                    'max-w-[28rem] truncate whitespace-nowrap px-2.5 text-slate-700',
                    compact ? 'py-1' : 'py-1.5',
                    value === null && 'italic text-slate-400',
                    typeof value === 'number' && 'num-mono text-[11px]',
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

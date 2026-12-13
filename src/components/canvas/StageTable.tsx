import { motion } from 'framer-motion'
import type { StageRow, TraceStage } from '../../types/trace'
import { useStudio } from '../../store/studio'
import { formatValue, STATUS_META, describeRow } from '../../lib/display'
import { cn } from '../ui'

const ROW_LIMIT = 160

export function StageTable({
  stage,
  rows,
  showRank,
  maxRows = ROW_LIMIT,
  className,
}: {
  stage: TraceStage
  rows?: StageRow[]
  showRank?: boolean
  maxRows?: number
  className?: string
}) {
  const selectRow = useStudio((s) => s.selectRow)
  const selectedRow = useStudio((s) => s.selectedRow)
  const visibleRows = (rows ?? stage.rows).slice(0, maxRows)
  const total = (rows ?? stage.rows).length
  const showStatus = stage.rows.some((row) => row.status !== 'kept') || stage.kind !== 'from'
  const showEvaluation = stage.kind === 'where' || stage.kind === 'having'

  return (
    <div className={cn('overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card', className)}>
      <div className="overflow-auto" style={{ maxHeight: '46vh' }}>
        <table className="w-full border-collapse text-left text-[11px]">
          <thead className="sticky top-0 z-20 bg-slate-50/95 backdrop-blur">
            <tr>
              <th className="w-10 border-b border-slate-200 px-2 py-1.5 text-right text-[9px] font-medium uppercase tracking-wide text-slate-400">
                {showRank ? 'Rank' : '#'}
              </th>
              {showStatus && (
                <th className="w-24 border-b border-slate-200 px-2 py-1.5 text-[9px] font-medium uppercase tracking-wide text-slate-400">
                  Status
                </th>
              )}
              {stage.columns.map((column) => (
                <th
                  key={column.key}
                  className="min-w-[82px] whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5"
                  title={column.expression ?? column.label}
                >
                  <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-700">
                    {column.primaryKey && <span className="h-1.5 w-1.5 rounded-full bg-blue-500" title="Primary key" />}
                    {column.foreignKey && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" title="Foreign key" />}
                    {column.label}
                  </div>
                  <div className="font-mono text-[8px] font-normal text-slate-400">
                    {column.table ? `${column.table}.` : ''}
                    {column.expression && stage.kind === 'select' ? column.expression : column.type ?? ''}
                  </div>
                </th>
              ))}
              {showEvaluation && (
                <th className="min-w-[110px] border-b border-slate-200 px-2 py-1.5 text-[9px] font-medium uppercase tracking-wide text-slate-400">
                  Condition
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, index) => {
              const meta = STATUS_META[row.status]
              const active = selectedRow?.stageId === stage.id && selectedRow.rowId === row.id
              return (
                <motion.tr
                  key={row.id}
                  layout="position"
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, delay: Math.min(index, 12) * 0.006 }}
                  onClick={() => selectRow(stage.id, row.id)}
                  className={cn(
                    'cursor-pointer border-b border-slate-100 transition-colors last:border-0',
                    meta.row,
                    active && 'bg-blue-50 ring-1 ring-inset ring-blue-300',
                  )}
                  title={row.note ?? describeRow(row, 4)}
                >
                  <td className="w-10 px-2 py-1 text-right align-top font-mono text-[9px] tabular-nums text-slate-300">
                    {showRank ? row.sortRank ?? index + 1 : index + 1}
                  </td>
                  {showStatus && (
                    <td className="px-2 py-1 align-top">
                      <span className={cn('inline-flex items-center gap-1 text-[9px] font-medium', meta.text)}>
                        <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
                        {meta.label}
                      </span>
                    </td>
                  )}
                  {stage.columns.map((column, cellIndex) => {
                    const cell = row.cells.find((item) => item.key === column.key) ?? row.cells[cellIndex]
                    const value = cell?.value ?? null
                    return (
                      <td
                        key={column.key}
                        className={cn(
                          'max-w-[17rem] truncate whitespace-nowrap px-2.5 py-1 align-top',
                          value === null ? 'font-mono text-[10px] italic text-slate-400' : 'text-slate-700',
                          typeof value === 'number' && 'num-mono text-[10px]',
                        )}
                        title={cell?.expression ? `${cell.expression} = ${formatValue(value, { long: true })}` : formatValue(value, { long: true })}
                      >
                        {formatValue(value)}
                      </td>
                    )
                  })}
                  {showEvaluation && (
                    <td className="max-w-[15rem] px-2 py-1 align-top">
                      {row.evaluation ? (
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              'rounded px-1 py-0.5 font-mono text-[8px] font-semibold',
                              row.evaluation.truth === 'TRUE'
                                ? 'bg-emerald-100 text-emerald-700'
                                : row.evaluation.truth === 'FALSE'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-slate-100 text-slate-500',
                            )}
                          >
                            {row.evaluation.result}
                          </span>
                          <span className="truncate font-mono text-[8px] text-slate-400">
                            {row.evaluation.actualExpression ?? row.evaluation.expression}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[9px] text-slate-300">group</span>
                      )}
                    </td>
                  )}
                </motion.tr>
              )
            })}
            {visibleRows.length === 0 && (
              <tr>
                <td
                  colSpan={stage.columns.length + 2 + (showStatus ? 1 : 0) + (showEvaluation ? 1 : 0)}
                  className="px-3 py-10 text-center text-[11px] text-slate-400"
                >
                  No rows reach this step.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-3 py-1.5 text-[9px] text-slate-400">
        <span>
          {total === 0
            ? 'Empty relation'
            : `Showing ${Math.min(visibleRows.length, total)} of ${total} row${total === 1 ? '' : 's'}`}
        </span>
        <span className="hidden items-center gap-1 sm:flex">
          Click a row to trace its journey
          <span className="text-slate-300">→</span>
        </span>
      </div>
    </div>
  )
}

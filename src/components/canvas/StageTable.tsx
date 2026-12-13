import { useMemo, type KeyboardEvent } from 'react'
import { motion } from 'framer-motion'
import { KeyRound, Link2, Rows3, Table2 } from 'lucide-react'
import type { StageRow, TraceStage } from '../../types/trace'
import { useStudio } from '../../store/studio'
import { formatValue, STATUS_META, describeRow } from '../../lib/display'
import { cn } from '../ui'

const ROW_LIMIT = 160

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function containsIdentifier(haystack: string, identifier: string): boolean {
  if (!identifier) return false
  const pattern = new RegExp(`(^|[^A-Za-z0-9_])${escapeRegExp(identifier)}([^A-Za-z0-9_]|$)`, 'i')
  return pattern.test(haystack)
}

/**
 * Columns that the current clause actually touches. We read the clause SQL and
 * the per-row evaluations so the emphasis stays grounded in the real query
 * rather than guessing from the column list.
 */
function findAffectedColumns(stage: TraceStage): Set<string> {
  const parts: string[] = [stage.sqlFragment]
  for (const row of stage.rows) {
    if (!row.evaluation) continue
    parts.push(row.evaluation.expression, row.evaluation.actualExpression ?? '')
  }
  if (stage.meta?.groupColumns) parts.push(...stage.meta.groupColumns)
  if (stage.meta?.sortLabels) parts.push(...stage.meta.sortLabels)
  if (stage.meta?.selectExpressions) parts.push(...stage.meta.selectExpressions.map((item) => item.label))

  const haystack = parts.join(' ')
  const affected = new Set<string>()
  for (const column of stage.columns) {
    if (containsIdentifier(haystack, column.label)) affected.add(column.key)
    if (column.table && containsIdentifier(haystack, `${column.table}.${column.label}`)) affected.add(column.key)
  }
  if (stage.kind === 'join') {
    for (const column of stage.columns) {
      if (column.primaryKey || column.foreignKey) affected.add(column.key)
    }
  }
  return affected
}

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
  const sourceRows = rows ?? stage.rows
  const visibleRows = sourceRows.slice(0, maxRows)
  const total = sourceRows.length
  const showStatus = stage.rows.some((row) => row.status !== 'kept') || stage.kind !== 'from'
  const showEvaluation = stage.kind === 'where' || stage.kind === 'having'
  const affected = useMemo(() => findAffectedColumns(stage), [stage])
  const neutrals = !showStatus

  const tables = Array.from(new Set(stage.columns.map((column) => column.table).filter(Boolean))) as string[]
  const relationLabel =
    tables.length === 0 ? 'Computed relation' : tables.length === 1 ? tables[0] : tables.join(' + ')

  const onRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: StageRow) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    selectRow(stage.id, row.id)
  }

  return (
    <div className={cn('overflow-hidden rounded-xl border border-line bg-panel shadow-card', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-panel-2 text-muted">
            <Table2 size={11} />
          </span>
          <span className="truncate font-mono text-[11px] font-semibold text-ink">{relationLabel}</span>
          <span className="hidden rounded border border-line bg-panel-2 px-1 py-0.5 text-[9px] font-medium uppercase tracking-wide text-muted-2 sm:inline">
            {stage.opLabel} output
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-[10px] text-muted-2">
          <span className="inline-flex items-center gap-1">
            <Rows3 size={10} /> {total}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="font-mono">{stage.columns.length}</span> cols
          </span>
        </div>
      </div>

      <div className="overflow-auto" style={{ maxHeight: '46vh' }}>
        <table className="w-full border-collapse text-left text-[11px]">
          <thead className="sticky top-0 z-20 bg-panel-2/95 backdrop-blur">
            <tr>
              <th className="w-10 border-b border-line px-2 py-1.5 text-right text-[9px] font-medium uppercase tracking-wide text-muted-2">
                {showRank ? 'Rank' : '#'}
              </th>
              {showStatus && (
                <th className="w-24 border-b border-line px-2 py-1.5 text-[9px] font-medium uppercase tracking-wide text-muted-2">
                  Status
                </th>
              )}
              {stage.columns.map((column) => {
                const focused = affected.has(column.key)
                return (
                  <th
                    key={column.key}
                    className={cn(
                      'min-w-[88px] whitespace-nowrap border-b border-line px-2.5 py-1.5 transition-colors',
                      focused && 'col-focus',
                    )}
                    title={[column.expression ?? column.label, column.type, column.primaryKey ? 'Primary key' : null, column.foreignKey ? 'Foreign key' : null]
                      .filter(Boolean)
                      .join(' · ')}
                  >
                    <div className="flex items-center gap-1.5">
                      {column.primaryKey && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded bg-pk/10 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-pk"
                          title="Primary key"
                        >
                          <KeyRound size={8} /> PK
                        </span>
                      )}
                      {column.foreignKey && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded bg-fk/10 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-fk"
                          title="Foreign key"
                        >
                          <Link2 size={8} /> FK
                        </span>
                      )}
                      <span className={cn('text-[11px] font-semibold', focused ? 'text-accent' : 'text-ink')}>
                        {column.label}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[9px] font-normal text-muted-2">
                      {column.table && <span className="truncate">{column.table}</span>}
                      {column.type && (
                        <span className="rounded bg-panel-2 px-1 text-[9px] uppercase tracking-wide">
                          {column.type}
                        </span>
                      )}
                      {column.expression && stage.kind === 'select' && (
                        <span className="truncate text-accent">{column.expression}</span>
                      )}
                    </div>
                  </th>
                )
              })}
              {showEvaluation && (
                <th className="min-w-[130px] border-b border-line px-2 py-1.5 text-[9px] font-medium uppercase tracking-wide text-muted-2">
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
                  onKeyDown={(event) => onRowKeyDown(event, row)}
                  tabIndex={0}
                  aria-selected={active}
                  className={cn(
                    'group cursor-pointer border-b border-line/70 transition-colors last:border-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
                    row.status === 'kept' && neutrals && 'odd:bg-panel-2/40 hover:bg-panel-2',
                    row.status === 'kept' && !neutrals && 'hover:bg-emerald-50/60',
                    row.status !== 'kept' && meta.row,
                    active && '!bg-accent-weak ring-2 ring-inset ring-accent-line',
                  )}
                  title={row.note ?? describeRow(row, 4)}
                >
                  <td className="w-10 px-2 py-1 text-right align-top font-mono text-[9px] tabular-nums text-muted-2">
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
                    const focused = affected.has(column.key)
                    return (
                      <td
                        key={column.key}
                        className={cn(
                          'max-w-[17rem] truncate whitespace-nowrap px-2.5 py-1 align-top transition-colors',
                          value === null ? 'font-mono text-[10px] italic text-muted-2' : 'text-ink',
                          typeof value === 'number' && 'num-mono text-[10px]',
                          focused && 'col-focus',
                        )}
                        title={
                          cell?.expression
                            ? `${cell.expression} = ${formatValue(value, { long: true })}`
                            : formatValue(value, { long: true })
                        }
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
                              'rounded px-1 py-0.5 font-mono text-[9px] font-semibold',
                              row.evaluation.truth === 'TRUE'
                                ? 'bg-emerald-100 text-emerald-700'
                                : row.evaluation.truth === 'FALSE'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-panel-2 text-muted',
                            )}
                          >
                            {row.evaluation.truth}
                          </span>
                          <span className="truncate font-mono text-[9px] text-muted-2">
                            {row.evaluation.actualExpression ?? row.evaluation.expression}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[9px] text-muted-2">group</span>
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
                  className="px-3 py-10 text-center text-[11px] text-muted-2"
                >
                  No rows reach this step.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-line bg-panel-2/60 px-3 py-1.5 text-[10px] text-muted-2">
        <span>
          {total === 0
            ? 'Empty relation'
            : `Showing ${Math.min(visibleRows.length, total)} of ${total} row${total === 1 ? '' : 's'}`}
        </span>
        <span className="hidden items-center gap-1 sm:flex">
          Click a row to trace its journey
          <span className="text-muted-2">→</span>
        </span>
      </div>
    </div>
  )
}

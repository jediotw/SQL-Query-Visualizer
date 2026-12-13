import { motion } from 'framer-motion'
import { ChevronRight, FolderTree, Layers3 } from 'lucide-react'
import type { TraceStage } from '../../types/trace'
import { useStudio } from '../../store/studio'
import { cn } from '../ui'
import { formatValue } from '../../lib/display'

export function GroupInspector({ stage }: { stage: TraceStage }) {
  const selectRow = useStudio((s) => s.selectRow)
  const selectedRow = useStudio((s) => s.selectedRow)
  const groups = stage.groups ?? []
  const isHaving = stage.kind === 'having'
  const implicit = stage.meta?.implicitGroup

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-card">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
          <FolderTree size={13} />
        </div>
        <div className="text-[11px] text-slate-600">
          <span className="font-semibold text-slate-800">{stage.summary.output}</span>{' '}
          {implicit ? 'implicit group' : `group${stage.summary.output === 1 ? '' : 's'}`} from{' '}
          <span className="font-semibold text-slate-800">{stage.summary.input}</span> input rows
        </div>
        <span className="ml-auto font-mono text-[9px] text-slate-400">
          {implicit ? 'all rows → 1 row' : 'each group → 1 future row'}
        </span>
      </div>

      <div className={cn('grid gap-2', groups.length > 1 ? 'md:grid-cols-2' : 'grid-cols-1')}>
        {groups.map((group, index) => {
          const rejected = group.status === 'rejected'
          const evaluation = group.evaluation
          return (
            <motion.div
              key={group.id}
              layout
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, delay: Math.min(index, 10) * 0.012 }}
              className={cn(
                'overflow-hidden rounded-xl border bg-white shadow-card',
                rejected ? 'border-rose-200 bg-rose-50/30' : 'border-slate-200',
              )}
            >
              <div
                className={cn(
                  'flex items-center gap-2 border-b px-2.5 py-1.5',
                  rejected ? 'border-rose-100 bg-rose-50/60' : 'border-slate-100 bg-slate-50/60',
                )}
              >
                <span
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-md font-mono text-[9px] font-semibold',
                    rejected ? 'bg-rose-100 text-rose-600' : 'bg-violet-100 text-violet-700',
                  )}
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-[10px] font-semibold text-slate-700">{group.keyDisplay}</div>
                  <div className="text-[8px] uppercase tracking-wide text-slate-400">
                    {group.count} member row{group.count === 1 ? '' : 's'}
                  </div>
                </div>
                {evaluation && (
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 font-mono text-[8px] font-semibold',
                      evaluation.truth === 'TRUE'
                        ? 'bg-emerald-100 text-emerald-700'
                        : evaluation.truth === 'FALSE'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    {evaluation.result}
                  </span>
                )}
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wide',
                    rejected ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-700',
                  )}
                >
                  {rejected ? 'Removed' : 'Kept'}
                </span>
              </div>
              {group.note && <div className="px-2.5 py-1.5 text-[9px] leading-4 text-slate-500">{group.note}</div>}
              {evaluation && (
                <div className="mx-2.5 mb-1.5 truncate rounded bg-slate-900/90 px-2 py-1 font-mono text-[8px] text-slate-100">
                  {evaluation.actualExpression ?? evaluation.expression} → {evaluation.result}
                </div>
              )}
              {!isHaving && group.rows.length > 0 && (
                <div className="border-t border-slate-100">
                  {group.rows.slice(0, 4).map((row) => {
                    const active = selectedRow?.stageId === stage.id && selectedRow.rowId === row.id
                    const preview = row.cells
                      .filter((cell) => cell.value !== null)
                      .slice(0, 3)
                      .map((cell) => `${cell.label} = ${formatValue(cell.value)}`)
                      .join(' · ')
                    return (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => selectRow(stage.id, row.id)}
                        className={cn(
                          'flex w-full items-center gap-1 border-b border-slate-50 px-2.5 py-1 text-left transition-colors last:border-0 hover:bg-blue-50/50',
                          active && 'bg-blue-50',
                        )}
                      >
                        <Layers3 size={9} className="shrink-0 text-slate-300" />
                        <span className="truncate font-mono text-[9px] text-slate-500">{preview || 'all NULL'}</span>
                        <ChevronRight size={9} className="ml-auto shrink-0 text-slate-300" />
                      </button>
                    )
                  })}
                  {group.rows.length > 4 && (
                    <div className="px-2.5 py-1 text-[8px] text-slate-400">
                      +{group.rows.length - 4} more member rows
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )
        })}
      </div>

      {groups.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center text-[11px] text-slate-400">
          No groups were formed at this step.
        </div>
      )}

      {isHaving && (
        <div className="rounded-lg border border-amber-100 bg-amber-50/60 px-2.5 py-2 text-[9px] leading-4 text-amber-700">
          HAVING evaluates the aggregate once per completed group. A FALSE group disappears entirely; individual rows
          are never reconsidered here.
        </div>
      )}
    </div>
  )
}

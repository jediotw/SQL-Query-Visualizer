import { useMemo } from 'react'
import {
  ArrowDown,
  ArrowRight,
  Fingerprint,
  GitBranch,
  History,
  KeyRound,
  Link2,
  MousePointerClick,
  X,
} from 'lucide-react'
import { useStudio } from '../../store/studio'
import { Badge, Button, EmptyState, cn } from '../ui'
import { formatValue, STATUS_META } from '../../lib/display'
import type { StageRow, TraceStage } from '../../types/trace'

export function RowPanel() {
  const trace = useStudio((s) => s.trace)
  const selectedRow = useStudio((s) => s.selectedRow)
  const clearSelectedRow = useStudio((s) => s.clearSelectedRow)

  const found = useMemo(() => {
    if (!trace || !selectedRow) return null
    const stage = trace.stages.find((entry) => entry.id === selectedRow.stageId)
    if (!stage) return null
    const row =
      stage.rows.find((entry) => entry.id === selectedRow.rowId) ??
      stage.groups?.flatMap((group) => group.rows).find((entry) => entry.id === selectedRow.rowId)
    if (!row) return null
    return { stage, row }
  }, [trace, selectedRow])

  if (!found) {
    return (
      <div className="space-y-2.5">
        <EmptyState
          icon={<MousePointerClick size={20} />}
          title="No row selected"
          body="Click any row in the canvas to inspect its values, lineage, and full journey through the query."
        />
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
          <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            <History size={11} /> What you will see
          </div>
          <ul className="mt-1.5 space-y-1 text-[10px] leading-4 text-slate-500">
            <li>• The row’s current values and source-table lineage.</li>
            <li>• Each transformation event, in logical order.</li>
            <li>• The exact predicate evaluation that kept or removed it.</li>
            <li>• Parent keys that connect it back to stored records.</li>
          </ul>
        </div>
      </div>
    )
  }

  const { stage, row } = found
  const meta = STATUS_META[row.status]
  const rejectedEvent = [...row.history].reverse().find((event) => event.outcome === 'rejected' || event.outcome === 'padded')

  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={meta.tone} dot>{meta.label}</Badge>
              <Badge tone="slate">{stage.opLabel}</Badge>
              {row.sortRank && <Badge tone="blue">rank {row.sortRank}</Badge>}
            </div>
            <div className="mt-1.5 text-[11px] font-semibold text-slate-800">{stage.title}</div>
            <div className="mt-0.5 font-mono text-[9px] text-slate-400">{row.id}</div>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={clearSelectedRow} title="Clear selection">
            <X size={13} />
          </Button>
        </div>
        {row.note && <p className="mt-2 rounded-md bg-slate-50 px-2 py-1.5 text-[10px] leading-4 text-slate-600">{row.note}</p>}
        {row.status === 'rejected' && rejectedEvent && (
          <div className="mt-2 rounded-md border border-rose-100 bg-rose-50/60 px-2 py-1.5 text-[10px] leading-4 text-rose-700">
            <span className="font-semibold">Removed at {rejectedEvent.title}:</span> {rejectedEvent.detail}
          </div>
        )}
      </div>

      {row.evaluation && <EvaluationCard evaluation={row.evaluation} />}

      <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-card">
        <div className="mb-1.5 flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          <Fingerprint size={11} /> Current values
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {row.cells.map((cell, index) => (
            <div key={`${cell.key}-${index}`} className="flex items-baseline justify-between gap-2 border-b border-slate-50 py-0.5">
              <span className="flex min-w-0 items-center gap-1 truncate font-mono text-[9px] text-slate-400">
                {cell.primaryKey && <KeyRound size={8} className="text-blue-500" />}
                {cell.foreignKey && <Link2 size={8} className="text-amber-500" />}
                {cell.table ? `${cell.table}.` : ''}
                {cell.label}
              </span>
              <span
                className={cn(
                  'max-w-[55%] truncate font-mono text-[10px]',
                  cell.value === null ? 'italic text-slate-400' : 'font-medium text-slate-700',
                )}
                title={formatValue(cell.value, { long: true })}
              >
                {formatValue(cell.value)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-card">
        <div className="mb-2 flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          <History size={11} /> Row journey
        </div>
        <div className="space-y-0">
          {row.history.length === 0 && (
            <div className="rounded-md border border-dashed border-slate-200 bg-slate-50/50 px-2 py-2 text-[10px] text-slate-400">
              This row enters directly from the source table; no transformations yet.
            </div>
          )}
          {row.history.map((event, index) => {
            const tone =
              event.outcome === 'rejected'
                ? 'bg-rose-500'
                : event.outcome === 'padded'
                  ? 'bg-violet-500'
                  : event.outcome === 'matched'
                    ? 'bg-blue-500'
                    : event.outcome === 'grouped'
                      ? 'bg-violet-500'
                      : 'bg-emerald-500'
            return (
              <div key={`${event.stageId}-${index}`} className="relative flex gap-2 pb-2 last:pb-0">
                <div className="flex w-3 shrink-0 flex-col items-center">
                  <span className={cn('mt-1 h-1.5 w-1.5 rounded-full ring-2 ring-white', tone)} />
                  {index < row.history.length - 1 && <span className="w-px flex-1 bg-slate-200" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="font-mono text-[9px] font-semibold text-slate-600">{event.title}</span>
                    <span className="rounded bg-slate-100 px-1 py-0 font-mono text-[8px] text-slate-400">
                      {event.outcome}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[9px] leading-4 text-slate-500">{event.detail}</div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-card">
        <div className="mb-2 flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          <GitBranch size={11} /> Source lineage
        </div>
        <div className="space-y-1.5">
          {row.lineage.length === 0 && (
            <div className="text-[10px] leading-4 text-slate-400">
              No source lineage is attached. This row may be a synthetic group or an empty aggregate result.
            </div>
          )}
          {row.lineage.map((entry, index) => (
            <div key={`${entry.table}-${entry.alias}-${String(entry.primaryKey)}-${index}`} className="rounded-lg border border-slate-200 bg-slate-50/50 p-2">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-700 ring-1 ring-slate-200">
                  {entry.table}
                </span>
                <span className="font-mono text-[8px] text-slate-400">AS {entry.alias}</span>
                <span className="ml-auto inline-flex items-center gap-1 font-mono text-[8px] text-blue-600">
                  <KeyRound size={8} /> {String(entry.primaryKey)}
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5">
                {Object.entries(entry.row).map(([key, value]) => (
                  <div key={key} className="flex items-baseline justify-between gap-1.5">
                    <span className="font-mono text-[8px] text-slate-400">{key}</span>
                    <span
                      className={cn(
                        'max-w-[55%] truncate font-mono text-[9px]',
                        value === null ? 'italic text-slate-400' : 'text-slate-600',
                      )}
                    >
                      {formatValue(value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-1.5 px-1 text-[9px] text-slate-400">
        <MousePointerClick size={10} /> Select rows in earlier stages to walk the same record backward.
      </div>
    </div>
  )
}

function EvaluationCard({ evaluation }: { evaluation: NonNullable<StageRow['evaluation']> }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-card">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          <ArrowDown size={11} /> Condition evaluation
        </div>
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
          {evaluation.truth}
        </span>
      </div>
      <div className="rounded-md bg-slate-900 px-2 py-1.5 font-mono text-[9px] leading-5 text-slate-100">
        <span className="text-slate-400">{evaluation.actualExpression ?? evaluation.expression}</span>
        <span className="mx-1 text-slate-500">→</span>
        <span className="font-semibold text-white">{evaluation.result}</span>
      </div>
      {evaluation.details && evaluation.details.length > 0 && (
        <div className="mt-1.5 space-y-1">
          {evaluation.details.map((detail, index) => (
            <div key={`${detail.expression}-${index}`} className="flex items-center justify-between gap-2 rounded border border-slate-100 bg-slate-50/60 px-1.5 py-1">
              <span className="truncate font-mono text-[8px] text-slate-500">{detail.expression}</span>
              <span className="inline-flex items-center gap-1 font-mono text-[8px] text-slate-700">
                <ArrowRight size={8} className="text-slate-300" /> {detail.result}
              </span>
            </div>
          ))}
        </div>
      )}
      <p className="mt-1.5 text-[9px] leading-4 text-slate-400">
        Only TRUE survives a WHERE or ON condition. FALSE and UNKNOWN are both excluded.
      </p>
    </div>
  )
}

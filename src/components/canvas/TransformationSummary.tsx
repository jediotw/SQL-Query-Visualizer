import type { ReactNode } from 'react'
import { ArrowRight, ArrowRightLeft, ChevronDown } from 'lucide-react'
import type { StageRow, TraceStage } from '../../types/trace'
import { STAGE_META } from '../../lib/stageMeta'
import { describeRow } from '../../lib/display'
import { cn } from '../ui'

export function rowsInRelation<T extends Pick<StageRow, 'status'>>(rows: readonly T[]): T[] {
  return rows.filter((row) => row.status !== 'rejected' && row.status !== 'duplicate')
}

/**
 * A compact before/after report for one pipeline stage. The summary row is
 * always visible; the preview opens on demand so the canvas stays calm.
 */
export function TransformationSummary({
  stage,
  previous,
  masked = false,
}: {
  stage: TraceStage
  previous: TraceStage | null
  masked?: boolean
}) {
  const meta = STAGE_META[stage.kind]
  const input = stage.summary.input
  const output = stage.summary.output
  const removed = stage.summary.removed
  const delta = output - input
  const beforeLabel = previous ? previous.opLabel : stage.kind === 'from' ? 'stored table' : 'input relation'
  const beforeRows = stage.kind === 'from' ? stage.rows : previous ? rowsInRelation(previous.rows) : []
  const beforeCount = previous?.summary.output ?? stage.summary.input
  const afterRows = rowsInRelation(stage.rows)

  const stats: Array<{ label: string; value: ReactNode; tone?: 'accent' | 'rose' }> = [
    { label: 'Rows in', value: input },
    { label: 'Rows out', value: masked ? '?' : output, tone: 'accent' },
  ]
  if (!masked && removed > 0) stats.push({ label: 'Removed', value: removed, tone: 'rose' })
  if (!masked && delta > 0) stats.push({ label: 'Added', value: delta, tone: 'accent' })

  return (
    <details className="group overflow-hidden rounded-xl border border-line bg-panel shadow-card">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-2">
          <span className={cn('flex h-5 w-5 items-center justify-center rounded', meta.soft, meta.text)}>
            <ArrowRightLeft size={11} />
          </span>
          Before &amp; after
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="num-mono text-[12px] font-medium text-muted">{input}</span>
          <ArrowRight size={12} className="text-muted-2" />
          <span className={cn('num-mono text-[13px] font-semibold', masked ? 'text-muted-2' : 'text-accent')}>
            {masked ? '?' : output}
          </span>
          <span className="text-[10px] text-muted-2">rows</span>
          {!masked && removed > 0 && (
            <span className="ml-1 rounded bg-rose-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-rose-700">
              −{removed}
            </span>
          )}
          {!masked && delta > 0 && (
            <span className="ml-1 rounded bg-accent-weak px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
              +{delta}
            </span>
          )}
          <ChevronDown size={13} className="ml-0.5 shrink-0 text-muted-2 transition-transform group-open:rotate-180" />
        </div>
      </summary>

      <div className="border-t border-line px-3 py-2.5">
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
          <MiniRelation label={`Before · ${beforeLabel}`} rows={beforeRows} rowCount={beforeCount} muted={masked} />
          <div className="hidden items-center justify-center px-1 sm:flex">
            <span className={cn('flex h-7 w-7 items-center justify-center rounded-full', meta.soft, meta.text)}>
              <ArrowRight size={13} />
            </span>
          </div>
          <MiniRelation
            label={`After · ${stage.opLabel}`}
            rows={masked ? [] : afterRows}
            rowCount={masked ? '?' : output}
            muted={masked}
          />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {stats.map((stat) => (
            <span
              key={stat.label}
              className="inline-flex items-baseline gap-1 rounded-md border border-line bg-panel-2/60 px-1.5 py-0.5 text-[10px] text-muted-2"
            >
              {stat.label}
              <span
                className={cn(
                  'num-mono text-[11px] font-semibold',
                  stat.tone === 'accent' ? 'text-accent' : stat.tone === 'rose' ? 'text-rose-600' : 'text-ink',
                )}
              >
                {stat.value}
              </span>
            </span>
          ))}
          <span className="ml-auto truncate rounded-md border border-line bg-panel-2/60 px-1.5 py-0.5 font-mono text-[9px] text-muted-2">
            {stage.sqlFragment}
          </span>
        </div>
      </div>
    </details>
  )
}

function MiniRelation({
  label,
  rows,
  rowCount,
  muted,
}: {
  label: string
  rows: TraceStage['rows']
  rowCount: number | '?'
  muted?: boolean
}) {
  const preview = rows.slice(0, 3)
  return (
    <div className="min-w-0 rounded-lg border border-line bg-panel-2/40 p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-2">{label}</span>
        <span className="shrink-0 font-mono text-[9px] text-muted-2">{rowCount} rows</span>
      </div>
      <div className="mt-1 space-y-0.5">
        {muted ? (
          <div className="rounded bg-panel px-1.5 py-1 text-[10px] text-muted-2">Hidden until you reveal this step.</div>
        ) : preview.length === 0 ? (
          <div className="rounded bg-panel px-1.5 py-1 text-[10px] text-muted-2">No rows</div>
        ) : (
          preview.map((row, index) => (
            <div
              key={row.id}
              className="flex items-center gap-1.5 rounded bg-panel px-1.5 py-0.5 text-[10px] text-ink"
            >
              <span className="w-3 shrink-0 text-right font-mono text-[9px] text-muted-2">{index + 1}</span>
              <span className="truncate">{describeRow(row, 2) || row.id}</span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

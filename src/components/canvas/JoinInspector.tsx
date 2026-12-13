import { ArrowRight, GitMerge, Link2, Sigma } from 'lucide-react'
import type { QuerySpec } from '../../types/query'
import type { TraceStage } from '../../types/trace'
import { useStudio } from '../../store/studio'
import { Badge, cn } from '../ui'
import { formatValue } from '../../lib/display'

export function JoinInspector({ stage, spec }: { stage: TraceStage; spec: QuerySpec }) {
  const dataset = useStudio((s) => s.dataset)
  const meta = stage.meta
  const rightRows = meta?.joinTable ? dataset?.tables[meta.joinTable]?.rows.length ?? 0 : 0
  const leftRows = stage.summary.input
  const joinType = meta?.joinType ?? 'INNER'
  const rightName = meta?.joinAlias ?? meta?.joinTable ?? 'right'
  const outer = joinType === 'LEFT' || joinType === 'RIGHT' || joinType === 'FULL'
  const cross = joinType === 'CROSS'

  const tiles = [
    { label: 'Left rows', value: leftRows, tone: 'text-slate-700' },
    { label: 'Right rows', value: rightRows, tone: 'text-slate-700' },
    { label: 'Pairs tested', value: meta?.pairsTested ?? 0, tone: 'text-blue-700' },
    { label: 'Matched pairs', value: meta?.matchedPairs ?? 0, tone: 'text-emerald-700' },
    { label: 'NULL extended', value: meta?.nullExtended ?? 0, tone: 'text-violet-700' },
  ]

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white">
            <Sigma size={14} className="text-slate-400" />
          </div>
          <div className="min-w-0">
            <div className="text-[9px] uppercase tracking-wide text-slate-400">Left relation</div>
            <div className="truncate font-mono text-[11px] font-semibold text-slate-700">
              {spec.from?.alias ?? 'left'}
            </div>
            <div className="text-[9px] text-slate-400">{leftRows} rows entering the join</div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center gap-1 px-1">
          <div className="flex items-center gap-1.5">
            <div className="h-px w-6 bg-slate-200" />
            <Badge tone={outer ? 'violet' : cross ? 'amber' : 'blue'} dot>
              {joinType}
            </Badge>
            <ArrowRight size={12} className="text-slate-300" />
          </div>
          <div className="max-w-[16rem] truncate rounded bg-slate-900 px-2 py-1 font-mono text-[9px] text-slate-100">
            {cross ? 'every pair' : stage.sqlFragment.replace(/^(FULL OUTER |LEFT |RIGHT )?JOIN [^ ]+ ON /, '')}
          </div>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white">
            <GitMerge size={14} className="text-blue-500" />
          </div>
          <div className="min-w-0">
            <div className="text-[9px] uppercase tracking-wide text-slate-400">Right relation</div>
            <div className="truncate font-mono text-[11px] font-semibold text-slate-700">{rightName}</div>
            <div className="text-[9px] text-slate-400">{rightRows} rows available to match</div>
          </div>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-lg border border-slate-100 bg-slate-50/50 px-2.5 py-1.5">
            <div className="text-[8px] uppercase tracking-wide text-slate-400">{tile.label}</div>
            <div className={cn('num-mono text-sm font-semibold', tile.tone)}>{formatValue(tile.value)}</div>
          </div>
        ))}
      </div>

      {outer && (meta?.nullExtended ?? 0) > 0 && (
        <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-violet-100 bg-violet-50/70 px-2.5 py-2 text-[10px] leading-4 text-violet-700">
          <Link2 size={12} className="mt-0.5 shrink-0" />
          <span>
            {meta?.nullExtended} row{meta?.nullExtended === 1 ? '' : 's'} had no counterpart. The outer join preserves
            them and pads the missing side with <span className="font-mono font-semibold">NULL</span>.
          </span>
        </div>
      )}
      {cross && (
        <div className="mt-2 rounded-lg border border-amber-100 bg-amber-50/70 px-2.5 py-2 text-[10px] leading-4 text-amber-700">
          A CROSS JOIN generates the Cartesian product: {leftRows} × {rightRows} ={' '}
          <span className="font-mono font-semibold">{leftRows * rightRows}</span> candidate rows.
        </div>
      )}
    </div>
  )
}

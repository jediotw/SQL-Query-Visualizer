import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Eye,
  Filter,
  GitMerge,
  Info,
  Layers,
  ListOrdered,
  RotateCcw,
  Sparkles,
  Table2,
  Wand2,
} from 'lucide-react'
import { useStudio } from '../../store/studio'
import { Badge, Button, EmptyState, Tooltip, cn } from '../ui'
import { STAGE_TONE, formatValue, plural } from '../../lib/display'
import type { TraceStage } from '../../types/trace'
import { StageTable } from './StageTable'
import { JoinInspector } from './JoinInspector'
import { GroupInspector } from './GroupInspector'
import { PredictionGate } from './PredictionGate'

const FLOW = ['FROM', 'JOIN', 'WHERE', 'GROUP BY', 'HAVING', 'SELECT', 'DISTINCT', 'ORDER BY', 'LIMIT']

export function StageCanvas() {
  const trace = useStudio((s) => s.trace)
  const traceError = useStudio((s) => s.traceError)
  const spec = useStudio((s) => s.spec)
  const dataset = useStudio((s) => s.dataset)!
  const activeStageIndex = useStudio((s) => s.activeStageIndex)
  const predictionMode = useStudio((s) => s.predictionMode)
  const revealedStages = useStudio((s) => s.revealedStages)
  const whatIfTrace = useStudio((s) => s.whatIfTrace)
  const whatIfError = useStudio((s) => s.whatIfError)
  const disabledOps = useStudio((s) => s.disabledOps)
  const clearWhatIf = useStudio((s) => s.clearWhatIf)
  const setInspectorTab = useStudio((s) => s.setInspectorTab)
  const showToast = useStudio((s) => s.showToast)
  const resetQuery = useStudio((s) => s.resetQuery)
  const chooseStartTable = useStudio((s) => s.chooseStartTable)

  if (traceError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-500">
          <AlertCircle size={19} />
        </div>
        <div className="max-w-md text-center">
          <h3 className="text-sm font-semibold text-slate-900">This query cannot be visualized yet</h3>
          <p className="mt-1.5 text-xs leading-5 text-slate-500">{traceError}</p>
          <p className="mt-1 text-[10px] leading-4 text-slate-400">
            Adjust the builder on the left, or switch to SQL editor mode in the dock to run the raw statement in
            SQLite.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={resetQuery}>
          <RotateCcw size={13} /> Reset query
        </Button>
      </div>
    )
  }

  if (!trace || trace.stages.length === 0) {
    return (
      <WelcomeCanvas
        onStart={chooseStartTable}
        datasetTables={dataset.tableOrder}
        rowCounts={Object.fromEntries(dataset.tableOrder.map((name) => [name, dataset.tables[name]?.rows.length ?? 0]))}
      />
    )
  }

  const stage = trace.stages[Math.min(activeStageIndex, trace.stages.length - 1)]
  const masked =
    predictionMode && stage.kind !== 'from' && !revealedStages.includes(stage.id)
  const baseline = trace.finalRows.length
  const variant = whatIfTrace?.finalRows.length

  const copySql = async () => {
    try {
      await navigator.clipboard.writeText(stage.sqlFragment)
      showToast('Step SQL copied.')
    } catch {
      showToast('Clipboard is not available in this browser.')
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="slate">Step {activeStageIndex + 1} of {trace.stages.length}</Badge>
              <Badge tone={STAGE_TONE[stage.kind] ?? 'slate'} dot>
                {stage.opLabel}
              </Badge>
              {stage.kind === 'join' && <Badge tone="blue">{stage.meta?.joinType}</Badge>}
              {stage.kind === 'group' && stage.meta?.implicitGroup && <Badge tone="amber">implicit</Badge>}
            </div>
            <h2 className="mt-1.5 text-[15px] font-semibold tracking-tight text-slate-900">{stage.title}</h2>
            <p className="mt-0.5 max-w-xl text-[11px] leading-5 text-slate-500">{stage.question}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <SummaryChip label="in" value={stage.summary.input} />
            <ArrowRight size={12} className="text-slate-300" />
            <SummaryChip label="out" value={masked ? '?' : stage.summary.output} accent />
            {!masked && stage.summary.removed > 0 && (
              <SummaryChip label="removed" value={stage.summary.removed} tone="rose" />
            )}
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1">
            <span className="shrink-0 font-mono text-[8px] font-semibold uppercase tracking-wide text-slate-400">
              SQL
            </span>
            <code className="truncate font-mono text-[10px] text-slate-700">{stage.sqlFragment}</code>
          </div>
          <Tooltip label="Copy this step’s SQL">
            <Button variant="ghost" size="icon-sm" className="text-slate-400" onClick={copySql}>
              <Copy size={12} />
            </Button>
          </Tooltip>
        </div>

        {!masked && stage.summary.detail && (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[9px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Info size={9} /> {stage.summary.detail}
            </span>
            {stage.kind === 'where' && <WhereCounts stage={stage} />}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-[#f8fafc] px-3 py-3">
        <AnimatePresence mode="wait">
          <motion.div
            key={stage.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.16 }}
            className="space-y-2.5"
          >
            {(disabledOps.length > 0 || whatIfError) && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-[10px] text-indigo-800">
                <Sparkles size={12} />
                {whatIfError ? (
                  <span>What-if variant could not run: {whatIfError}</span>
                ) : (
                  <span>
                    What-if preview is active: removing{' '}
                    <span className="font-mono font-semibold">{disabledOps.join(', ')}</span> changes the final result
                    from <span className="font-mono font-semibold">{baseline}</span> to{' '}
                    <span className="font-mono font-semibold">{variant ?? '—'}</span> rows.
                  </span>
                )}
                <div className="ml-auto flex items-center gap-1">
                  <Button variant="ghost" size="xs" className="text-indigo-700" onClick={() => setInspectorTab('practice')}>
                    Compare
                  </Button>
                  <Button variant="ghost" size="xs" className="text-indigo-500" onClick={clearWhatIf}>
                    Clear
                  </Button>
                </div>
              </div>
            )}

            {stage.warnings?.map((warning) => (
              <div key={warning} className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[10px] leading-4 text-amber-800">
                <AlertCircle size={12} className="mt-0.5 shrink-0" /> {warning}
              </div>
            ))}

            {masked && <PredictionGate key={stage.id} stage={stage} />}

            {!masked && (
              <StageBody stage={stage} spec={spec} />
            )}

            <StatusLegend stage={stage} />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

function StageBody({ stage, spec }: { stage: TraceStage; spec: ReturnType<typeof useStudio.getState>['spec'] }) {
  switch (stage.kind) {
    case 'from':
      return (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[10px] text-slate-500 shadow-card">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-slate-500">
              <Table2 size={12} />
            </div>
            <span>
              A full scan turns every stored row into an input row. No filtering, grouping, or projection has happened
              yet.
            </span>
            <span className="ml-auto font-mono text-[9px] text-slate-400">
              {plural(stage.rows.length, 'row')} × {plural(stage.columns.length, 'column')}
            </span>
          </div>
          <StageTable stage={stage} />
        </div>
      )
    case 'join':
      return (
        <div className="space-y-2.5">
          <JoinInspector stage={stage} spec={spec} />
          <StageTable stage={stage} />
        </div>
      )
    case 'where':
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label="Input rows" value={stage.summary.input} />
            <StatCard label="TRUE · kept" value={stage.summary.output} tone="emerald" />
            <StatCard
              label="FALSE"
              value={stage.rows.filter((row) => row.evaluation?.truth === 'FALSE').length}
              tone="rose"
            />
            <StatCard
              label="UNKNOWN"
              value={stage.rows.filter((row) => row.evaluation?.truth === 'UNKNOWN').length}
              tone="slate"
            />
          </div>
          <StageTable stage={stage} />
        </div>
      )
    case 'group':
      return <GroupInspector stage={stage} />
    case 'having':
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Input groups" value={stage.summary.input} />
            <StatCard label="Kept groups" value={stage.summary.output} tone="emerald" />
            <StatCard label="Removed groups" value={stage.summary.removed} tone="rose" />
          </div>
          <GroupInspector stage={stage} />
        </div>
      )
    case 'select':
      return (
        <div className="space-y-2.5">
          {stage.meta?.selectExpressions && (
            <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-card">
              <div className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                Projection
              </div>
              <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                {stage.meta.selectExpressions.map((expression) => (
                  <div
                    key={`${expression.label}-${expression.expression}`}
                    className="flex items-center gap-1.5 rounded-md border border-slate-100 bg-slate-50/60 px-2 py-1"
                  >
                    <code className="truncate font-mono text-[9px] text-slate-600">{expression.expression}</code>
                    <ArrowRight size={9} className="shrink-0 text-slate-300" />
                    <span className="truncate font-mono text-[9px] font-semibold text-blue-700">
                      {expression.label}
                    </span>
                    {expression.aggregate && <Badge tone="violet" className="ml-auto px-1 py-0 text-[7px]">agg</Badge>}
                  </div>
                ))}
              </div>
            </div>
          )}
          <StageTable stage={stage} />
        </div>
      )
    case 'distinct':
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Projected rows" value={stage.summary.input} />
            <StatCard label="Unique rows" value={stage.summary.output} tone="emerald" />
            <StatCard label="Duplicates removed" value={stage.meta?.distinctRemoved ?? 0} tone="amber" />
          </div>
          <StageTable stage={stage} />
        </div>
      )
    case 'order':
      return (
        <div className="space-y-2.5">
          {stage.meta?.sortLabels && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-card">
              <ListOrdered size={13} className="text-blue-500" />
              <span className="text-[10px] text-slate-500">Sort keys, applied left to right:</span>
              {stage.meta.sortLabels.map((label, index) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-100 bg-blue-50 px-1.5 py-0.5 font-mono text-[9px] text-blue-700"
                >
                  <span className="text-blue-400">{index + 1}</span>
                  {label}
                </span>
              ))}
              <span className="ml-auto font-mono text-[9px] text-slate-400">
                membership unchanged · position changed
              </span>
            </div>
          )}
          <StageTable stage={stage} showRank />
        </div>
      )
    case 'limit':
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Rows before slice" value={stage.summary.input} />
            <StatCard label="Offset skipped" value={stage.meta?.offset ?? 0} tone="amber" />
            <StatCard label="Rows returned" value={stage.summary.output} tone="emerald" />
          </div>
          <StageTable stage={stage} />
        </div>
      )
    default:
      return <StageTable stage={stage} />
  }
}

function StatCard({ label, value, tone }: { label: string; value: number; tone?: 'emerald' | 'rose' | 'amber' | 'slate' }) {
  const toneClass = {
    emerald: 'text-emerald-700',
    rose: 'text-rose-600',
    amber: 'text-amber-600',
    slate: 'text-slate-600',
  }
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 shadow-card">
      <div className="text-[8px] font-medium uppercase tracking-wide text-slate-400">{label}</div>
      <div className={cn('num-mono text-sm font-semibold', tone ? toneClass[tone] : 'text-slate-800')}>{value}</div>
    </div>
  )
}

function SummaryChip({ label, value, tone, accent }: { label: string; value: number | string; tone?: 'rose'; accent?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-baseline gap-1 rounded-md border px-1.5 py-0.5 text-[9px]',
        accent
          ? 'border-blue-200 bg-blue-50 text-blue-700'
          : tone === 'rose'
            ? 'border-rose-200 bg-rose-50 text-rose-600'
            : 'border-slate-200 bg-slate-50 text-slate-500',
      )}
    >
      {label}
      <span className="num-mono text-[11px] font-semibold">{value}</span>
    </span>
  )
}

function WhereCounts({ stage }: { stage: TraceStage }) {
  const trueCount = stage.rows.filter((row) => row.evaluation?.truth === 'TRUE').length
  const falseCount = stage.rows.filter((row) => row.evaluation?.truth === 'FALSE').length
  const unknownCount = stage.rows.filter((row) => row.evaluation?.truth === 'UNKNOWN').length
  return (
    <span className="inline-flex items-center gap-2 font-mono">
      <span className="text-emerald-600">{trueCount} TRUE</span>
      <span className="text-rose-500">{falseCount} FALSE</span>
      <span className="text-slate-400">{unknownCount} UNKNOWN</span>
    </span>
  )
}

function StatusLegend({ stage }: { stage: TraceStage }) {
  const statuses = new Set(stage.rows.map((row) => row.status))
  const items: Array<{ color: string; label: string }> = []
  if (statuses.has('kept')) items.push({ color: 'bg-emerald-500', label: 'kept / survives' })
  if (statuses.has('rejected')) items.push({ color: 'bg-rose-500', label: 'removed' })
  if (statuses.has('duplicate')) items.push({ color: 'bg-amber-500', label: 'duplicate' })
  if (statuses.has('matched')) items.push({ color: 'bg-blue-500', label: 'matched pair' })
  if (statuses.has('null-extended')) items.push({ color: 'bg-violet-500', label: 'NULL extended' })
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-1 text-[9px] text-slate-400">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1">
          <span className={cn('h-1.5 w-1.5 rounded-full', item.color)} />
          {item.label}
        </span>
      ))}
      <span className="ml-auto inline-flex items-center gap-2">
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> PK
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> FK
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="font-mono italic text-slate-400">NULL</span> missing
        </span>
      </span>
    </div>
  )
}

function WelcomeCanvas({
  onStart,
  datasetTables,
  rowCounts,
}: {
  onStart: (table: string) => void
  datasetTables: string[]
  rowCounts: Record<string, number>
}) {
  const labels: Record<string, string> = {
    authors: 'People who write books',
    books: 'Titles and prices',
    sales: 'Transaction facts',
    reviews: 'Ratings and comments',
  }
  return (
    <div className="h-full overflow-y-auto bg-[#f8fafc] p-4 sm:p-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-blue-600">
            <Wand2 size={13} /> Start here
          </div>
          <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">Build your first transformation</h2>
          <p className="mt-1.5 max-w-xl text-xs leading-5 text-slate-500">
            Choose a source table. The studio will walk through SQL’s logical order — FROM, JOIN, WHERE, GROUP BY,
            HAVING, SELECT, DISTINCT, ORDER BY, LIMIT — and show the real rows at every step.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1">
            {FLOW.map((step, index) => (
              <span key={step} className="inline-flex items-center gap-1">
                <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[8px] font-medium text-slate-500">
                  {step}
                </span>
                {index < FLOW.length - 1 && <span className="text-[9px] text-slate-300">→</span>}
              </span>
            ))}
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {datasetTables.map((table) => (
              <button
                key={table}
                type="button"
                onClick={() => onStart(table)}
                className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left shadow-sm transition-all hover:-translate-y-px hover:border-blue-300 hover:shadow-card"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 group-hover:border-blue-200 group-hover:bg-blue-50 group-hover:text-blue-600">
                  <Layers size={14} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[11px] font-semibold text-slate-800">{table}</div>
                  <div className="text-[9px] text-slate-400">
                    {labels[table] ?? 'Table'} · {rowCounts[table] ?? 0} rows
                  </div>
                </div>
                <ArrowRight size={13} className="text-slate-300 group-hover:text-blue-500" />
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-card">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-700">
              <Sparkles size={12} className="text-blue-500" /> Learning tools
            </div>
            <ul className="mt-2 space-y-1.5 text-[10px] leading-4 text-slate-500">
              <li className="flex gap-1.5"><Eye size={11} className="mt-0.5 shrink-0 text-slate-400" /> Predict the output before revealing a step.</li>
              <li className="flex gap-1.5"><Filter size={11} className="mt-0.5 shrink-0 text-slate-400" /> Ask “why this row?” and trace its full journey.</li>
              <li className="flex gap-1.5"><GitMerge size={11} className="mt-0.5 shrink-0 text-slate-400" /> Compare operations side by side in SQLite.</li>
            </ul>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-card">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-700">
              <Check size={12} className="text-emerald-500" /> Honest by design
            </div>
            <p className="mt-2 text-[10px] leading-4 text-slate-500">
              This is a logical relational pipeline, not a claim about SQLite’s physical query plan. Unsupported
              constructs are rejected with an explanation instead of being faked.
            </p>
            <div className="mt-2 rounded-md bg-slate-50 px-2 py-1.5 font-mono text-[9px] text-slate-500">
              SELECT · FROM · JOIN · WHERE · GROUP BY · HAVING · DISTINCT · ORDER BY · LIMIT
            </div>
          </div>
        </div>

        <EmptyState
          compact
          icon={<GitMerge size={18} />}
          title="Already know SQL?"
          body="Open the SQL tab in the dock below, paste a SELECT statement, and press Run. It will be parsed into the same pipeline."
        />
      </div>
    </div>
  )
}

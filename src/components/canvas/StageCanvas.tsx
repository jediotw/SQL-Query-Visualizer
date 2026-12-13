import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Eye,
  Filter,
  GitMerge,
  Info,
  ListOrdered,
  RotateCcw,
  Sparkles,
  Table2,
  Wand2,
} from 'lucide-react'
import { useStudio } from '../../store/studio'
import { Badge, Button, EmptyState, Tooltip, cn } from '../ui'
import { plural } from '../../lib/display'
import { PIPELINE_ORDER, STAGE_META, type StageInfo } from '../../lib/stageMeta'
import type { TraceStage } from '../../types/trace'
import { StageTable } from './StageTable'
import { TransformationSummary } from './TransformationSummary'
import { JoinInspector } from './JoinInspector'
import { GroupInspector } from './GroupInspector'
import { PredictionGate } from './PredictionGate'

export function StageCanvas() {
  const trace = useStudio((s) => s.trace)
  const traceError = useStudio((s) => s.traceError)
  const spec = useStudio((s) => s.spec)
  const dataset = useStudio((s) => s.dataset)!
  const activeStageIndex = useStudio((s) => s.activeStageIndex)
  const setActiveStageIndex = useStudio((s) => s.setActiveStageIndex)
  const setDockTab = useStudio((s) => s.setDockTab)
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
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-app p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-500">
          <AlertCircle size={20} />
        </div>
        <div className="max-w-md text-center">
          <h3 className="text-[15px] font-semibold text-ink-strong">This query cannot be visualized yet</h3>
          <p className="mt-1.5 text-[12px] leading-5 text-muted">{traceError}</p>
          <p className="mt-1 text-[11px] leading-5 text-muted-2">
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
  const stageMeta = STAGE_META[stage.kind]
  const StageIcon = stageMeta.icon
  const previous = activeStageIndex > 0 ? trace.stages[activeStageIndex - 1] : null
  const next = trace.stages[activeStageIndex + 1] ?? null
  const nextMeta = next ? STAGE_META[next.kind] : null
  const masked = predictionMode && stage.kind !== 'from' && !revealedStages.includes(stage.id)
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
    <div className="flex h-full min-h-0 flex-col bg-app">
      <div className="border-b border-line bg-panel px-4 py-3">
        <div className="flex items-start gap-2.5">
          <span className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', stageMeta.soft, stageMeta.text)}>
            <StageIcon size={17} strokeWidth={2.2} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="slate">Step {activeStageIndex + 1} of {trace.stages.length}</Badge>
              <Badge tone={stageMeta.tone} dot>
                {stage.opLabel}
              </Badge>
              {stage.kind === 'join' && <Badge tone="blue">{stage.meta?.joinType}</Badge>}
              {stage.kind === 'group' && stage.meta?.implicitGroup && <Badge tone="amber">implicit</Badge>}
            </div>
            <h2 className="mt-1 text-[16px] font-semibold tracking-tight text-ink-strong">{stage.title}</h2>
            <p className="mt-0.5 max-w-2xl text-[12px] leading-5 text-muted">{stage.question}</p>
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-lg border border-line bg-panel-2/70 px-2 py-1">
            <span className="shrink-0 font-mono text-[9px] font-semibold uppercase tracking-wide text-muted-2">
              SQL
            </span>
            <code className="truncate font-mono text-[10px] text-ink">{stage.sqlFragment}</code>
          </div>
          <Tooltip label="Copy this step’s SQL">
            <Button variant="ghost" size="icon-sm" className="text-muted" onClick={copySql} aria-label="Copy step SQL">
              <Copy size={12} />
            </Button>
          </Tooltip>
        </div>

        {!masked && stage.summary.detail && (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-muted-2">
            <span className="inline-flex items-center gap-1">
              <Info size={10} /> {stage.summary.detail}
            </span>
            {stage.kind === 'where' && <WhereCounts stage={stage} />}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        <AnimatePresence mode="wait">
          <motion.div
            key={stage.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="space-y-2.5"
          >
            {(disabledOps.length > 0 || whatIfError) && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-accent-line bg-accent-weak px-3 py-2 text-[11px] text-ink">
                <Sparkles size={12} className="shrink-0 text-accent" />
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
                  <Button variant="ghost" size="xs" className="text-accent" onClick={() => setInspectorTab('practice')}>
                    Compare
                  </Button>
                  <Button variant="ghost" size="xs" className="text-accent" onClick={clearWhatIf}>
                    Clear
                  </Button>
                </div>
              </div>
            )}

            {stage.warnings?.map((warning) => (
              <div
                key={warning}
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] leading-5 text-amber-800"
              >
                <AlertCircle size={12} className="mt-0.5 shrink-0" /> {warning}
              </div>
            ))}

            <TransformationSummary stage={stage} previous={previous} masked={masked} />

            {masked && <PredictionGate key={stage.id} stage={stage} />}

            {!masked && <StageBody stage={stage} spec={spec} />}

            <StatusLegend stage={stage} />

            <NextStepCard
              next={next}
              nextMeta={nextMeta}
              onContinue={() => setActiveStageIndex(activeStageIndex + 1)}
              onResult={() => setDockTab('result')}
            />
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
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-[11px] leading-5 text-muted shadow-card">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-panel-2 text-muted">
              <Table2 size={12} />
            </div>
            <span>
              A full scan turns every stored row into an input row. No filtering, grouping, or projection has happened
              yet.
            </span>
            <span className="ml-auto font-mono text-[10px] text-muted-2">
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
            <div className="rounded-xl border border-line bg-panel p-2.5 shadow-card">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-2">
                Projection
              </div>
              <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                {stage.meta.selectExpressions.map((expression) => (
                  <div
                    key={`${expression.label}-${expression.expression}`}
                    className="flex items-center gap-1.5 rounded-md border border-line bg-panel-2/60 px-2 py-1"
                  >
                    <code className="truncate font-mono text-[10px] text-muted">{expression.expression}</code>
                    <ArrowRight size={9} className="shrink-0 text-muted-2" />
                    <span className="truncate font-mono text-[10px] font-semibold text-accent">
                      {expression.label}
                    </span>
                    {expression.aggregate && <Badge tone="violet" className="ml-auto px-1 py-0 text-[9px]">agg</Badge>}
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
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 shadow-card">
              <ListOrdered size={13} className="text-accent" />
              <span className="text-[11px] text-muted">Sort keys, applied left to right:</span>
              {stage.meta.sortLabels.map((label, index) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1 rounded-md border border-accent-line bg-accent-weak px-1.5 py-0.5 font-mono text-[10px] text-accent"
                >
                  <span className="text-accent">{index + 1}</span>
                  {label}
                </span>
              ))}
              <span className="ml-auto font-mono text-[10px] text-muted-2">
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
    emerald: 'text-emerald-600',
    rose: 'text-rose-600',
    amber: 'text-amber-600',
    slate: 'text-ink',
  }
  return (
    <div className="rounded-xl border border-line bg-panel px-2.5 py-2 shadow-card">
      <div className="text-[9px] font-medium uppercase tracking-wide text-muted-2">{label}</div>
      <div className={cn('num-mono text-[16px] font-semibold leading-tight', tone ? toneClass[tone] : 'text-ink')}>{value}</div>
    </div>
  )
}

function NextStepCard({
  next,
  nextMeta,
  onContinue,
  onResult,
}: {
  next: TraceStage | null
  nextMeta: StageInfo | null
  onContinue: () => void
  onResult: () => void
}) {
  if (!next || !nextMeta) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-line bg-panel px-3 py-2.5 shadow-card">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
          <CheckCircle2 size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-600">Pipeline complete</div>
          <div className="truncate text-[11px] text-ink">The final relation is ready to compare and explore.</div>
          <div className="truncate text-[10px] text-muted-2">Check it against SQLite, or ask a what-if question in Practice.</div>
        </div>
        <Button variant="secondary" size="xs" className="shrink-0" onClick={onResult}>
          Result <ArrowRight size={11} />
        </Button>
      </div>
    )
  }

  const Icon = nextMeta.icon
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-line bg-panel px-3 py-2.5 shadow-card">
      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', nextMeta.soft, nextMeta.text)}>
        <Icon size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-2">Up next</div>
        <div className="truncate text-[11px] font-medium text-ink">
          {nextMeta.label} · {next.title}
        </div>
        <div className="truncate text-[10px] text-muted-2">{nextMeta.description}</div>
      </div>
      <Button variant="secondary" size="xs" className="shrink-0" onClick={onContinue}>
        Continue <ArrowRight size={11} />
      </Button>
    </div>
  )
}

function WhereCounts({ stage }: { stage: TraceStage }) {
  const trueCount = stage.rows.filter((row) => row.evaluation?.truth === 'TRUE').length
  const falseCount = stage.rows.filter((row) => row.evaluation?.truth === 'FALSE').length
  const unknownCount = stage.rows.filter((row) => row.evaluation?.truth === 'UNKNOWN').length
  return (
    <span className="inline-flex items-center gap-2 font-mono text-[10px]">
      <span className="text-emerald-600">{trueCount} TRUE</span>
      <span className="text-rose-500">{falseCount} FALSE</span>
      <span className="text-muted-2">{unknownCount} UNKNOWN</span>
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
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-1 text-[10px] text-muted-2">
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
          <span className="font-mono italic text-muted-2">NULL</span> missing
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
    <div className="h-full overflow-y-auto bg-app p-4 sm:p-6">
      <div className="mx-auto max-w-3xl space-y-3">
        <section className="rounded-2xl border border-line bg-panel p-5 shadow-card">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
            <Wand2 size={13} /> Start here
          </div>
          <h2 className="mt-2 text-[19px] font-semibold tracking-tight text-ink-strong">
            Build your first transformation
          </h2>
          <p className="mt-1.5 max-w-xl text-[12px] leading-5 text-muted">
            Choose a source table. The studio walks through SQL’s logical order and shows the real rows at every step.
          </p>

          <ol className="mt-3 flex flex-wrap items-center gap-1" aria-label="Logical SQL order">
            {PIPELINE_ORDER.map((kind, index) => {
              const meta = STAGE_META[kind]
              const Icon = meta.icon
              return (
                <li key={kind} className="inline-flex items-center gap-1">
                  <span className="inline-flex items-center gap-1 rounded-md border border-line bg-panel-2 px-1.5 py-0.5 text-[9px] font-medium text-muted">
                    <Icon size={9} className={meta.text} strokeWidth={2.4} />
                    {meta.label}
                  </span>
                  {index < PIPELINE_ORDER.length - 1 && (
                    <ChevronRight size={11} className="text-muted-2" aria-hidden />
                  )}
                </li>
              )
            })}
          </ol>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {datasetTables.map((table) => (
              <button
                key={table}
                type="button"
                onClick={() => onStart(table)}
                className="focus-ring group flex items-center gap-2.5 rounded-xl border border-line bg-panel px-3 py-2.5 text-left shadow-card transition-colors hover:border-accent-line hover:bg-accent-weak"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-panel-2 text-muted transition-colors group-hover:border-accent-line group-hover:bg-panel group-hover:text-accent">
                  <Table2 size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-[12px] font-semibold text-ink">{table}</span>
                  <span className="block text-[10px] text-muted-2">
                    {labels[table] ?? 'Table'} · {rowCounts[table] ?? 0} rows
                  </span>
                </span>
                <ArrowRight size={13} className="text-muted-2 transition-colors group-hover:text-accent" />
              </button>
            ))}
          </div>
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-panel p-3.5 shadow-card">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <Sparkles size={12} className="text-accent" /> Learning tools
            </div>
            <ul className="mt-2 space-y-1.5 text-[11px] leading-4 text-muted">
              <li className="flex gap-1.5">
                <Eye size={11} className="mt-0.5 shrink-0 text-muted-2" /> Predict the output before revealing a step.
              </li>
              <li className="flex gap-1.5">
                <Filter size={11} className="mt-0.5 shrink-0 text-muted-2" /> Ask “why this row?” and trace its full
                journey.
              </li>
              <li className="flex gap-1.5">
                <GitMerge size={11} className="mt-0.5 shrink-0 text-muted-2" /> Compare operations side by side in
                SQLite.
              </li>
            </ul>
          </div>
          <div className="rounded-xl border border-line bg-panel p-3.5 shadow-card">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <Check size={12} className="text-emerald-600" /> Honest by design
            </div>
            <p className="mt-2 text-[11px] leading-4 text-muted">
              This is a logical relational pipeline, not a claim about SQLite’s physical query plan. Unsupported
              constructs are rejected with an explanation instead of being faked.
            </p>
            <div className="mt-2 rounded-md border border-line bg-panel-2 px-2 py-1.5 font-mono text-[9px] text-muted-2">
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

import { type ReactNode } from 'react'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Compass,
  Copy,
  GraduationCap,
  Info,
  Lightbulb,
  MousePointerClick,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react'
import { useStudio } from '../../store/studio'
import { Badge, Button, cn } from '../ui'
import { STAGE_META } from '../../lib/stageMeta'
import { STATUS_META, describeRow, plural } from '../../lib/display'
import type { EvaluationSummary, GroupTrace, StageRow, TraceStage } from '../../types/trace'

const TRUTH_CLASS: Record<EvaluationSummary['truth'], string> = {
  TRUE: 'bg-emerald-100 text-emerald-700',
  FALSE: 'bg-rose-100 text-rose-700',
  UNKNOWN: 'bg-panel-2 text-muted',
}

const WHAT_IF_OPS = new Set(['where', 'having', 'distinct', 'limit', 'order'])

export function ReasoningPanel() {
  const trace = useStudio((s) => s.trace)
  const activeStageIndex = useStudio((s) => s.activeStageIndex)
  const setActiveStageIndex = useStudio((s) => s.setActiveStageIndex)
  const previousStage = useStudio((s) => s.previousStage)
  const nextStage = useStudio((s) => s.nextStage)
  const selectedRow = useStudio((s) => s.selectedRow)
  const focusRow = useStudio((s) => s.focusRow)
  const clearSelectedRow = useStudio((s) => s.clearSelectedRow)
  const disabledOps = useStudio((s) => s.disabledOps)
  const toggleDisabledOp = useStudio((s) => s.toggleDisabledOp)
  const setDockTab = useStudio((s) => s.setDockTab)
  const showToast = useStudio((s) => s.showToast)

  if (!trace || trace.stages.length === 0) {
    return <ReasoningEmpty />
  }

  const stage = trace.stages[Math.min(activeStageIndex, trace.stages.length - 1)]
  const meta = STAGE_META[stage.kind]
  const Icon = meta.icon
  const atEnd = activeStageIndex >= trace.stages.length - 1
  const total = trace.stages.length

  const selected = findSelectedRow(stage, selectedRow)
  const selectedGroup = selected
    ? stage.groups?.find((group) => group.rows.some((row) => row.id === selected.id))
    : undefined

  const examples =
    stage.kind === 'where' || stage.kind === 'having'
      ? stage.rows.filter((row) => row.evaluation).slice(0, 4)
      : []
  const groups = stage.groups ?? []
  const canWhatIf = WHAT_IF_OPS.has(stage.kind)
  const whatIfActive = disabledOps.includes(stage.kind)

  const outLabel =
    stage.kind === 'group'
      ? 'Groups out'
      : stage.kind === 'having'
        ? 'Groups kept'
        : stage.kind === 'distinct'
          ? 'Unique rows'
          : stage.kind === 'limit'
            ? 'Rows kept'
            : 'Rows out'

  const copySql = async () => {
    try {
      await navigator.clipboard.writeText(stage.sqlFragment)
      showToast('Step SQL copied.')
    } catch {
      showToast('Clipboard is not available in this browser.')
    }
  }

  return (
    <div className="space-y-2.5">
      {/* Current step header ------------------------------------------------ */}
      <div className="rounded-xl border border-line bg-panel p-3 shadow-card">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', meta.soft, meta.text)}>
              <Icon size={17} strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-2">
                <span>Step {activeStageIndex + 1} of {total}</span>
                <span aria-hidden>·</span>
                <span className="font-mono text-accent">{meta.label}</span>
              </div>
              <h2 className="truncate text-[14px] font-semibold tracking-tight text-ink-strong">{stage.title}</h2>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={previousStage}
              disabled={activeStageIndex <= 0}
              aria-label="Previous reasoning step"
              title="Previous step"
            >
              <ArrowRight size={14} className="rotate-180" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={nextStage}
              disabled={atEnd}
              aria-label="Next reasoning step"
              title="Next step"
            >
              <ArrowRight size={14} />
            </Button>
          </div>
        </div>

        <p className="mt-2 text-[12px] leading-5 text-muted">{stage.question}</p>

        <div className="mt-2 flex items-center gap-1.5">
          <code className="min-w-0 flex-1 truncate rounded-lg border border-line bg-panel-2 px-2 py-1 font-mono text-[10px] text-ink">
            {stage.sqlFragment}
          </code>
          <Button variant="ghost" size="icon-sm" className="shrink-0 text-muted" onClick={copySql} aria-label="Copy step SQL">
            <Copy size={12} />
          </Button>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          <Stat label="Rows in" value={stage.summary.input} />
          <Stat label={outLabel} value={stage.summary.output} accent />
          <Stat label="Removed" value={stage.summary.removed} tone="rose" />
        </div>
      </div>

      {/* Selected row context ---------------------------------------------- */}
      {selected && (
        <div className="rounded-xl border border-accent-line bg-panel p-3 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
              <MousePointerClick size={11} /> Focused row
            </div>
            <Button variant="ghost" size="icon-sm" onClick={clearSelectedRow} aria-label="Clear focused row">
              <X size={13} />
            </Button>
          </div>
          <div className="mt-1 text-[12px] font-medium leading-5 text-ink">{describeRow(selected, 4) || selected.id}</div>
          {selected.note && <p className="mt-1 text-[11px] leading-4 text-muted">{selected.note}</p>}
          {selectedGroup && (
            <div className="mt-1.5 rounded-md border border-line bg-panel-2/70 px-2 py-1 text-[10px] text-muted">
              Shared group key: <span className="font-mono text-ink">{selectedGroup.keyDisplay}</span>
            </div>
          )}
          {selected.evaluation && (
            <div className="mt-2 rounded-lg border border-line bg-panel-2/70 px-2 py-1.5">
              <div className="flex items-center gap-1.5">
                <TruthBadge truth={selected.evaluation.truth} />
                <span className="truncate font-mono text-[10px] text-muted">
                  {selected.evaluation.actualExpression ?? selected.evaluation.expression}
                </span>
              </div>
              <div className="mt-1 font-mono text-[10px] text-muted-2">→ {selected.evaluation.result}</div>
            </div>
          )}
        </div>
      )}

      {/* What happened ------------------------------------------------------ */}
      <SectionCard icon={<Sparkles size={12} />} title="What happened" tone="text-accent">
        <p>{stage.explanation.happened}</p>
        {examples.length > 0 && (
          <ConditionExamples stage={stage} rows={examples} selected={selected} onFocus={focusRow} />
        )}
        {groups.length > 0 && !examples.length && (
          <GroupSamples
            groups={groups}
            selected={selected}
            onFocus={(rowId) => focusRow(stage.id, rowId)}
          />
        )}
      </SectionCard>

      {/* Fundamental rule --------------------------------------------------- */}
      <div className="rounded-xl border border-accent-line bg-panel p-3 shadow-card">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
          <GraduationCap size={12} /> Fundamental rule
        </div>
        <p className="mt-1.5 text-[12px] leading-5 text-ink">{meta.fundamental}</p>
      </div>

      {/* Why ---------------------------------------------------------------- */}
      <SectionCard icon={<Lightbulb size={12} />} title="Why it matters" tone="text-amber-600">
        <p>{stage.explanation.why}</p>
      </SectionCard>

      {/* Progressive disclosure ------------------------------------------- */}
      <Disclosure icon={<Info size={12} />} title="How it works">
        <p>{stage.explanation.how}</p>
      </Disclosure>

      {stage.explanation.without && (
        <Disclosure icon={<SkipForward size={12} />} title="What if we skipped this step?">
          <p>{stage.explanation.without}</p>
          {canWhatIf && (
            <div className="mt-2">
              <Button
                variant={whatIfActive ? 'primary' : 'secondary'}
                size="xs"
                onClick={() => toggleDisabledOp(stage.kind)}
              >
                {whatIfActive ? 'Showing result without this step' : 'Try the query without this step'}
              </Button>
            </div>
          )}
        </Disclosure>
      )}

      {stage.explanation.caution && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-700">
            <Sparkles size={11} /> Keep in mind
          </div>
          <p className="mt-1.5 text-[11px] leading-5 text-amber-800">{stage.explanation.caution}</p>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-panel-2/60 px-3 py-2">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-2">
            {atEnd ? 'Pipeline complete' : 'Next step'}
          </div>
          <div className="truncate text-[10px] text-muted">
            {atEnd ? 'Review the final result or ask a what-if question.' : 'Follow the same row into the next operation.'}
          </div>
        </div>
        {atEnd ? (
          <Button variant="secondary" size="xs" className="shrink-0" onClick={() => setDockTab('result')}>
            Result <ArrowRight size={11} />
          </Button>
        ) : (
          <Button
            variant="primary"
            size="xs"
            className="shrink-0"
            onClick={() => setActiveStageIndex(activeStageIndex + 1)}
          >
            Continue <ArrowRight size={11} />
          </Button>
        )}
      </div>

      {trace.engineNotes.length > 0 && (
        <details className="group rounded-xl border border-line bg-panel px-3 py-2">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[10px] font-medium text-muted">
            <Info size={10} /> Logical vs physical execution
            <ChevronDown size={12} className="ml-auto transition-transform group-open:rotate-180" />
          </summary>
          <ul className="mt-1.5 space-y-1">
            {trace.engineNotes.map((note) => (
              <li key={note} className="text-[10px] leading-4 text-muted-2">
                {note}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="px-1 text-[10px] text-muted-2">
        {plural(trace.stages.length, 'pipeline stage')} · generated SQL is verified in SQLite when possible.
      </div>
    </div>
  )
}

function findSelectedRow(
  stage: TraceStage,
  selectedRow: { stageId: string; rowId: string } | null,
): StageRow | undefined {
  if (!selectedRow || selectedRow.stageId !== stage.id) return undefined
  return (
    stage.rows.find((row) => row.id === selectedRow.rowId) ??
    stage.groups?.flatMap((group) => group.rows).find((row) => row.id === selectedRow.rowId)
  )
}

function Stat({
  label,
  value,
  tone,
  accent,
}: {
  label: string
  value: number
  tone?: 'rose'
  accent?: boolean
}) {
  return (
    <div className="rounded-lg border border-line bg-panel-2/60 px-2 py-1.5">
      <div className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-2">{label}</div>
      <div
        className={cn(
          'num-mono text-[15px] font-semibold leading-tight',
          tone === 'rose' ? 'text-rose-600' : accent ? 'text-accent' : 'text-ink',
        )}
      >
        {value}
      </div>
    </div>
  )
}

function TruthBadge({ truth }: { truth: EvaluationSummary['truth'] }) {
  return (
    <span className={cn('shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold', TRUTH_CLASS[truth])}>
      {truth}
    </span>
  )
}

function SectionCard({
  icon,
  title,
  tone,
  children,
}: {
  icon: ReactNode
  title: string
  tone: string
  children: ReactNode
}) {
  return (
    <section className="rounded-xl border border-line bg-panel p-3 shadow-card">
      <div className={cn('flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em]', tone)}>
        {icon}
        {title}
      </div>
      <div className="mt-1.5 space-y-2 text-[12px] leading-5 text-muted">{children}</div>
    </section>
  )
}

function Disclosure({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <details className="group rounded-xl border border-line bg-panel px-3 py-2 shadow-card">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
        {icon}
        {title}
        <ChevronDown size={12} className="ml-auto shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-1.5 space-y-2 text-[11px] leading-5 text-muted">{children}</div>
    </details>
  )
}

function ConditionExamples({
  stage,
  rows,
  selected,
  onFocus,
}: {
  stage: TraceStage
  rows: StageRow[]
  selected?: StageRow
  onFocus: (stageId: string, rowId: string) => void
}) {
  return (
    <div className="space-y-1.5 pt-0.5">
      <div className="text-[10px] font-medium text-muted-2">Real evaluations from this dataset</div>
      {rows.map((row) => {
        const evaluation = row.evaluation
        if (!evaluation) return null
        const meta = STATUS_META[row.status]
        const active = selected?.id === row.id
        return (
          <button
            key={row.id}
            type="button"
            onClick={() => onFocus(stage.id, row.id)}
            className={cn(
              'focus-ring w-full rounded-lg border px-2 py-1.5 text-left transition-colors',
              active ? 'border-accent-line bg-accent-weak' : 'border-line bg-panel-2/50 hover:border-line-strong',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', meta.dot)} />
                <span className="truncate text-[11px] text-ink">{describeRow(row, 2) || row.id}</span>
              </span>
              <TruthBadge truth={evaluation.truth} />
            </div>
            <div className="mt-0.5 truncate font-mono text-[10px] text-muted-2">
              {evaluation.actualExpression ?? evaluation.expression} → {evaluation.result}
            </div>
          </button>
        )
      })}
      <div className="text-[10px] leading-4 text-muted-2">
        Only TRUE is retained. FALSE and UNKNOWN both leave the relation.
      </div>
    </div>
  )
}

function GroupSamples({
  groups,
  selected,
  onFocus,
}: {
  groups: GroupTrace[]
  selected?: StageRow
  onFocus: (rowId: string) => void
}) {
  const visible = groups.slice(0, 4)
  return (
    <div className="space-y-1.5 pt-0.5">
      <div className="text-[10px] font-medium text-muted-2">
        {groups.length} real group{groups.length === 1 ? '' : 's'} in this dataset
      </div>
      {visible.map((group) => {
        const firstRow = group.rows[0]
        const active = Boolean(selected && group.rows.some((row) => row.id === selected.id))
        return (
          <button
            key={group.id}
            type="button"
            disabled={!firstRow}
            onClick={() => firstRow && onFocus(firstRow.id)}
            className={cn(
              'focus-ring flex w-full items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors',
              active ? 'border-accent-line bg-accent-weak' : 'border-line bg-panel-2/50 hover:border-line-strong',
            )}
          >
            <span className="min-w-0 truncate font-mono text-[10px] text-ink">{group.keyDisplay}</span>
            <span className="flex shrink-0 items-center gap-1.5">
              {group.evaluation && <TruthBadge truth={group.evaluation.truth} />}
              <span className="rounded bg-panel px-1.5 py-0.5 font-mono text-[9px] text-muted">
                {group.count} {group.count === 1 ? 'row' : 'rows'}
              </span>
            </span>
          </button>
        )
      })}
      {groups.length > visible.length && (
        <div className="text-[10px] text-muted-2">+{groups.length - visible.length} more groups in the canvas</div>
      )}
    </div>
  )
}

function ReasoningEmpty() {
  const steps = [
    { icon: Compass, title: 'What happened', body: 'A plain-language account of the transformation.' },
    { icon: GraduationCap, title: 'Fundamental rule', body: 'The durable SQL idea behind the step.' },
    { icon: BookOpen, title: 'Grounded examples', body: 'Real rows and condition results from your data.' },
  ]
  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-dashed border-line bg-panel-2/40 px-4 py-8 text-center">
        <BookOpen size={22} className="mx-auto text-muted-2" />
        <div className="mt-2 text-[13px] font-semibold text-ink">No step to explain yet</div>
        <div className="mx-auto mt-1 max-w-[15rem] text-[11px] leading-5 text-muted-2">
          Choose a table and build a query. Every transformation will get a grounded explanation here.
        </div>
      </div>
      <div className="rounded-xl border border-line bg-panel p-3 shadow-card">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-2">
          <CheckCircle2 size={11} /> What you will see
        </div>
        <div className="mt-2 space-y-2">
          {steps.map((step) => (
            <div key={step.title} className="flex items-start gap-2">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-panel-2 text-muted">
                <step.icon size={12} />
              </span>
              <div>
                <div className="text-[11px] font-medium text-ink">{step.title}</div>
                <div className="text-[10px] leading-4 text-muted-2">{step.body}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-1.5 rounded-lg border border-line bg-panel-2/50 px-2.5 py-2 text-[10px] text-muted-2">
        <Badge tone="violet" className="shrink-0 px-1.5 py-0 text-[9px]">
          Tip
        </Badge>
        Click any row in the canvas to connect the explanation to that record.
      </div>
    </div>
  )
}

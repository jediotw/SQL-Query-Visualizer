import { useState } from 'react'
import {
  CheckCircle2,
  Eye,
  Lightbulb,
  Sparkles,
  Target,
  Trophy,
  XCircle,
  BookOpen,
  Shuffle,
} from 'lucide-react'
import { useStudio } from '../../store/studio'
import { Badge, Button, EmptyState, Toggle, cn } from '../ui'
import { CHALLENGES, availableChallenges } from '../../lib/challenges'
import { ResultTable } from '../DataTable'

export function PracticePanel() {
  const dataset = useStudio((s) => s.dataset)!
  const spec = useStudio((s) => s.spec)
  const trace = useStudio((s) => s.trace)
  const predictionMode = useStudio((s) => s.predictionMode)
  const setPredictionMode = useStudio((s) => s.setPredictionMode)
  const disabledOps = useStudio((s) => s.disabledOps)
  const toggleDisabledOp = useStudio((s) => s.toggleDisabledOp)
  const whatIfTrace = useStudio((s) => s.whatIfTrace)
  const whatIfError = useStudio((s) => s.whatIfError)
  const clearWhatIf = useStudio((s) => s.clearWhatIf)
  const challengeId = useStudio((s) => s.challengeId)
  const challengeResult = useStudio((s) => s.challengeResult)
  const openChallengeModal = useStudio((s) => s.openChallengeModal)
  const validateChallenge = useStudio((s) => s.validateChallenge)
  const clearChallenge = useStudio((s) => s.clearChallenge)
  const setSelectedOp = useStudio((s) => s.setSelectedOp)
  const setActiveStageIndex = useStudio((s) => s.setActiveStageIndex)
  const activeStageIndex = useStudio((s) => s.activeStageIndex)

  const [checking, setChecking] = useState(false)
  const challenge = CHALLENGES.find((item) => item.id === challengeId)
  const available = availableChallenges(dataset.tableOrder)
  const baseline = trace?.finalRows.length ?? 0
  const variant = whatIfTrace?.finalRows.length
  const delta = variant === undefined ? 0 : variant - baseline

  const whatIfOptions = [
    { op: 'where', label: 'WHERE', available: Boolean(spec.where), description: 'Drop the row filter' },
    { op: 'having', label: 'HAVING', available: Boolean(spec.having), description: 'Drop the group filter' },
    { op: 'distinct', label: 'DISTINCT', available: spec.distinct, description: 'Keep duplicates' },
    { op: 'order', label: 'ORDER BY', available: spec.orderBy.length > 0, description: 'Remove sorting' },
    {
      op: 'limit',
      label: 'LIMIT / OFFSET',
      available: spec.limit !== null || spec.offset !== null,
      description: 'Return the full slice',
    },
  ]

  const runCheck = async () => {
    setChecking(true)
    try {
      await validateChallenge()
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
        <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-blue-600">
          <Eye size={11} /> Predict the output
        </div>
        <div className="mt-1.5">
          <Toggle
            checked={predictionMode}
            onChange={setPredictionMode}
            label="Hide data until I predict"
            description="Each stage asks for its output row count before revealing rows. Existing predictions reset when the query changes."
          />
        </div>
        {predictionMode && (
          <div className="mt-2 rounded-md bg-white/70 px-2 py-1.5 text-[9px] leading-4 text-blue-700 ring-1 ring-blue-100">
            Walk the timeline from the dock. The FROM stage stays visible as your starting point.
          </div>
        )}
      </div>

      <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3">
        <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-indigo-600">
          <Shuffle size={11} /> What if…
        </div>
        <p className="mt-1 text-[10px] leading-4 text-indigo-900/70">
          Remove one clause at a time and compare the final result against the real query. This runs the full engine,
          not a mock.
        </p>
        <div className="mt-2 space-y-1.5">
          {whatIfOptions.filter((option) => option.available).length === 0 && (
            <div className="rounded-md bg-white/60 px-2 py-2 text-[9px] leading-4 text-indigo-700/70">
              Add WHERE, HAVING, DISTINCT, ORDER BY, or LIMIT to unlock a what-if variant.
            </div>
          )}
          {whatIfOptions
            .filter((option) => option.available)
            .map((option) => (
              <Toggle
                key={option.op}
                checked={disabledOps.includes(option.op)}
                onChange={() => toggleDisabledOp(option.op)}
                label={option.label}
                description={option.description}
              />
            ))}
        </div>

        {(disabledOps.length > 0 || whatIfError) && (
          <div className="mt-2 rounded-md border border-indigo-100 bg-white/80 px-2 py-2">
            {whatIfError ? (
              <div className="text-[9px] leading-4 text-rose-600">{whatIfError}</div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <div className="text-[9px] text-slate-500">
                  Final rows{' '}
                  <span className="font-mono text-[11px] font-semibold text-slate-700">{baseline}</span>
                  <span className="mx-1 text-slate-300">→</span>
                  <span className="font-mono text-[11px] font-semibold text-indigo-700">{variant ?? '—'}</span>
                </div>
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold',
                    delta === 0
                      ? 'bg-slate-100 text-slate-500'
                      : delta > 0
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-rose-100 text-rose-700',
                  )}
                >
                  {delta > 0 ? '+' : ''}
                  {delta} rows
                </span>
              </div>
            )}
            <div className="mt-1.5 flex items-center gap-1.5">
              <Button variant="ghost" size="xs" className="text-indigo-600" onClick={clearWhatIf}>
                Reset variants
              </Button>
              <Button
                variant="ghost"
                size="xs"
                className="text-indigo-500"
                onClick={() => setActiveStageIndex(Math.max(0, activeStageIndex))}
              >
                View canvas
              </Button>
            </div>
          </div>
        )}
        <p className="mt-1.5 text-[8px] leading-3.5 text-indigo-900/50">
          Only clause removal is offered here. For arbitrary variants, switch to SQL editor mode.
        </p>
      </div>

      <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-3">
        <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-emerald-700">
          <Trophy size={11} /> Challenges
        </div>
        {challenge ? (
          <div className="mt-2 rounded-lg border border-emerald-200 bg-white p-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-800">{challenge.title}</span>
              <Badge
                tone={
                  challenge.difficulty === 'Warm-up'
                    ? 'green'
                    : challenge.difficulty === 'Practice'
                      ? 'blue'
                      : 'violet'
                }
                className="ml-auto"
              >
                {challenge.difficulty}
              </Badge>
            </div>
            <p className="mt-1.5 text-[10px] leading-4 text-slate-600">{challenge.prompt}</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {challenge.requiredTables.map((table) => (
                <span key={table} className="rounded border border-slate-200 bg-slate-50 px-1 py-0 font-mono text-[8px] text-slate-500">
                  {table}
                </span>
              ))}
            </div>
            <details className="mt-2 rounded-md border border-slate-100 bg-slate-50/50 px-2 py-1.5">
              <summary className="cursor-pointer list-none text-[9px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1"><Lightbulb size={10} /> Hint</span>
              </summary>
              <p className="mt-1 text-[9px] leading-4 text-slate-500">{challenge.hint}</p>
            </details>
            <details className="mt-1 rounded-md border border-slate-100 bg-slate-50/50 px-2 py-1.5">
              <summary className="cursor-pointer list-none text-[9px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1"><BookOpen size={10} /> Lesson</span>
              </summary>
              <p className="mt-1 text-[9px] leading-4 text-slate-500">{challenge.lesson}</p>
            </details>

            <div className="mt-2 flex items-center gap-1.5">
              <Button variant="primary" size="sm" onClick={runCheck} disabled={checking || !trace}>
                {checking ? 'Checking…' : 'Check result'}
              </Button>
              <Button variant="ghost" size="sm" className="text-slate-500" onClick={clearChallenge}>
                Exit
              </Button>
            </div>

            {challengeResult && (
              <div
                className={cn(
                  'mt-2 rounded-md border px-2 py-1.5 text-[9px] leading-4',
                  challengeResult.pass
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800',
                )}
              >
                <div className="flex items-center gap-1 font-semibold">
                  {challengeResult.pass ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                  {challengeResult.pass ? 'Challenge solved' : 'Not solved yet'}
                </div>
                <div className="mt-0.5">{challengeResult.message}</div>
                {challengeResult.expected && challengeResult.actual && (
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-[9px] font-medium underline decoration-dotted">
                      Compare your rows ({challengeResult.actual.rows.length}) with expected ({challengeResult.expected.rows.length})
                    </summary>
                    <div className="mt-1.5 grid gap-1.5">
                      <div>
                        <div className="mb-1 font-semibold">Your result</div>
                        <ResultTable columns={challengeResult.actual.columns} rows={challengeResult.actual.rows} compact maxHeight="160px" />
                      </div>
                      <div>
                        <div className="mb-1 font-semibold">Expected</div>
                        <ResultTable columns={challengeResult.expected.columns} rows={challengeResult.expected.rows} compact maxHeight="160px" />
                      </div>
                    </div>
                  </details>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-2">
            <div className="rounded-lg border border-dashed border-emerald-200 bg-white/60 px-2.5 py-2.5 text-center">
              <div className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-600">
                <Target size={12} className="text-emerald-500" />
                {available.length} challenge{available.length === 1 ? '' : 's'} available
              </div>
              <div className="mt-0.5 text-[9px] leading-4 text-slate-400">
                Solve a real question with the builder. Results are compared with SQLite, ignoring row order.
              </div>
              <Button variant="secondary" size="sm" className="mt-2 bg-white" onClick={openChallengeModal}>
                Browse challenges
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
        <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          <Sparkles size={11} /> Practice path
        </div>
        <ol className="mt-1.5 space-y-1 text-[10px] leading-4 text-slate-500">
          <li><span className="font-mono text-[9px] text-slate-400">1.</span> Predict what each stage will output.</li>
          <li><span className="font-mono text-[9px] text-slate-400">2.</span> Click a removed row and explain why.</li>
          <li><span className="font-mono text-[9px] text-slate-400">3.</span> Remove a clause and compare the outcome.</li>
          <li><span className="font-mono text-[9px] text-slate-400">4.</span> Rebuild a challenge query from scratch.</li>
        </ol>
        <div className="mt-2 flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="xs"
            className="text-slate-500"
            onClick={() => {
              setSelectedOp('where')
            }}
          >
            Jump to WHERE
          </Button>
          <Button
            variant="ghost"
            size="xs"
            className="text-slate-500"
            onClick={() => setActiveStageIndex(0)}
          >
            Restart steps
          </Button>
        </div>
      </div>
    </div>
  )
}

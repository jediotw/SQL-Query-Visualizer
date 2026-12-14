import { Check, ChevronRight } from 'lucide-react'
import { useStudio } from '../store/studio'
import { LEARNING_STEPS } from '../lib/stageMeta'
import { cn } from './ui'

/**
 * A compact map of the learning loop. It answers “where am I?” without adding
 * another control surface: completed steps are checked, the current step is
 * tinted, and the rest stay quiet.
 */
export function LearningPath() {
  const trace = useStudio((s) => s.trace)
  const isPlaying = useStudio((s) => s.isPlaying)
  const predictionMode = useStudio((s) => s.predictionMode)
  const revealedStages = useStudio((s) => s.revealedStages)
  const activeStageIndex = useStudio((s) => s.activeStageIndex)

  const stage = trace?.stages[Math.min(activeStageIndex, Math.max(0, (trace?.stages.length ?? 1) - 1))]
  const hasTrace = Boolean(trace && trace.stages.length > 0)

  let current = 1
  if (hasTrace) {
    if (isPlaying) current = 3
    else if (predictionMode && stage && !revealedStages.includes(stage.id)) current = 2
    else if (activeStageIndex >= (trace?.stages.length ?? 1) - 1) current = 5
    else current = 4
  }

  const hint = LEARNING_STEPS[current]?.hint ?? ''

  return (
    <div className="flex items-center gap-3 border-b border-line bg-panel px-4 py-2.5 sm:px-6">
      <span className="eyebrow hidden shrink-0 sm:inline">Learning path</span>
      <ol className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto" aria-label="Learning path">
        {LEARNING_STEPS.map((step, index) => {
          const active = index === current
          const done = index < current
          const Icon = step.icon
          return (
            <li key={step.id} className="flex shrink-0 items-center gap-0.5">
              <span
                aria-current={active ? 'step' : undefined}
                title={step.hint}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold transition-colors sm:px-2.5',
                  active
                    ? 'border-accent-line bg-accent-weak text-accent'
                    : done
                      ? 'border-transparent text-success'
                      : 'border-transparent text-muted-2',
                )}
              >
                <span
                  className={cn(
                    'flex h-3.5 w-3.5 items-center justify-center rounded-full',
                    active ? 'bg-accent/15' : done ? 'bg-success/10' : 'bg-panel-2',
                  )}
                  aria-hidden
                >
                  {done ? <Check size={9} strokeWidth={3} /> : <Icon size={9} strokeWidth={2.4} />}
                </span>
                <span className={cn(!active && !done && 'hidden sm:inline')}>{step.label}</span>
              </span>
              {index < LEARNING_STEPS.length - 1 && (
                <ChevronRight
                  size={11}
                  className={cn('shrink-0', index < current ? 'text-success/50' : 'text-muted-2/50')}
                  aria-hidden
                />
              )}
            </li>
          )
        })}
      </ol>
      <span className="hidden shrink-0 text-[10px] text-muted-2 lg:inline">{hint}</span>
    </div>
  )
}

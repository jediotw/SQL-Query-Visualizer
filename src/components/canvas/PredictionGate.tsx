import { useState } from 'react'
import { Eye, Sparkles } from 'lucide-react'
import type { TraceStage } from '../../types/trace'
import { useStudio } from '../../store/studio'
import { Button, Input } from '../ui'

export function PredictionGate({ stage }: { stage: TraceStage }) {
  const revealStage = useStudio((s) => s.revealStage)
  const [guess, setGuess] = useState('')
  const [checked, setChecked] = useState<null | { correct: boolean; actual: number }>(null)

  const check = () => {
    const numeric = Number(guess)
    const actual = stage.summary.output
    setChecked({
      correct: Number.isFinite(numeric) && Math.trunc(numeric) === actual,
      actual,
    })
  }

  if (checked) {
    return (
      <div
        className={
          checked.correct
            ? 'rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 text-[11px] text-emerald-800'
            : 'rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3 text-[11px] text-amber-800'
        }
      >
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles size={13} />
          {checked.correct ? 'Prediction correct.' : 'Not quite — now you can see why.'}
        </div>
        <div className="mt-1 leading-5">
          {checked.correct
            ? `You predicted ${checked.actual} output row${checked.actual === 1 ? '' : 's'}.`
            : `You predicted ${guess || 'nothing'}; this step actually outputs ${checked.actual} row${
                checked.actual === 1 ? '' : 's'
              }. Trace individual rows below to see what changed.`}
        </div>
        <Button variant="primary" size="sm" className="mt-2.5" onClick={() => revealStage(stage.id)}>
          <Eye size={13} /> Reveal this step
        </Button>
      </div>
    )
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-accent-line bg-accent-weak p-4">
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-accent/10 blur-xl" />
      <div className="relative">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
          <Sparkles size={12} /> Predict the output
        </div>
        <h3 className="mt-1.5 text-[13px] font-semibold text-ink-strong">How many rows leave this step?</h3>
        <p className="mt-1 max-w-lg text-[11px] leading-5 text-ink">
          Reason about the {stage.opLabel} operation before revealing it. This is the same{' '}
          <span className="font-mono">{stage.opLabel}</span> step whose data is hidden below.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Input
            className="w-24 bg-panel font-mono"
            inputMode="numeric"
            placeholder="rows"
            value={guess}
            onChange={(event) => setGuess(event.target.value.replace(/[^0-9]/g, ''))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && guess !== '') check()
            }}
          />
          <Button variant="primary" size="sm" disabled={guess === ''} onClick={check}>
            Check & reveal
          </Button>
          <Button variant="ghost" size="sm" className="text-muted" onClick={() => revealStage(stage.id)}>
            <Eye size={13} /> Just reveal
          </Button>
        </div>
        <div className="mt-2 text-[10px] text-accent">
          Hint: COUNT the surviving rows from the previous step, then apply the rule of {stage.opLabel}.
        </div>
      </div>
    </div>
  )
}

import { ArrowRight, BookOpen, Info, Lightbulb, ShieldAlert, Wand2 } from 'lucide-react'
import { useStudio } from '../../store/studio'
import { Badge, cn } from '../ui'
import { STAGE_TONE, plural } from '../../lib/display'

export function ReasoningPanel() {
  const trace = useStudio((s) => s.trace)
  const activeStageIndex = useStudio((s) => s.activeStageIndex)
  const setActiveStageIndex = useStudio((s) => s.setActiveStageIndex)
  if (!trace || trace.stages.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center">
        <BookOpen size={20} className="mx-auto text-slate-300" />
        <div className="mt-2 text-xs font-medium text-slate-500">No step to explain yet</div>
        <div className="mt-1 text-[10px] leading-4 text-slate-400">
          Choose a table and build a query. Each transformation gets a plain-language explanation.
        </div>
      </div>
    )
  }

  const stage = trace.stages[Math.min(activeStageIndex, trace.stages.length - 1)]
  const explanation = stage.explanation
  const sections = [
    { title: 'What happened', body: explanation.what, icon: Wand2, tone: 'text-blue-600 bg-blue-50 border-blue-100' },
    { title: 'Why it exists', body: explanation.why, icon: Lightbulb, tone: 'text-amber-600 bg-amber-50 border-amber-100' },
    { title: 'How it works', body: explanation.how, icon: Info, tone: 'text-violet-600 bg-violet-50 border-violet-100' },
    { title: 'In this dataset', body: explanation.happened, icon: BookOpen, tone: 'text-emerald-600 bg-emerald-50 border-emerald-100' },
  ]
  if (explanation.without) {
    sections.push({
      title: 'Without this step',
      body: explanation.without,
      icon: ArrowRight,
      tone: 'text-slate-600 bg-slate-50 border-slate-200',
    })
  }

  return (
    <div className="space-y-2.5">
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Processing order</div>
          <span className="text-[9px] text-slate-400">{activeStageIndex + 1} / {trace.stages.length}</span>
        </div>
        <div className="space-y-0.5">
          {trace.stages.map((entry, index) => {
            const active = index === activeStageIndex
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setActiveStageIndex(index)}
                className={cn(
                  'flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left transition-colors',
                  active ? 'bg-blue-50 text-blue-800' : 'text-slate-500 hover:bg-slate-50',
                )}
              >
                <span
                  className={cn(
                    'flex h-4 w-4 shrink-0 items-center justify-center rounded font-mono text-[8px] font-semibold',
                    active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500',
                  )}
                >
                  {index + 1}
                </span>
                <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', active ? 'bg-blue-500' : 'bg-slate-300')} />
                <span className="truncate font-mono text-[9px] font-medium">{entry.opLabel}</span>
                <span className="ml-auto truncate text-[9px] text-slate-400">
                  {entry.summary.input} → {entry.summary.output}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={STAGE_TONE[stage.kind] ?? 'slate'} dot>{stage.opLabel}</Badge>
          <span className="text-[11px] font-semibold text-slate-800">{stage.title}</span>
        </div>
        <p className="mt-1.5 text-[11px] leading-5 text-slate-500">{stage.question}</p>
        <div className="mt-2 rounded-md border border-slate-200 bg-slate-50/70 px-2 py-1 font-mono text-[9px] text-slate-600">
          {stage.sqlFragment}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-slate-400">
          <span>input <span className="font-mono font-semibold text-slate-600">{stage.summary.input}</span></span>
          <span>output <span className="font-mono font-semibold text-slate-600">{stage.summary.output}</span></span>
          <span>removed <span className="font-mono font-semibold text-slate-600">{stage.summary.removed}</span></span>
        </div>
      </div>

      <div className="space-y-1.5">
        {sections.map((section) => (
          <div key={section.title} className={cn('rounded-xl border p-2.5', section.tone.split(' ').slice(1).join(' '))}>
            <div className={cn('flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.12em]', section.tone.split(' ')[0])}>
              <section.icon size={11} />
              {section.title}
            </div>
            <p className="mt-1 text-[10px] leading-[1.65] text-slate-600">{section.body}</p>
          </div>
        ))}
      </div>

      {explanation.caution && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5">
          <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-amber-700">
            <ShieldAlert size={11} /> Watch out
          </div>
          <p className="mt-1 text-[10px] leading-[1.65] text-amber-800">{explanation.caution}</p>
        </div>
      )}

      {trace.engineNotes.length > 0 && (
        <details className="group rounded-lg border border-slate-200 bg-white px-2.5 py-2">
          <summary className="cursor-pointer list-none text-[9px] font-medium text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Info size={10} /> Logical vs physical execution
            </span>
          </summary>
          <ul className="mt-1.5 space-y-1">
            {trace.engineNotes.map((note) => (
              <li key={note} className="text-[9px] leading-4 text-slate-400">
                {note}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="px-1 text-[9px] text-slate-400">
        {plural(trace.stages.length, 'pipeline stage')} · generated SQL is verified in SQLite when possible.
      </div>
    </div>
  )
}

import { Lock, Play, Target, Trophy } from 'lucide-react'
import { useStudio } from '../store/studio'
import { availableChallenges, lockedChallenges } from '../lib/challenges'
import { Badge, Button, Modal } from './ui'

const DIFFICULTY_TONE = {
  'Warm-up': 'green',
  Practice: 'blue',
  Challenge: 'violet',
} as const

export function ChallengeModal() {
  const dataset = useStudio((s) => s.dataset)!
  const open = useStudio((s) => s.challengeModalOpen)
  const close = useStudio((s) => s.closeChallengeModal)
  const startChallenge = useStudio((s) => s.startChallenge)
  const challengeId = useStudio((s) => s.challengeId)

  const available = availableChallenges(dataset.tableOrder)
  const locked = lockedChallenges(dataset.tableOrder)
  const tables = new Set(dataset.tableOrder)

  return (
    <Modal
      open={open}
      onClose={close}
      title="Challenge mode"
      subtitle="Answer a real question by building the query yourself. Answers are checked against SQLite, ignoring row order."
      width="max-w-3xl"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-[10px] text-slate-500">
            {available.length} available · {locked.length} locked by the current schema
          </span>
          <Button variant="secondary" size="sm" onClick={close}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-4 p-4">
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2.5">
          <Trophy size={15} className="mt-0.5 shrink-0 text-emerald-600" />
          <div className="text-[10px] leading-4 text-emerald-900/80">
            <span className="font-semibold">How checking works:</span> your current query runs in SQLite next to the
            reference query. Column count, row count, and row values are compared; order is not. Hints and the lesson
            stay available while you work.
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            <Target size={11} /> Available now
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {available.map((challenge) => {
              const active = challenge.id === challengeId
              return (
                <div
                  key={challenge.id}
                  className={
                    active
                      ? 'rounded-xl border border-emerald-300 bg-emerald-50/40 p-3 ring-1 ring-emerald-100'
                      : 'rounded-xl border border-slate-200 bg-white p-3 shadow-card'
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-[11px] font-semibold text-slate-800">{challenge.title}</div>
                    <Badge tone={DIFFICULTY_TONE[challenge.difficulty]}>{challenge.difficulty}</Badge>
                  </div>
                  <p className="mt-1.5 text-[10px] leading-4 text-slate-500">{challenge.prompt}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {challenge.requiredTables.map((table) => (
                      <span
                        key={table}
                        className="rounded border border-slate-200 bg-slate-50 px-1 py-0 font-mono text-[8px] text-slate-500"
                      >
                        {table}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <Button variant="primary" size="sm" onClick={() => startChallenge(challenge)}>
                      <Play size={11} /> {active ? 'Restart' : 'Start'}
                    </Button>
                    {active && <span className="text-[9px] text-emerald-600">in progress</span>}
                  </div>
                </div>
              )
            })}
          </div>
          {available.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-6 text-center text-[11px] text-slate-400">
              No challenges fit this schema yet.
            </div>
          )}
        </div>

        {locked.length > 0 && (
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              <Lock size={11} /> Locked by the current schema
            </div>
            <div className="space-y-1.5">
              {locked.map((challenge) => {
                const missing = challenge.requiredTables.filter((table) => !tables.has(table))
                return (
                  <div
                    key={challenge.id}
                    className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/40 p-2.5 opacity-75"
                  >
                    <Lock size={12} className="mt-0.5 shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-slate-600">{challenge.title}</span>
                        <Badge tone="slate">{challenge.difficulty}</Badge>
                      </div>
                      <div className="mt-0.5 text-[9px] leading-4 text-slate-400">
                        Needs {missing.join(', ')}. Add more tables from Setup to unlock this challenge.
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}

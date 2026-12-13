import type { ReactNode } from 'react'
import { ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { cn } from '../ui'

export function ClauseCard({
  step,
  label,
  op,
  icon,
  active,
  applied,
  summary,
  onFocus,
  children,
  tone = 'slate',
  addLabel,
  onAdd,
}: {
  step: number
  label: string
  op: string
  icon: ReactNode
  active: boolean
  applied: boolean
  summary?: string
  onFocus: () => void
  children: ReactNode
  tone?: 'slate' | 'blue' | 'amber' | 'violet' | 'green' | 'red' | 'teal'
  addLabel?: string
  onAdd?: () => void
}) {
  const accent: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-500',
    blue: 'bg-blue-50 text-blue-600',
    amber: 'bg-amber-50 text-amber-600',
    violet: 'bg-violet-50 text-violet-600',
    green: 'bg-emerald-50 text-emerald-600',
    red: 'bg-rose-50 text-rose-500',
    teal: 'bg-teal-50 text-teal-600',
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border bg-white transition-shadow',
        active ? 'border-blue-300 shadow-card ring-1 ring-blue-100' : 'border-slate-200/90 hover:border-slate-300',
      )}
      data-op={op}
    >
      <button
        type="button"
        onClick={onFocus}
        className="focus-ring flex w-full items-center gap-2 px-2.5 py-2 text-left"
      >
        <div
          className={cn(
            'flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold',
            accent[tone],
          )}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-800">{label}</span>
            <span className="font-mono text-[9px] text-slate-300">step {step}</span>
            {applied && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Applied" />}
          </div>
          <div className="truncate text-[10px] text-slate-400">
            {summary ?? (applied ? 'Applied' : 'Not applied')}
          </div>
        </div>
        <span className="text-slate-300">
          {active ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </span>
      </button>
      {active && (
        <div className="border-t border-slate-100 bg-slate-50/40 px-2.5 py-2.5">
          {children}
          {onAdd && addLabel && (
            <button
              type="button"
              onClick={onAdd}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-200 bg-white/70 px-2 py-2 text-[11px] font-medium text-slate-500 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-600"
            >
              <Plus size={12} /> {addLabel}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

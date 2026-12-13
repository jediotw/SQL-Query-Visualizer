import { Code2, ShieldCheck, Table2 } from 'lucide-react'
import { useStudio, type DockTab } from '../../store/studio'
import type { ReactNode } from 'react'
import { Badge, SegmentedControl } from '../ui'
import { StageProgress, TimelineControls } from './Timeline'
import { SqlDock } from './SqlDock'
import { ResultDock } from './ResultDock'
import { VerifyDock } from './VerifyDock'

const TABS: Array<{ value: DockTab; label: ReactNode }> = [
  { value: 'sql', label: <><Code2 size={11} /> SQL</> },
  { value: 'result', label: <><Table2 size={11} /> Result</> },
  { value: 'verify', label: <><ShieldCheck size={11} /> Verify</> },
]

export function Dock() {
  const dockTab = useStudio((s) => s.dockTab)
  const setDockTab = useStudio((s) => s.setDockTab)
  const trace = useStudio((s) => s.trace)
  const validation = useStudio((s) => s.validation)
  const editorRaw = useStudio((s) => s.editorRaw)

  const resultCount = trace?.finalRows.length ?? editorRaw.result?.rows.length ?? 0
  const verified = validation.status === 'ok'

  return (
    <section className="flex h-[276px] shrink-0 flex-col border-t border-line bg-panel shadow-[0_-1px_0_rgba(15,23,42,0.02)] sm:h-[316px] lg:h-[344px]">
      <StageProgress />

      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-1.5">
        <SegmentedControl
          size="sm"
          value={dockTab}
          onChange={setDockTab}
          options={TABS.map((tab) => ({
            ...tab,
            badge:
              tab.value === 'result' && resultCount > 0 ? (
                <span className="ml-0.5 rounded bg-panel-2 px-1 font-mono text-[9px] text-muted">{resultCount}</span>
              ) : tab.value === 'verify' && verified ? (
                <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
              ) : undefined,
          }))}
        />
        <div className="ml-auto flex items-center gap-2">
          {validation.status === 'pending' && (
            <span className="hidden items-center gap-1 text-[10px] text-accent sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" /> verifying
            </span>
          )}
          <TimelineControls />
        </div>
      </div>

      <div className="min-h-0 flex-1">
        {dockTab === 'sql' && <SqlDock />}
        {dockTab === 'result' && <ResultDock />}
        {dockTab === 'verify' && <VerifyDock />}
      </div>
    </section>
  )
}

export function ValidationPill() {
  const validation = useStudio((s) => s.validation)
  if (validation.status === 'skipped') {
    return (
      <span className="hidden items-center gap-1.5 rounded-full border border-line bg-panel px-2 py-0.5 text-[10px] font-medium text-muted-2 sm:inline-flex">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-300" /> not verified
      </span>
    )
  }
  const tone =
    validation.status === 'ok'
      ? 'green'
      : validation.status === 'pending'
        ? 'blue'
        : ('red' as const)
  const label =
    validation.status === 'ok'
      ? 'SQLite verified'
      : validation.status === 'pending'
        ? 'verifying'
        : validation.status === 'mismatch'
          ? 'verification mismatch'
          : 'SQLite error'
  return (
    <Badge tone={tone} dot className="hidden sm:inline-flex">
      {label}
    </Badge>
  )
}

import { Code2, ShieldCheck, Table2 } from 'lucide-react'
import { useStudio, type DockTab } from '../../store/studio'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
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

const DOCK_HEIGHT_KEY = 'sql-studio-dock-height'
const MIN_DOCK_HEIGHT = 220

function maxDockHeight() {
  return Math.max(MIN_DOCK_HEIGHT, window.innerHeight - 240)
}

function clampDockHeight(height: number) {
  return Math.max(MIN_DOCK_HEIGHT, Math.min(height, maxDockHeight()))
}

export function Dock() {
  const dockTab = useStudio((s) => s.dockTab)
  const setDockTab = useStudio((s) => s.setDockTab)
  const trace = useStudio((s) => s.trace)
  const validation = useStudio((s) => s.validation)
  const editorRaw = useStudio((s) => s.editorRaw)
  const [height, setHeight] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem(DOCK_HEIGHT_KEY))
      return clampDockHeight(saved >= MIN_DOCK_HEIGHT ? saved : Math.min(window.innerHeight * 0.34, 290))
    } catch {
      return clampDockHeight(Math.min(window.innerHeight * 0.34, 290))
    }
  })
  const dragStart = useRef<{ pointerId: number; y: number; height: number } | null>(null)

  useEffect(() => {
    try {
      window.localStorage.setItem(DOCK_HEIGHT_KEY, String(height))
    } catch {
      // The dock remains resizable when storage is unavailable.
    }
  }, [height])

  useEffect(() => {
    const onResize = () => setHeight((current) => clampDockHeight(current))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType !== 'touch') return
    event.preventDefault()
    dragStart.current = { pointerId: event.pointerId, y: event.clientY, height }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current
    if (start?.pointerId === event.pointerId) {
      setHeight(clampDockHeight(start.height + start.y - event.clientY))
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 40 : 16
    const next = event.key === 'ArrowUp' ? height + step
      : event.key === 'ArrowDown' ? height - step
        : event.key === 'Home' ? MIN_DOCK_HEIGHT
          : event.key === 'End' ? maxDockHeight() : null
    if (next === null) return
    event.preventDefault()
    setHeight(clampDockHeight(next))
  }

  const resultCount = trace?.finalRows.length ?? editorRaw.result?.rows.length ?? 0
  const verified = validation.status === 'ok'

  return (
    <section id="query-output-dock" style={{ height }} className="flex shrink-0 flex-col border-t border-line bg-panel shadow-[0_-1px_0_rgba(15,23,42,0.02)]">
      <div
        role="separator"
        aria-label="Resize SQL, result, and verify panel"
        aria-controls="query-output-dock"
        aria-orientation="horizontal"
        aria-valuemin={MIN_DOCK_HEIGHT}
        aria-valuemax={maxDockHeight()}
        aria-valuenow={Math.round(height)}
        aria-valuetext={`${Math.round(height)} pixels high`}
        tabIndex={0}
        title="Drag or use arrow keys to resize the output panel"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => { dragStart.current = null }}
        onPointerCancel={() => { dragStart.current = null }}
        onLostPointerCapture={() => { dragStart.current = null }}
        onKeyDown={onKeyDown}
        className="group flex h-3 shrink-0 cursor-row-resize touch-none select-none items-center justify-center hover:bg-accent/5 focus-visible:bg-accent/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <span className="h-1 w-10 rounded-full bg-line-strong transition-colors group-hover:bg-accent group-focus-visible:bg-accent" />
      </div>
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

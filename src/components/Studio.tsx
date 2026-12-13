import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import {
  Binary,
  Code2,
  Database,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Settings2,
  Trophy,
  Wand2,
} from 'lucide-react'
import { useStudio, type MobilePanel } from '../store/studio'
import { CHALLENGES } from '../lib/challenges'
import { Button, SegmentedControl, Tooltip, cn } from './ui'
import { ThemeToggle } from './ThemeToggle'
import { LearningPath } from './LearningPath'
import { BuilderPanel } from './builder/BuilderPanel'
import { StageCanvas } from './canvas/StageCanvas'
import { InspectorPanel } from './inspector/InspectorPanel'
import { Dock, ValidationPill } from './dock/Dock'
import { ChallengeModal } from './ChallengeModal'
import { DataEditorModal } from './DataEditorModal'

const MOBILE_TABS: Array<{ value: MobilePanel; label: ReactNode }> = [
  { value: 'build', label: <><Wand2 size={12} /> Build</> },
  { value: 'canvas', label: <><Database size={12} /> Canvas</> },
  { value: 'explain', label: <><Code2 size={12} /> Explain</> },
]

const PANEL_KEYS = {
  builder: 'sql-studio-builder-open',
  inspector: 'sql-studio-inspector-open',
}

const PANEL_WIDTH_KEYS = {
  builder: 'sql-studio-builder-width',
  inspector: 'sql-studio-inspector-width',
}

const MIN_BUILDER_WIDTH = 220
const MIN_INSPECTOR_WIDTH = 240
const MAX_PANEL_WIDTH = 460
const MIN_CANVAS_WIDTH = 360
const RESIZE_HANDLE_WIDTH = 8

function readPanel(key: string, fallback = true): boolean {
  if (typeof window === 'undefined') return fallback
  try {
    const stored = window.localStorage.getItem(key)
    return stored === null ? fallback : stored === '1'
  } catch {
    return fallback
  }
}

function readPanelWidth(key: string, fallback: number, min: number): number {
  if (typeof window === 'undefined') return fallback
  try {
    const stored = Number(window.localStorage.getItem(key))
    return Number.isFinite(stored) && stored >= min ? Math.min(MAX_PANEL_WIDTH, stored) : fallback
  } catch {
    return fallback
  }
}

function clampWidth(width: number, min: number, max: number): number {
  return Math.max(min, Math.min(width, max))
}

function panelWidthStyle(width: number): CSSProperties {
  return { '--panel-width': `${width}px` } as CSSProperties
}

export function Studio() {
  const dataset = useStudio((s) => s.dataset)
  const mode = useStudio((s) => s.mode)
  const challengeId = useStudio((s) => s.challengeId)
  const mobilePanel = useStudio((s) => s.mobilePanel)
  const setMode = useStudio((s) => s.setMode)
  const setMobilePanel = useStudio((s) => s.setMobilePanel)
  const regenerateStudioData = useStudio((s) => s.regenerateStudioData)
  const openDataEditor = useStudio((s) => s.openDataEditor)
  const openChallengeModal = useStudio((s) => s.openChallengeModal)
  const backToSetup = useStudio((s) => s.backToSetup)

  const [builderOpen, setBuilderOpen] = useState(() => readPanel(PANEL_KEYS.builder))
  const [inspectorOpen, setInspectorOpen] = useState(() => readPanel(PANEL_KEYS.inspector))
  const [builderWidth, setBuilderWidth] = useState(() =>
    readPanelWidth(PANEL_WIDTH_KEYS.builder, window.innerWidth >= 1280 ? 334 : 306, MIN_BUILDER_WIDTH),
  )
  const [inspectorWidth, setInspectorWidth] = useState(() =>
    readPanelWidth(PANEL_WIDTH_KEYS.inspector, window.innerWidth >= 1280 ? 356 : 326, MIN_INSPECTOR_WIDTH),
  )
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === 'undefined' ? 1280 : window.innerWidth,
  )

  useEffect(() => {
    try {
      window.localStorage.setItem(PANEL_KEYS.builder, builderOpen ? '1' : '0')
    } catch {
      // Panel preference is non-critical.
    }
  }, [builderOpen])

  useEffect(() => {
    try {
      window.localStorage.setItem(PANEL_KEYS.inspector, inspectorOpen ? '1' : '0')
    } catch {
      // Panel preference is non-critical.
    }
  }, [inspectorOpen])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(PANEL_WIDTH_KEYS.builder, String(builderWidth))
        window.localStorage.setItem(PANEL_WIDTH_KEYS.inspector, String(inspectorWidth))
      } catch {
        // Panel sizes are a non-critical preference.
      }
    }, 150)
    return () => window.clearTimeout(timer)
  }, [builderWidth, inspectorWidth])

  useEffect(() => {
    const updateViewportWidth = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', updateViewportWidth)
    return () => window.removeEventListener('resize', updateViewportWidth)
  }, [])

  if (!dataset) return null

  const totalRows = dataset.tableOrder.reduce((sum, name) => sum + (dataset.tables[name]?.rows.length ?? 0), 0)
  const activeChallenge = CHALLENGES.find((challenge) => challenge.id === challengeId)
  const openHandleCount = Number(builderOpen) + Number(inspectorOpen)
  const panelWidthBudget = Math.max(
    0,
    viewportWidth - MIN_CANVAS_WIDTH - openHandleCount * RESIZE_HANDLE_WIDTH,
  )
  const builderMax = Math.max(
    MIN_BUILDER_WIDTH,
    Math.min(MAX_PANEL_WIDTH, panelWidthBudget - (inspectorOpen ? MIN_INSPECTOR_WIDTH : 0)),
  )
  const visibleBuilderWidth = builderOpen ? clampWidth(builderWidth, MIN_BUILDER_WIDTH, builderMax) : 0
  const inspectorMax = Math.max(
    MIN_INSPECTOR_WIDTH,
    Math.min(MAX_PANEL_WIDTH, panelWidthBudget - (builderOpen ? visibleBuilderWidth : 0)),
  )
  const visibleInspectorWidth = inspectorOpen
    ? clampWidth(inspectorWidth, MIN_INSPECTOR_WIDTH, inspectorMax)
    : 0

  return (
    <div className="flex h-full min-h-0 flex-col bg-app">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-panel px-3 sm:gap-3 sm:px-4">
        <div className="flex min-w-0 shrink-0 items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Binary size={16} strokeWidth={2.4} />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[13px] font-semibold tracking-tight text-ink-strong">Query Studio</div>
            <div className="hidden truncate text-[10px] font-medium uppercase tracking-[0.12em] text-muted-2 sm:block">
              Bookstore · {dataset.tableOrder.length} table{dataset.tableOrder.length === 1 ? '' : 's'} ·{' '}
              {totalRows.toLocaleString()} rows
            </div>
          </div>
        </div>

        {activeChallenge && (
          <button
            type="button"
            onClick={openChallengeModal}
            className="focus-ring hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-medium text-emerald-700 transition-colors hover:bg-emerald-100 md:inline-flex"
            title="Open the active challenge"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {activeChallenge.title}
          </button>
        )}

        <div className="ml-auto flex min-w-0 items-center gap-1.5">
          <ValidationPill />

          <div className="hidden items-center gap-0.5 lg:flex">
            <Tooltip label={builderOpen ? 'Collapse builder' : 'Show builder'}>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted"
                onClick={() => setBuilderOpen((open) => !open)}
                aria-label={builderOpen ? 'Collapse builder panel' : 'Show builder panel'}
                aria-pressed={builderOpen}
              >
                {builderOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
              </Button>
            </Tooltip>
            <Tooltip label={inspectorOpen ? 'Collapse inspector' : 'Show inspector'}>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted"
                onClick={() => setInspectorOpen((open) => !open)}
                aria-label={inspectorOpen ? 'Collapse inspector panel' : 'Show inspector panel'}
                aria-pressed={inspectorOpen}
              >
                {inspectorOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
              </Button>
            </Tooltip>
          </div>

          <span className="mx-0.5 hidden h-5 w-px bg-line sm:block" />

          <SegmentedControl
            size="sm"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'builder', label: <><Wand2 size={11} /> <span className="hidden sm:inline">Builder</span></> },
              { value: 'editor', label: <><Code2 size={11} /> <span className="hidden sm:inline">SQL</span></> },
            ]}
          />

          <span className="mx-0.5 hidden h-5 w-px bg-line sm:block" />

          <Tooltip label="Generate fresh rows with the same schema">
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden text-muted sm:inline-flex"
              onClick={regenerateStudioData}
              aria-label="Regenerate data"
            >
              <RefreshCw size={14} />
            </Button>
          </Tooltip>
          <Tooltip label="Edit the dataset rows">
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden text-muted sm:inline-flex"
              onClick={() => openDataEditor()}
              aria-label="Edit data"
            >
              <Database size={14} />
            </Button>
          </Tooltip>
          <Tooltip label="Challenges">
            <Button variant="ghost" size="icon-sm" className="text-muted" onClick={openChallengeModal} aria-label="Challenges">
              <Trophy size={14} />
            </Button>
          </Tooltip>
          <Tooltip label="Back to dataset setup">
            <Button variant="ghost" size="icon-sm" className="text-muted" onClick={backToSetup} aria-label="Setup">
              <Settings2 size={14} />
            </Button>
          </Tooltip>
          <ThemeToggle />
        </div>
      </header>

      <LearningPath />

      <div className="border-b border-line bg-panel px-2 py-1.5 lg:hidden">
        <SegmentedControl full size="sm" value={mobilePanel} onChange={setMobilePanel} options={MOBILE_TABS} />
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside
          className={cn(
            'w-full shrink-0 border-r border-line bg-panel lg:w-[var(--panel-width)]',
            mobilePanel === 'build' ? 'block' : 'hidden',
            builderOpen ? 'lg:block' : 'lg:hidden',
          )}
          id="query-builder-panel"
          style={panelWidthStyle(visibleBuilderWidth)}
          aria-label="Query builder"
        >
          <BuilderPanel />
        </aside>

        {builderOpen && (
          <PanelResizeHandle
            label="Resize query builder"
            side="right"
            value={visibleBuilderWidth}
            min={MIN_BUILDER_WIDTH}
            max={builderMax}
            controls="query-builder-panel"
            onResize={setBuilderWidth}
          />
        )}

        <main
          className={cn('min-w-0 flex-1', mobilePanel === 'canvas' ? 'block' : 'hidden', 'lg:block')}
          aria-label="Stage canvas"
        >
          <StageCanvas />
        </main>

        {inspectorOpen && (
          <PanelResizeHandle
            label="Resize reasoning inspector"
            side="left"
            value={visibleInspectorWidth}
            min={MIN_INSPECTOR_WIDTH}
            max={inspectorMax}
            controls="reasoning-inspector-panel"
            onResize={setInspectorWidth}
          />
        )}

        <aside
          className={cn(
            'w-full shrink-0 border-l border-line bg-panel lg:w-[var(--panel-width)]',
            mobilePanel === 'explain' ? 'block' : 'hidden',
            inspectorOpen ? 'lg:block' : 'lg:hidden',
          )}
          id="reasoning-inspector-panel"
          style={panelWidthStyle(visibleInspectorWidth)}
          aria-label="Reasoning inspector"
        >
          <InspectorPanel />
        </aside>
      </div>

      <Dock />

      <ChallengeModal />
      <DataEditorModal />
    </div>
  )
}

function PanelResizeHandle({
  label,
  side,
  value,
  min,
  max,
  controls,
  onResize,
}: {
  label: string
  side: 'left' | 'right'
  value: number
  min: number
  max: number
  controls: string
  onResize: (width: number) => void
}) {
  const dragStart = useRef<{ pointerId: number; x: number; width: number } | null>(null)

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType !== 'touch') return
    event.preventDefault()
    dragStart.current = { pointerId: event.pointerId, x: event.clientX, width: value }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = dragStart.current
    if (!start || start.pointerId !== event.pointerId) return
    const delta = event.clientX - start.x
    onResize(clampWidth(start.width + (side === 'right' ? delta : -delta), min, max))
  }

  const stopDragging = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragStart.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 40 : 16
    const nextWidth =
      event.key === 'ArrowRight'
        ? value + step
        : event.key === 'ArrowLeft'
          ? value - step
          : event.key === 'Home'
            ? min
            : event.key === 'End'
              ? max
              : null
    if (nextWidth === null) return
    event.preventDefault()
    onResize(clampWidth(nextWidth, min, max))
  }

  return (
    <div
      role="separator"
      aria-label={label}
      aria-controls={controls}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      aria-valuetext={`${Math.round(value)} pixels`}
      tabIndex={0}
      title={`${label} — drag or use arrow keys`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      onLostPointerCapture={() => {
        dragStart.current = null
      }}
      onKeyDown={onKeyDown}
      className="group hidden w-2 shrink-0 cursor-col-resize touch-none select-none items-center justify-center transition-colors hover:bg-accent/5 focus-visible:bg-accent/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent active:bg-accent/10 lg:flex"
    >
      <span className="h-8 w-0.5 rounded-full bg-line-strong transition-colors group-hover:bg-accent group-focus-visible:bg-accent group-active:bg-accent" />
    </div>
  )
}

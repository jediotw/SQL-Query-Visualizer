import type { KeyboardEvent } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react'
import { useStudio } from '../../store/studio'
import { Button, Select, cn } from '../ui'
import { PIPELINE_ORDER, STAGE_META } from '../../lib/stageMeta'
import type { StageKind, TraceStage } from '../../types/trace'

type TileState = 'active' | 'completed' | 'upcoming' | 'skipped'

interface TileItem {
  kind: StageKind
  stage: TraceStage | null
  traceIndex: number | null
  state: TileState
}

function buildTiles(trace: ReturnType<typeof useStudio.getState>['trace'], activeStageIndex: number): TileItem[] {
  const stages = trace?.stages ?? []
  const byKind = new Map<StageKind, Array<{ stage: TraceStage; index: number }>>()
  stages.forEach((stage, index) => {
    const list = byKind.get(stage.kind) ?? []
    list.push({ stage, index })
    byKind.set(stage.kind, list)
  })

  const tiles: TileItem[] = []
  for (const kind of PIPELINE_ORDER) {
    const matches = byKind.get(kind)
    if (matches && matches.length > 0) {
      for (const match of matches) {
        const state: TileState =
          match.index === activeStageIndex ? 'active' : match.index < activeStageIndex ? 'completed' : 'upcoming'
        tiles.push({ kind, stage: match.stage, traceIndex: match.index, state })
      }
    } else {
      tiles.push({
        kind,
        stage: null,
        traceIndex: null,
        state: trace ? 'skipped' : 'upcoming',
      })
    }
  }
  return tiles
}

function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  const buttons = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-pipeline-step]:not([disabled])'),
  )
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
  if (index < 0) return
  event.preventDefault()
  const next = buttons[Math.min(buttons.length - 1, Math.max(0, index + (event.key === 'ArrowRight' ? 1 : -1)))]
  next?.focus()
}

export function StageProgress() {
  const trace = useStudio((s) => s.trace)
  const activeStageIndex = useStudio((s) => s.activeStageIndex)
  const setActiveStageIndex = useStudio((s) => s.setActiveStageIndex)

  const tiles = buildTiles(trace, activeStageIndex)
  const hasTrace = Boolean(trace && trace.stages.length > 0)

  return (
    <div className="border-b border-line bg-panel-2/60">
      <div
        role="list"
        aria-label="SQL logical pipeline"
        onKeyDown={moveFocus}
        className="thin-scroll flex items-stretch gap-0.5 overflow-x-auto px-2 py-1.5"
      >
        {tiles.map((tile, index) => {
          const meta = STAGE_META[tile.kind]
          const Icon = meta.icon
          const active = tile.state === 'active'
          const completed = tile.state === 'completed'
          const skipped = tile.state === 'skipped'
          const interactive = tile.traceIndex !== null

          const counts = tile.stage
            ? tile.kind === 'from'
              ? `${tile.stage.summary.output} rows`
              : `${tile.stage.summary.input} → ${tile.stage.summary.output}`
            : hasTrace
              ? 'skipped'
              : '—'

          const tooltip = skipped
            ? `${meta.label} is skipped: this query does not need it. ${meta.description}`
            : `${meta.headline}. ${meta.description}`

          return (
            <div key={`${tile.kind}-${tile.traceIndex ?? 'skip'}-${index}`} role="listitem" className="flex items-center">
              <button
                type="button"
                data-pipeline-step
                disabled={!interactive}
                onClick={() => tile.traceIndex !== null && setActiveStageIndex(tile.traceIndex)}
                aria-current={active ? 'step' : undefined}
                aria-label={
                  interactive
                    ? `${meta.label}: ${meta.headline}. ${tile.stage?.summary.input ?? 0} rows in, ${tile.stage?.summary.output ?? 0} out.`
                    : `${meta.label} skipped`
                }
                title={tooltip}
                className={cn(
                  'focus-ring group flex h-[52px] min-w-[108px] shrink-0 flex-col items-start justify-center gap-0.5 rounded-xl border px-2 text-left transition-colors sm:min-w-[120px]',
                  active && 'border-accent-line bg-accent-weak shadow-sm',
                  completed && 'border-line bg-panel hover:border-line-strong',
                  tile.state === 'upcoming' && 'border-line bg-panel/60 hover:border-line-strong',
                  skipped && 'cursor-default border-dashed border-line bg-transparent',
                  interactive && 'cursor-pointer',
                )}
              >
                <span className="flex w-full items-center gap-1.5">
                  <span
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded',
                      active ? cn(meta.soft, meta.text) : completed ? 'bg-emerald-50 text-emerald-600' : 'bg-panel-2 text-muted-2',
                    )}
                  >
                    <Icon size={10} strokeWidth={2.4} />
                  </span>
                  <span
                    className={cn(
                      'truncate font-mono text-[10px] font-semibold uppercase tracking-wide',
                      active ? 'text-accent' : completed ? 'text-ink' : 'text-muted-2',
                    )}
                  >
                    {meta.label}
                  </span>
                  {completed && <Check size={10} strokeWidth={3} className="ml-auto shrink-0 text-emerald-600" />}
                  {skipped && <SkipForward size={10} strokeWidth={2.4} className="ml-auto shrink-0 text-muted-2" />}
                </span>
                <span className={cn('w-full truncate text-[9px] leading-3', active ? 'text-accent' : 'text-muted-2')}>
                  <span className="hidden sm:inline">{skipped ? 'not used by this query' : meta.description}</span>
                  <span className="sm:hidden">{meta.label}</span>
                </span>
                <span
                  className={cn(
                    'num-mono text-[9px] tabular-nums',
                    active ? 'font-semibold text-accent' : skipped ? 'text-muted-2' : 'text-muted',
                  )}
                >
                  {counts}
                </span>
              </button>
              {index < tiles.length - 1 && (
                <ChevronRight
                  size={11}
                  className={cn('mx-0.5 shrink-0', skipped ? 'text-muted-2/30' : 'text-muted-2')}
                  aria-hidden
                />
              )}
            </div>
          )
        })}
      </div>
      {!hasTrace && (
        <div className="flex items-center gap-1.5 border-t border-line/60 px-3 py-1 text-[10px] text-muted-2">
          <Info size={10} /> The pipeline lights up after your query produces its first relation.
        </div>
      )}
    </div>
  )
}

export function TimelineControls() {
  const trace = useStudio((s) => s.trace)
  const activeStageIndex = useStudio((s) => s.activeStageIndex)
  const isPlaying = useStudio((s) => s.isPlaying)
  const playbackSpeed = useStudio((s) => s.playbackSpeed)
  const setPlaying = useStudio((s) => s.setPlaying)
  const setPlaybackSpeed = useStudio((s) => s.setPlaybackSpeed)
  const nextStage = useStudio((s) => s.nextStage)
  const previousStage = useStudio((s) => s.previousStage)
  const resetTimeline = useStudio((s) => s.resetTimeline)
  const setActiveStageIndex = useStudio((s) => s.setActiveStageIndex)

  const total = trace?.stages.length ?? 0
  const atEnd = total > 0 && activeStageIndex >= total - 1

  const togglePlay = () => {
    if (total === 0) return
    if (isPlaying) {
      setPlaying(false)
      return
    }
    if (atEnd) setActiveStageIndex(0)
    setPlaying(true)
  }

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={total === 0 || activeStageIndex <= 0}
        onClick={previousStage}
        title="Previous step"
        aria-label="Previous pipeline step"
      >
        <ChevronLeft size={14} />
      </Button>
      <Button
        variant={isPlaying ? 'primary' : 'secondary'}
        size="icon-sm"
        disabled={total === 0}
        onClick={togglePlay}
        title={isPlaying ? 'Pause playback' : 'Play the pipeline'}
        aria-label={isPlaying ? 'Pause pipeline playback' : 'Play the pipeline'}
      >
        {isPlaying ? <Pause size={12} /> : <Play size={12} />}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={total === 0 || atEnd}
        onClick={nextStage}
        title="Next step"
        aria-label="Next pipeline step"
      >
        <ChevronRight size={14} />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={total === 0}
        onClick={resetTimeline}
        title="Reset to the first step"
        aria-label="Reset pipeline"
      >
        <RotateCcw size={12} />
      </Button>
      <span className="mx-0.5 h-4 w-px bg-line" />
      <Select
        aria-label="Animation speed"
        className="h-6 w-[4.4rem] px-1.5 text-[10px]"
        value={String(playbackSpeed)}
        onChange={(event) => setPlaybackSpeed(Number(event.target.value))}
        title="Animation speed"
      >
        <option value="0.5">0.5×</option>
        <option value="1">1×</option>
        <option value="1.5">1.5×</option>
        <option value="2">2×</option>
      </Select>
      <span className="ml-1 min-w-[42px] text-right font-mono text-[10px] tabular-nums text-muted">
        {total === 0 ? '—' : `${activeStageIndex + 1}/${total}`}
      </span>
    </div>
  )
}

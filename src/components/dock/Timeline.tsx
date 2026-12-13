import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import { useStudio } from '../../store/studio'
import { Button, Select, cn } from '../ui'
import type { StageKind } from '../../types/trace'

const STAGE_DOT: Record<StageKind, string> = {
  from: 'bg-slate-400',
  join: 'bg-blue-500',
  where: 'bg-rose-500',
  group: 'bg-violet-500',
  having: 'bg-amber-500',
  select: 'bg-emerald-500',
  distinct: 'bg-teal-500',
  order: 'bg-blue-500',
  limit: 'bg-slate-400',
}

export function StageProgress() {
  const trace = useStudio((s) => s.trace)
  const activeStageIndex = useStudio((s) => s.activeStageIndex)
  const setActiveStageIndex = useStudio((s) => s.setActiveStageIndex)

  if (!trace || trace.stages.length === 0) {
    return (
      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-3 py-1.5 text-[9px] text-slate-400">
        <span className="inline-flex h-1.5 w-1.5 rounded-full bg-slate-300" />
        The step timeline appears after the query produces its first relation.
      </div>
    )
  }

  return (
    <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-100 bg-slate-50/60 px-2.5 py-1.5">
      {trace.stages.map((stage, index) => {
        const active = index === activeStageIndex
        return (
          <div key={stage.id} className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveStageIndex(index)}
              title={stage.title}
              className={cn(
                'focus-ring inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9px] transition-colors',
                active
                  ? 'border-blue-300 bg-white text-blue-700 shadow-sm'
                  : 'border-transparent text-slate-500 hover:border-slate-200 hover:bg-white',
              )}
            >
              <span
                className={cn(
                  'flex h-3.5 w-3.5 items-center justify-center rounded font-mono text-[8px] font-semibold',
                  active ? 'bg-blue-600 text-white' : 'bg-slate-200/80 text-slate-500',
                )}
              >
                {index + 1}
              </span>
              <span className={cn('h-1.5 w-1.5 rounded-full', STAGE_DOT[stage.kind])} />
              <span className="font-mono font-medium">{stage.opLabel}</span>
              <span className="text-slate-400">{stage.summary.output}</span>
            </button>
            {index < trace.stages.length - 1 && <span className="text-[8px] text-slate-300">→</span>}
          </div>
        )
      })}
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
      >
        <ChevronLeft size={14} />
      </Button>
      <Button
        variant={isPlaying ? 'primary' : 'secondary'}
        size="icon-sm"
        disabled={total === 0}
        onClick={togglePlay}
        title={isPlaying ? 'Pause playback' : 'Play the pipeline'}
      >
        {isPlaying ? <Pause size={12} /> : <Play size={12} />}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={total === 0 || atEnd}
        onClick={nextStage}
        title="Next step"
      >
        <ChevronRight size={14} />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={total === 0}
        onClick={resetTimeline}
        title="Reset to the first step"
      >
        <RotateCcw size={12} />
      </Button>
      <span className="mx-0.5 h-4 w-px bg-slate-200" />
      <Select
        aria-label="Playback speed"
        className="h-6 w-[4.3rem] px-1.5 text-[10px]"
        value={String(playbackSpeed)}
        onChange={(event) => setPlaybackSpeed(Number(event.target.value))}
        title="Playback speed"
      >
        <option value="0.5">0.5×</option>
        <option value="1">1×</option>
        <option value="1.5">1.5×</option>
        <option value="2">2×</option>
      </Select>
      <span className="ml-1 min-w-[42px] text-right font-mono text-[10px] tabular-nums text-slate-500">
        {total === 0 ? '—' : `${activeStageIndex + 1}/${total}`}
      </span>
    </div>
  )
}

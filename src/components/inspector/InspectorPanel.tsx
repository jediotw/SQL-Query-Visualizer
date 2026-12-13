import type { ReactNode } from 'react'
import { BookOpen, FlaskConical, MousePointerClick, Target } from 'lucide-react'
import { useStudio, type InspectorTab } from '../../store/studio'
import { Badge, SegmentedControl, cn } from '../ui'
import { STAGE_META } from '../../lib/stageMeta'
import { ReasoningPanel } from './ReasoningPanel'
import { RowPanel } from './RowPanel'
import { PracticePanel } from './PracticePanel'
import { ComparePanel } from './ComparePanel'

const TABS: Array<{ value: InspectorTab; label: ReactNode }> = [
  { value: 'reason', label: <><BookOpen size={12} /> Explain</> },
  { value: 'row', label: <><MousePointerClick size={12} /> Row</> },
  { value: 'practice', label: <><Target size={12} /> Practice</> },
  { value: 'compare', label: <><FlaskConical size={12} /> Compare</> },
]

export function InspectorPanel() {
  const inspectorTab = useStudio((s) => s.inspectorTab)
  const setInspectorTab = useStudio((s) => s.setInspectorTab)
  const selectedRow = useStudio((s) => s.selectedRow)
  const trace = useStudio((s) => s.trace)
  const activeStageIndex = useStudio((s) => s.activeStageIndex)
  const stage = trace?.stages[Math.min(activeStageIndex, Math.max(0, (trace?.stages.length ?? 1) - 1))]

  const meta = stage ? STAGE_META[stage.kind] : null
  const Icon = meta?.icon

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold tracking-tight text-ink-strong">Reasoning inspector</div>
          <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[10px] text-muted-2">
            {stage && Icon && meta ? (
              <>
                <span className={cn('flex h-3.5 w-3.5 items-center justify-center rounded', meta.soft, meta.text)}>
                  <Icon size={9} strokeWidth={2.4} />
                </span>
                <span className="truncate font-mono uppercase tracking-wide">{stage.opLabel}</span>
                <span aria-hidden>·</span>
                <span>step {activeStageIndex + 1} of {trace?.stages.length ?? 0}</span>
              </>
            ) : (
              <span>No active step</span>
            )}
          </div>
        </div>
        {selectedRow && (
          <Badge tone="blue" dot className="shrink-0">
            Row
          </Badge>
        )}
      </div>

      <div className="border-b border-line px-2 py-1.5">
        <SegmentedControl full size="sm" value={inspectorTab} onChange={setInspectorTab} options={TABS} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
        {inspectorTab === 'reason' && <ReasoningPanel />}
        {inspectorTab === 'row' && <RowPanel />}
        {inspectorTab === 'practice' && <PracticePanel />}
        {inspectorTab === 'compare' && <ComparePanel />}
      </div>
    </div>
  )
}

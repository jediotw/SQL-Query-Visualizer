import type { ReactNode } from 'react'
import { BookOpen, FlaskConical, MousePointerClick, Target } from 'lucide-react'
import { useStudio, type InspectorTab } from '../../store/studio'
import { SegmentedControl } from '../ui'
import { ReasoningPanel } from './ReasoningPanel'
import { RowPanel } from './RowPanel'
import { PracticePanel } from './PracticePanel'
import { ComparePanel } from './ComparePanel'

const TABS: Array<{ value: InspectorTab; label: ReactNode }> = [
  { value: 'reason', label: <><BookOpen size={11} /> Reason</> },
  { value: 'row', label: <><MousePointerClick size={11} /> Row</> },
  { value: 'practice', label: <><Target size={11} /> Practice</> },
  { value: 'compare', label: <><FlaskConical size={11} /> Compare</> },
]

export function InspectorPanel() {
  const inspectorTab = useStudio((s) => s.inspectorTab)
  const setInspectorTab = useStudio((s) => s.setInspectorTab)
  const selectedRow = useStudio((s) => s.selectedRow)
  const trace = useStudio((s) => s.trace)
  const activeStageIndex = useStudio((s) => s.activeStageIndex)
  const stage = trace?.stages[Math.min(activeStageIndex, Math.max(0, (trace?.stages.length ?? 1) - 1))]

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
        <div className="min-w-0">
          <div className="text-[12px] font-semibold tracking-tight text-slate-900">Reasoning inspector</div>
          <div className="truncate text-[9px] uppercase tracking-[0.14em] text-slate-400">
            {stage ? `${stage.opLabel} · step ${activeStageIndex + 1} of ${trace?.stages.length ?? 0}` : 'No active step'}
          </div>
        </div>
        {selectedRow && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" title="A row is selected" />}
      </div>

      <div className="border-b border-slate-100 px-2 py-1.5">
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

import type { ReactNode } from 'react'
import { Binary, Code2, Database, RefreshCw, Settings2, Trophy, Wand2 } from 'lucide-react'
import { useStudio, type MobilePanel } from '../store/studio'
import { CHALLENGES } from '../lib/challenges'
import { Button, SegmentedControl, Tooltip, cn } from './ui'
import { BuilderPanel } from './builder/BuilderPanel'
import { StageCanvas } from './canvas/StageCanvas'
import { InspectorPanel } from './inspector/InspectorPanel'
import { Dock, ValidationPill } from './dock/Dock'
import { ChallengeModal } from './ChallengeModal'
import { DataEditorModal } from './DataEditorModal'

const MOBILE_TABS: Array<{ value: MobilePanel; label: ReactNode }> = [
  { value: 'build', label: <><Wand2 size={11} /> Build</> },
  { value: 'canvas', label: <><Database size={11} /> Canvas</> },
  { value: 'explain', label: <><Code2 size={11} /> Explain</> },
]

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

  if (!dataset) return null

  const totalRows = dataset.tableOrder.reduce((sum, name) => sum + (dataset.tables[name]?.rows.length ?? 0), 0)
  const activeChallenge = CHALLENGES.find((challenge) => challenge.id === challengeId)

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#f6f8fb]">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 sm:gap-3 sm:px-4">
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm">
            <Binary size={16} strokeWidth={2.4} />
          </div>
          <div className="leading-tight">
            <div className="text-[13px] font-semibold tracking-tight text-slate-900">Query Studio</div>
            <div className="hidden text-[9px] font-medium uppercase tracking-[0.14em] text-slate-400 sm:block">
              Bookstore · {dataset.tableOrder.length} table{dataset.tableOrder.length === 1 ? '' : 's'} · {totalRows} rows
            </div>
          </div>
        </div>

        {activeChallenge && (
          <button
            type="button"
            onClick={openChallengeModal}
            className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9px] font-medium text-emerald-700 hover:bg-emerald-100 md:inline-flex"
            title="Open the active challenge"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {activeChallenge.title}
          </button>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          <ValidationPill />
          <SegmentedControl
            size="sm"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'builder', label: <><Wand2 size={11} /> <span className="hidden sm:inline">Builder</span></> },
              { value: 'editor', label: <><Code2 size={11} /> <span className="hidden sm:inline">SQL</span></> },
            ]}
          />
          <span className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:block" />
          <Tooltip label="Generate fresh rows with the same schema">
            <Button variant="ghost" size="icon-sm" className="text-slate-500" onClick={regenerateStudioData} aria-label="Regenerate data">
              <RefreshCw size={14} />
            </Button>
          </Tooltip>
          <Tooltip label="Edit the dataset rows">
            <Button variant="ghost" size="icon-sm" className="text-slate-500" onClick={() => openDataEditor()} aria-label="Edit data">
              <Database size={14} />
            </Button>
          </Tooltip>
          <Tooltip label="Challenges">
            <Button variant="ghost" size="icon-sm" className="text-slate-500" onClick={openChallengeModal} aria-label="Challenges">
              <Trophy size={14} />
            </Button>
          </Tooltip>
          <Tooltip label="Back to dataset setup">
            <Button variant="ghost" size="icon-sm" className="text-slate-500" onClick={backToSetup} aria-label="Setup">
              <Settings2 size={14} />
            </Button>
          </Tooltip>
        </div>
      </header>

      <div className="border-b border-slate-200 bg-white px-2 py-1.5 lg:hidden">
        <SegmentedControl full size="sm" value={mobilePanel} onChange={setMobilePanel} options={MOBILE_TABS} />
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside
          className={cn(
            'w-full shrink-0 border-r border-slate-200 bg-white lg:w-[306px] xl:w-[334px]',
            mobilePanel !== 'build' && 'hidden lg:block',
          )}
        >
          <BuilderPanel />
        </aside>

        <main className={cn('min-w-0 flex-1', mobilePanel !== 'canvas' && 'hidden lg:block')}>
          <StageCanvas />
        </main>

        <aside
          className={cn(
            'w-full shrink-0 border-l border-slate-200 bg-white lg:w-[326px] xl:w-[356px]',
            mobilePanel !== 'explain' && 'hidden lg:block',
          )}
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

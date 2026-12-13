import { AlertCircle, Eye, Table2 } from 'lucide-react'
import { useStudio } from '../../store/studio'
import { Badge, EmptyState, Spinner } from '../ui'
import { ResultTable } from '../DataTable'
import { plural } from '../../lib/display'

export function ResultDock() {
  const mode = useStudio((s) => s.mode)
  const trace = useStudio((s) => s.trace)
  const traceError = useStudio((s) => s.traceError)
  const editorRaw = useStudio((s) => s.editorRaw)
  const editorMeta = useStudio((s) => s.editorMeta)
  const predictionMode = useStudio((s) => s.predictionMode)
  const revealedStages = useStudio((s) => s.revealedStages)
  const setInspectorTab = useStudio((s) => s.setInspectorTab)

  if (mode === 'editor' && editorRaw.loading && !trace) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-[11px] text-slate-400">
        <Spinner /> Running the statement in SQLite…
      </div>
    )
  }

  if (mode === 'editor' && editorRaw.error && !trace) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-500">
          <AlertCircle size={17} />
        </div>
        <div className="text-xs font-semibold text-slate-800">SQLite rejected this statement</div>
        <p className="max-w-lg text-[10px] leading-4 text-slate-500">{editorRaw.error}</p>
        <p className="text-[9px] text-slate-400">Fix the editor content and press Run. Nothing is simulated.</p>
      </div>
    )
  }

  if (!trace && !editorRaw.result) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <EmptyState
          icon={<Table2 size={20} />}
          title={traceError ? 'No result to show' : 'No result yet'}
          body={
            traceError ??
            'Build a valid query or run SQL in editor mode. The final rows produced by the real engine appear here.'
          }
          compact
        />
      </div>
    )
  }

  const finalized = trace
    ? { columns: trace.finalColumns.map((column) => column.label), rows: trace.finalRows }
    : editorRaw.result!

  const masked =
    Boolean(trace) &&
    predictionMode &&
    trace!.stages.length > 1 &&
    revealedStages.length < trace!.stages.length - 1

  const rawOnly = mode === 'editor' && !trace

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          <Table2 size={12} className="text-slate-400" />
          <span className="text-[10px] font-semibold text-slate-700">Result</span>
          <Badge tone={rawOnly ? 'amber' : 'green'}>{rawOnly ? 'raw SQLite' : 'visualized'}</Badge>
        </div>
        <div className="ml-auto flex items-center gap-2 text-[9px] text-slate-400">
          <span className="font-mono">
            {plural(finalized.rows.length, 'row')} · {plural(finalized.columns.length, 'column')}
          </span>
          {trace && <span className="hidden sm:inline">pipeline output</span>}
        </div>
      </div>

      {rawOnly && (
        <div className="border-b border-amber-100 bg-amber-50/60 px-3 py-1.5 text-[9px] leading-4 text-amber-800">
          SQLite executed this statement, but it is outside the animated subset, so there is no step trace or
          visual verification for it.
        </div>
      )}

      {mode === 'editor' && editorMeta.unsupported.length > 0 && !trace && (
        <div className="border-b border-amber-100 bg-amber-50/60 px-3 py-1.5 text-[9px] leading-4 text-amber-800">
          {editorMeta.unsupported[0]}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto p-2.5">
        {masked ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-blue-200 bg-blue-50/40 p-6 text-center">
            <Eye size={19} className="text-blue-400" />
            <div className="text-xs font-semibold text-blue-800">Final result hidden for prediction practice</div>
            <p className="max-w-md text-[10px] leading-4 text-blue-700/70">
              Walk through the steps and reveal each stage’s rows. The final result unlocks once the pipeline is fully
              revealed, or turn off prediction mode in the Practice tab.
            </p>
            <button
              type="button"
              onClick={() => setInspectorTab('practice')}
              className="mt-1 rounded-md border border-blue-200 bg-white px-2 py-1 text-[10px] font-medium text-blue-700 hover:bg-blue-50"
            >
              Open prediction settings
            </button>
          </div>
        ) : (
          <ResultTable columns={finalized.columns} rows={finalized.rows} />
        )}
      </div>
    </div>
  )
}

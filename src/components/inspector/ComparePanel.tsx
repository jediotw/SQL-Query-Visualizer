import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, FlaskConical, Play, RefreshCw, ShieldCheck } from 'lucide-react'
import { useStudio } from '../../store/studio'
import { availableComparisons } from '../../lib/challenges'
import { runSqlOnDataset, type SqlResult } from '../../engine/sqlite'
import { Badge, Button, EmptyState, Select, SectionLabel, Spinner, cn } from '../ui'
import { ResultTable } from '../DataTable'

interface RunState {
  loading: boolean
  a: SqlResult | null
  b: SqlResult | null
  error: string | null
}

const emptyRun: RunState = { loading: false, a: null, b: null, error: null }

export function ComparePanel() {
  const dataset = useStudio((s) => s.dataset)!
  const setMode = useStudio((s) => s.setMode)
  const setEditorSql = useStudio((s) => s.setEditorSql)
  const runEditor = useStudio((s) => s.runEditor)
  const showToast = useStudio((s) => s.showToast)

  const available = useMemo(() => availableComparisons(dataset.tableOrder), [dataset.tableOrder])
  const [selectedId, setSelectedId] = useState(available[0]?.id ?? '')
  const preset = available.find((item) => item.id === selectedId) ?? available[0]
  const [state, setState] = useState<RunState>(emptyRun)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (!preset) {
      setState(emptyRun)
      return
    }
    let cancelled = false
    setState({ loading: true, a: null, b: null, error: null })
    Promise.all([runSqlOnDataset(dataset, preset.a.sql), runSqlOnDataset(dataset, preset.b.sql)])
      .then(([a, b]) => {
        if (cancelled) return
        setState({ loading: false, a, b, error: null })
      })
      .catch((error) => {
        if (cancelled) return
        setState({
          loading: false,
          a: null,
          b: null,
          error: error instanceof Error ? error.message : 'SQLite could not execute the comparison.',
        })
      })
    return () => {
      cancelled = true
    }
  }, [dataset, preset, nonce])

  if (available.length === 0) {
    return (
      <EmptyState
        icon={<FlaskConical size={20} />}
        title="No comparisons for this dataset"
        body="The curated comparison lab needs at least two related tables. Add more tables in the setup screen to unlock it."
      />
    )
  }

  const openInEditor = (sql: string) => {
    setMode('editor')
    setEditorSql(sql)
    void runEditor()
    showToast('Loaded the comparison into the SQL editor.')
  }

  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-card">
        <SectionLabel
          right={
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-slate-400"
              title="Run the comparison again"
              onClick={() => setNonce((value) => value + 1)}
              disabled={state.loading}
            >
              <RefreshCw size={12} />
            </Button>
          }
        >
          Compare operations
        </SectionLabel>
        <p className="mt-1 text-[10px] leading-4 text-slate-500">
          Two real statements, executed side by side in SQLite. This lab is not animated through the logical pipeline;
          it exists to contrast operations that the visualizer cannot trace.
        </p>
        <Select
          className="mt-2 w-full text-[11px]"
          value={preset?.id ?? ''}
          onChange={(event) => setSelectedId(event.target.value)}
        >
          {available.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </Select>
        {preset && <p className="mt-1.5 text-[10px] leading-4 text-slate-400">{preset.subtitle}</p>}
      </div>

      {state.error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-[10px] leading-4 text-rose-700">
          {state.error}
        </div>
      )}

      {preset && (
        <>
          <div className="grid gap-2">
            {(['a', 'b'] as const).map((side) => {
              const entry = preset[side]
              const result = side === 'a' ? state.a : state.b
              return (
                <div key={side} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
                  <div className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50/60 px-2.5 py-1.5">
                    <span
                      className={cn(
                        'flex h-4 w-4 items-center justify-center rounded font-mono text-[8px] font-semibold',
                        side === 'a' ? 'bg-blue-100 text-blue-700' : 'bg-violet-100 text-violet-700',
                      )}
                    >
                      {side.toUpperCase()}
                    </span>
                    <span className="truncate text-[10px] font-semibold text-slate-700">{entry.title}</span>
                    <Button
                      variant="ghost"
                      size="xs"
                      className="ml-auto h-5 px-1.5 text-[9px] text-blue-600"
                      onClick={() => openInEditor(entry.sql)}
                    >
                      Open <ArrowRight size={9} />
                    </Button>
                  </div>
                  <pre className="max-h-24 overflow-auto border-b border-slate-100 bg-slate-900 px-2.5 py-2 font-mono text-[9px] leading-4 text-slate-100">
                    {entry.sql}
                  </pre>
                  <div className="px-2.5 py-1.5 text-[9px] leading-4 text-slate-500">{entry.note}</div>
                  <div className="px-2.5 pb-2.5">
                    {state.loading ? (
                      <div className="flex items-center gap-2 px-1 py-3 text-[10px] text-slate-400">
                        <Spinner /> Running in SQLite…
                      </div>
                    ) : result ? (
                      <>
                        <ResultTable
                          columns={result.columns}
                          rows={result.rows}
                          compact
                          maxHeight="168px"
                          emptyLabel="No rows."
                        />
                        <div className="mt-1 text-right text-[8px] text-slate-400">
                          {result.rows.length} row{result.rows.length === 1 ? '' : 's'} · {result.columns.length} column
                          {result.columns.length === 1 ? '' : 's'}
                        </div>
                      </>
                    ) : (
                      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-2 py-4 text-center text-[10px] text-slate-400">
                        No result yet.
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
            <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-emerald-700">
              <FlaskConical size={11} /> Takeaway
            </div>
            <p className="mt-1 text-[10px] leading-[1.65] text-emerald-900/80">{preset.takeaway}</p>
          </div>

          <div className="flex items-start gap-1.5 px-1 text-[9px] leading-4 text-slate-400">
            <ShieldCheck size={11} className="mt-0.5 shrink-0" />
            Results come from SQLite WASM. Only statements inside the visualized subset can be opened in the animated
            pipeline; unsupported ones still run in the raw result tab with an explanation.
          </div>
        </>
      )}

      <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-2">
        <Play size={11} className="shrink-0 text-slate-400" />
        <span className="text-[9px] leading-4 text-slate-500">
          For step-by-step animations, build the query in the visual builder or load supported SQL in editor mode.
        </span>
        <Badge tone="slate" className="ml-auto shrink-0">
          raw SQLite
        </Badge>
      </div>
    </div>
  )
}

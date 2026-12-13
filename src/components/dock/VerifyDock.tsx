import { AlertTriangle, CheckCircle2, Clock3, Database, Info, MinusCircle, ShieldCheck } from 'lucide-react'
import { useStudio } from '../../store/studio'
import { Badge, EmptyState, cn, type Tone } from '../ui'
import { ResultTable } from '../DataTable'
import { plural } from '../../lib/display'

const STATUS_META: Record<
  string,
  { label: string; tone: Tone; icon: typeof CheckCircle2; color: string; bg: string; border: string }
> = {
  ok: {
    label: 'Verified',
    tone: 'green',
    icon: CheckCircle2,
    color: 'text-emerald-700',
    bg: 'bg-emerald-50/60',
    border: 'border-emerald-200',
  },
  pending: {
    label: 'Verifying',
    tone: 'blue',
    icon: Clock3,
    color: 'text-blue-700',
    bg: 'bg-blue-50/50',
    border: 'border-blue-200',
  },
  mismatch: {
    label: 'Mismatch',
    tone: 'red',
    icon: AlertTriangle,
    color: 'text-rose-700',
    bg: 'bg-rose-50/50',
    border: 'border-rose-200',
  },
  error: {
    label: 'SQLite error',
    tone: 'red',
    icon: AlertTriangle,
    color: 'text-rose-700',
    bg: 'bg-rose-50/50',
    border: 'border-rose-200',
  },
  skipped: {
    label: 'Not verified',
    tone: 'slate',
    icon: MinusCircle,
    color: 'text-slate-600',
    bg: 'bg-slate-50/60',
    border: 'border-slate-200',
  },
}

export function VerifyDock() {
  const trace = useStudio((s) => s.trace)
  const traceError = useStudio((s) => s.traceError)
  const validation = useStudio((s) => s.validation)
  const editorRaw = useStudio((s) => s.editorRaw)
  const editorMeta = useStudio((s) => s.editorMeta)
  const mode = useStudio((s) => s.mode)

  if (!trace && !editorRaw.result) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <EmptyState
          icon={<ShieldCheck size={20} />}
          title="Nothing to verify yet"
          body={
            traceError ??
            'Run a query first. Every executable statement is sent to SQLite WASM and compared cell by cell with the visualized pipeline.'
          }
          compact
        />
      </div>
    )
  }

  if (!trace) {
    const raw = editorRaw.result
    return (
      <div className="flex h-full flex-col gap-2 overflow-y-auto p-2.5">
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-amber-800">
            <AlertTriangle size={12} /> Executed, but not visualizable
          </div>
          <p className="mt-1 text-[10px] leading-4 text-amber-800/80">
            {editorMeta.error ??
              editorMeta.unsupported[0] ??
              traceError ??
              'This statement is outside the animated SQL subset.'}
          </p>
          {raw && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[9px] text-amber-700">
              <Badge tone="amber">raw SQLite</Badge>
              <span>{plural(raw.rows.length, 'row')}</span>
              <span>·</span>
              <span>{plural(raw.columns.length, 'column')}</span>
            </div>
          )}
          <p className="mt-1.5 text-[9px] leading-4 text-amber-700/70">
            There is no logical trace to compare against, so the studio does not claim verification. Use the Result tab
            to inspect the real rows returned by SQLite.
          </p>
        </div>
        {raw && (
          <ResultTable columns={raw.columns} rows={raw.rows} compact maxHeight="220px" />
        )}
      </div>
    )
  }

  const meta = STATUS_META[validation.status] ?? STATUS_META.skipped
  const Icon = meta.icon
  const sqliteRows = validation.sqliteRows
  const sqliteColumns = validation.sqliteColumns

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-1.5">
        <ShieldCheck size={12} className="text-slate-400" />
        <span className="text-[10px] font-semibold text-slate-700">SQLite verification</span>
        <Badge tone={meta.tone} dot className="ml-auto">
          {meta.label}
        </Badge>
      </div>

      <div className="space-y-2 p-2.5">
        <div className={cn('rounded-xl border p-3', meta.border, meta.bg)}>
          <div className={cn('flex items-center gap-1.5 text-[11px] font-semibold', meta.color)}>
            <Icon size={13} /> {meta.label}
          </div>
          <p className="mt-1 text-[10px] leading-[1.65] text-slate-600">{validation.message}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[9px]">
            <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-slate-600">
              pipeline: {validation.pipelineRowCount ?? trace.finalRows.length} rows
            </span>
            <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-slate-600">
              SQLite: {validation.sqliteRowCount ?? '—'} rows
            </span>
            <span className="inline-flex items-center gap-1 text-slate-400">
              <Database size={9} /> sql.js {mode === 'editor' ? '· editor SQL' : '· generated SQL'}
            </span>
          </div>
          {validation.details && validation.details.length > 0 && (
            <ul className="mt-2 space-y-1">
              {validation.details.map((detail) => (
                <li key={detail} className="flex items-start gap-1.5 text-[9px] leading-4 text-slate-500">
                  <Info size={9} className="mt-0.5 shrink-0 text-slate-400" />
                  {detail}
                </li>
              ))}
            </ul>
          )}
        </div>

        {sqliteColumns && sqliteRows && sqliteRows.length > 0 && (
          <div>
            <div className="mb-1 flex items-center gap-1.5 px-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              <Database size={10} /> Rows returned by SQLite
            </div>
            <ResultTable columns={sqliteColumns} rows={sqliteRows} compact maxHeight="190px" />
          </div>
        )}

        {trace.warnings.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
            <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-amber-700">
              <AlertTriangle size={10} /> Query caveats
            </div>
            <ul className="mt-1 space-y-1">
              {trace.warnings.map((warning) => (
                <li key={warning} className="text-[9px] leading-4 text-amber-800">
                  {warning}
                </li>
              ))}
            </ul>
          </div>
        )}

        {trace.engineNotes.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-white p-2.5">
            <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              <Info size={10} /> Execution notes
            </div>
            <ul className="mt-1 space-y-1">
              {trace.engineNotes.map((note) => (
                <li key={note} className="text-[9px] leading-4 text-slate-500">
                  {note}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-start gap-1.5 px-1 text-[9px] leading-4 text-slate-400">
          <ShieldCheck size={11} className="mt-0.5 shrink-0" />
          Verification compares row multisets and values. Ties in ORDER BY may legitimately appear in a different order,
          and the visualization is a logical relational pipeline rather than a physical query plan.
        </div>
      </div>
    </div>
  )
}

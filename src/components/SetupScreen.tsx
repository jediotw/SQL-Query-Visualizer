import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Binary,
  Database,
  GitBranch,
  KeyRound,
  Layers,
  Link2,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Table2,
  Wand2,
} from 'lucide-react'
import { useStudio } from '../store/studio'
import { bookstoreSchema, getRelationships } from '../data/schema'
import { Badge, Button, Input, SegmentedControl, SectionLabel, cn } from './ui'
import { formatValue } from '../lib/display'

const ACCENTS: Record<string, { bg: string; text: string; border: string; bar: string }> = {
  indigo: { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', bar: 'bg-indigo-400' },
  blue: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', bar: 'bg-blue-400' },
  teal: { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200', bar: 'bg-teal-400' },
  amber: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', bar: 'bg-amber-400' },
}

const FEATURES = [
  {
    icon: GitBranch,
    title: 'Logical order, made visible',
    body: 'FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER → LIMIT.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified, never invented',
    body: 'Every generated query is executed in SQLite WASM and compared with the visual result.',
  },
  {
    icon: Sparkles,
    title: 'Reason about every row',
    body: 'Inspect predictions, row journeys, NULL semantics, and what-if variants.',
  },
]

export default function SetupScreen() {
  const setup = useStudio((s) => s.setup)
  const setSetupTableCount = useStudio((s) => s.setSetupTableCount)
  const setSetupSeedText = useStudio((s) => s.setSetupSeedText)
  const regenerateSetup = useStudio((s) => s.regenerateSetup)
  const startStudio = useStudio((s) => s.startStudio)

  const [previewTable, setPreviewTable] = useState<string>(setup.dataset.tableOrder[0])
  const dataset = setup.dataset
  const tables = dataset.tableOrder.map((name) => bookstoreSchema.tables.find((t) => t.name === name)!)
  const activeTable = dataset.tableOrder.includes(previewTable) ? previewTable : dataset.tableOrder[0]
  const tableData = dataset.tables[activeTable]
  const tableSchema = bookstoreSchema.tables.find((t) => t.name === activeTable)
  const relationships = useMemo(() => getRelationships(dataset.tableOrder), [dataset.tableOrder])
  const totalRows = dataset.tableOrder.reduce((sum, name) => sum + (dataset.tables[name]?.rows.length ?? 0), 0)

  return (
    <div className="min-h-full bg-[#f7f9fc]">
      <div className="grid-backdrop">
        <div className="border-b border-slate-200/80 bg-white/80 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm">
                <Binary size={16} strokeWidth={2.4} />
              </div>
              <div className="leading-tight">
                <div className="text-[13px] font-semibold tracking-tight text-slate-900">Query Studio</div>
                <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400">
                  Relational reasoning lab
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-1.5 text-[11px] text-slate-500 sm:flex">
                <ShieldCheck size={13} className="text-emerald-500" />
                SQLite-verified
              </span>
              <Button variant="primary" size="sm" onClick={startStudio} className="gap-1.5">
                Open studio <ArrowRight size={13} />
              </Button>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-6xl px-5 pb-16 pt-10 sm:pt-14">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-end"
          >
            <div>
              <Badge tone="blue" dot className="mb-4">
                Interactive SQL laboratory
              </Badge>
              <h1 className="max-w-2xl text-3xl font-semibold leading-[1.15] tracking-[-0.03em] text-slate-900 sm:text-[2.6rem]">
                See how a query changes data,
                <span className="text-blue-600"> one step at a time.</span>
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-6 text-slate-500">
                Build or paste a query, then watch real bookstore rows move through joins, filters, groups, and
                projections. Every row keeps its history — every result is checked against SQLite.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Database size={13} className="text-blue-500" /> Real SQLite WASM
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Table2 size={13} className="text-blue-500" /> Editable sample data
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MousePointerIcon /> Row-level provenance
                </span>
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {FEATURES.map((feature) => (
                <div
                  key={feature.title}
                  className="rounded-xl border border-slate-200/80 bg-white/80 p-3.5 shadow-card backdrop-blur-sm"
                >
                  <feature.icon size={15} className="text-blue-500" />
                  <div className="mt-2 text-[11px] font-semibold leading-4 text-slate-800">{feature.title}</div>
                  <div className="mt-1 text-[10px] leading-4 text-slate-500">{feature.body}</div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Dataset configuration ------------------------------------------ */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 }}
            className="mt-10 grid gap-4 lg:grid-cols-[340px_1fr]"
          >
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
              <SectionLabel>Choose your dataset</SectionLabel>
              <p className="mt-1.5 text-xs leading-5 text-slate-500">
                The same fixed Bookstore schema grows in dependency order. Start small or expose all four tables.
              </p>

              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>Tables</span>
                  <span className="text-slate-400">{setup.tableCount} of 4</span>
                </div>
                <SegmentedControl
                  full
                  value={String(setup.tableCount)}
                  onChange={(value) => {
                    const next = Number(value)
                    const nextTables = storeTablesForCount(next)
                    setSetupTableCount(next)
                    if (!nextTables.includes(activeTable)) {
                      // keep the preview in sync after the dataset changes
                      setPreviewTable(nextTables[0])
                    }
                  }}
                  options={[1, 2, 3, 4].map((count) => ({
                    value: String(count),
                    label: (
                      <span className="inline-flex items-center gap-1">
                        {count}
                        <span className="hidden text-[9px] font-normal text-slate-400 sm:inline">tbl</span>
                      </span>
                    ),
                  }))}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {storeTablesForCount(setup.tableCount).map((name) => (
                    <span
                      key={name}
                      className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-5">
                <label className="mb-1.5 block text-[11px] font-medium text-slate-600" htmlFor="seed">
                  Random seed
                </label>
                <div className="flex gap-1.5">
                  <Input
                    id="seed"
                    value={setup.seedText}
                    onChange={(event) => setSetupSeedText(event.target.value.replace(/[^0-9]/g, ''))}
                    className="flex-1 font-mono"
                    placeholder="e.g. 482913"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-8"
                    onClick={() => {
                      const seed = Number(setup.seedText)
                      if (Number.isFinite(seed) && seed > 0) regenerateSetup(seed)
                      else regenerateSetup()
                    }}
                    title="Rebuild the dataset from this seed"
                  >
                    Apply
                  </Button>
                  <Button variant="secondary" size="icon-sm" className="h-8 w-8" onClick={() => regenerateSetup()} title="Random seed">
                    <RefreshCw size={13} />
                  </Button>
                </div>
                <p className="mt-1.5 text-[10px] leading-4 text-slate-400">
                  A seed reproduces the exact same rows, including optional NULLs and unmatched records.
                </p>
              </div>

              <div className="mt-5 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Rows generated</span>
                  <span className="font-mono font-medium text-slate-700">{totalRows}</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Relationships</span>
                  <span className="font-mono font-medium text-slate-700">{relationships.length}</span>
                </div>
              </div>

              <Button variant="primary" size="md" className="mt-5 w-full justify-between" onClick={startStudio}>
                <span className="inline-flex items-center gap-2">
                  <Play size={14} /> Start building
                </span>
                <ArrowRight size={14} />
              </Button>
              <p className="mt-2 text-center text-[10px] text-slate-400">You can change the data later in the studio.</p>
            </div>

            {/* Schema cards ------------------------------------------------- */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              {tables.map((table, index) => {
                const accent = ACCENTS[table.accent] ?? ACCENTS.blue
                const data = dataset.tables[table.name]
                return (
                  <button
                    key={table.name}
                    type="button"
                    onClick={() => setPreviewTable(table.name)}
                    className={cn(
                      'group relative overflow-hidden rounded-xl border bg-white p-3.5 text-left shadow-card transition-all hover:-translate-y-px hover:shadow-float',
                      previewTable === table.name ? 'border-blue-300 ring-1 ring-blue-100' : 'border-slate-200',
                    )}
                  >
                    <div className={cn('absolute inset-x-0 top-0 h-0.5', accent.bar)} />
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={cn('flex h-7 w-7 items-center justify-center rounded-lg border', accent.bg, accent.border)}>
                          <Table2 size={14} className={accent.text} />
                        </div>
                        <div>
                          <div className="font-mono text-xs font-semibold text-slate-800">{table.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {index + 1} · {data.rows.length} rows
                          </div>
                        </div>
                      </div>
                      <Badge tone="slate">{table.columns.length} cols</Badge>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {table.columns.slice(0, 6).map((column) => (
                        <span
                          key={column.name}
                          className={cn(
                            'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px]',
                            column.primaryKey
                              ? 'border-blue-200 bg-blue-50 text-blue-600'
                              : column.references
                                ? 'border-amber-200 bg-amber-50 text-amber-600'
                                : 'border-slate-200 bg-slate-50 text-slate-500',
                          )}
                        >
                          {column.primaryKey && <KeyRound size={8} />}
                          {column.references && <Link2 size={8} />}
                          {column.name}
                        </span>
                      ))}
                    </div>
                  </button>
                )
              })}
              {Array.from({ length: Math.max(0, 4 - tables.length) }).map((_, index) => (
                <div
                  key={`locked-${index}`}
                  className="flex min-h-[104px] items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/40 px-4 py-3 text-[11px] text-slate-400"
                >
                  <Layers size={14} /> Add {storeTablesForCount(tables.length + 1 + index).slice(-1)[0]} to unlock more
                </div>
              ))}
            </div>
          </motion.div>

          {/* Data preview --------------------------------------------------- */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.16 }}
            className="mt-4 rounded-2xl border border-slate-200 bg-white shadow-card"
          >
            <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-800">Data preview</div>
                <div className="text-[10px] text-slate-400">Real rows from the generated dataset — not illustrations.</div>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {dataset.tableOrder.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setPreviewTable(name)}
                    className={cn(
                      'focus-ring rounded-md px-2 py-1 font-mono text-[10px] font-medium transition-colors',
                      activeTable === name ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100',
                    )}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <div className="p-3">
              {tableSchema && tableData && (
                <>
                  <div className="mb-2 flex flex-wrap items-center gap-2 px-1">
                    <span className="text-xs font-medium text-slate-600">{tableSchema.label}</span>
                    <span className="text-[10px] text-slate-400">{tableSchema.description}</span>
                  </div>
                  <div className="overflow-auto rounded-lg border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="bg-slate-50">
                        <tr>
                          {tableSchema.columns.map((column) => (
                            <th key={column.name} className="whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5">
                              <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-600">
                                {column.primaryKey && <KeyRound size={9} className="text-blue-500" />}
                                {column.references && <Link2 size={9} className="text-amber-500" />}
                                {column.name}
                              </div>
                              <div className="font-mono text-[8px] font-normal uppercase text-slate-400">{column.type}</div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {tableData.rows.slice(0, 5).map((row, rowIndex) => (
                          <tr key={rowIndex} className="border-b border-slate-100 last:border-0">
                            {tableSchema.columns.map((column) => (
                              <td
                                key={column.name}
                                className={cn(
                                  'max-w-[16rem] truncate whitespace-nowrap px-2.5 py-1.5 text-slate-700',
                                  row[column.name] === null && 'italic text-slate-400',
                                )}
                              >
                                {formatValue(row[column.name] ?? null)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {tableData.rows.length > 5 && (
                    <div className="px-1 pt-1.5 text-right text-[10px] text-slate-400">
                      Showing 5 of {tableData.rows.length} rows
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>

          <div className="mt-4 flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-white/60 px-4 py-3 text-[10px] leading-4 text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <span className="inline-flex items-center gap-1.5">
              <Wand2 size={12} className="text-slate-400" />
              Visualized subset: SELECT, FROM, joins, WHERE, GROUP BY, HAVING, DISTINCT, ORDER BY, LIMIT/OFFSET, and
              COUNT/SUM/AVG/MIN/MAX.
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={12} className="text-slate-400" />
              The studio shows logical relational semantics, not the storage engine’s physical plan.
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

function storeTablesForCount(count: number): string[] {
  return ['authors', 'books', 'sales', 'reviews'].slice(0, Math.max(1, Math.min(4, count)))
}

function MousePointerIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-blue-500">
      <path d="m4 4 7.07 17 2.51-7.39L21 11.07z" />
    </svg>
  )
}

import { useMemo } from 'react'
import { AlertTriangle, Database, Plus, Trash2, X } from 'lucide-react'
import { useStudio } from '../store/studio'
import { getTableSchema } from '../data/schema'
import { validateDataset } from '../data/generator'
import { formatRaw } from '../lib/display'
import { Badge, Button, Modal, cn } from './ui'

export function DataEditorModal() {
  const open = useStudio((s) => s.dataModalOpen)
  const draft = useStudio((s) => s.dataDraft)
  const draftTable = useStudio((s) => s.dataDraftTable)
  const close = useStudio((s) => s.closeDataEditor)
  const setDraftTable = useStudio((s) => s.setDataDraftTable)
  const updateDraftCell = useStudio((s) => s.updateDraftCell)
  const addDraftRow = useStudio((s) => s.addDraftRow)
  const deleteDraftRow = useStudio((s) => s.deleteDraftRow)
  const applyDraft = useStudio((s) => s.applyDraft)

  const liveIssues = useMemo(() => (draft ? validateDataset(draft) : []), [draft])
  const table = draft?.tables[draftTable]
  const schema = getTableSchema(draftTable)
  const issueKeys = new Set(
    liveIssues.filter((issue) => issue.table === draftTable).map((issue) => `${issue.rowIndex}:${issue.column}`),
  )

  if (!open || !draft) return null

  const tableOrder = draft.tableOrder
  const currentIssues = liveIssues.filter((issue) => issue.table === draftTable)

  return (
    <Modal
      open={open}
      onClose={close}
      title="Edit dataset"
      subtitle="Change cells, add or remove rows, then apply. Foreign keys, types, uniqueness, and non-null rules are validated before the query is re-evaluated."
      width="max-w-6xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px]">
            {liveIssues.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-rose-600">
                <AlertTriangle size={12} /> {liveIssues.length} issue{liveIssues.length === 1 ? '' : 's'} must be fixed
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-emerald-600">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Dataset is valid
              </span>
            )}
            <span className="text-muted-2">· {draft.tableOrder.reduce((sum, name) => sum + (draft.tables[name]?.rows.length ?? 0), 0)} rows total</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button variant="secondary" size="sm" onClick={close}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={applyDraft} disabled={liveIssues.length > 0}>
              Apply changes
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col">
        <div className="flex flex-wrap items-center gap-1 border-b border-line px-4 py-2">
          {tableOrder.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setDraftTable(name)}
              className={cn(
                'focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors',
                name === draftTable ? 'bg-action text-white' : 'text-muted hover:bg-panel-3',
              )}
            >
              <Database size={10} />
              {name}
              <span className={cn('text-[9px]', name === draftTable ? 'text-muted-2' : 'text-muted-2')}>
                {draft.tables[name]?.rows.length ?? 0}
              </span>
            </button>
          ))}
          <div className="ml-auto flex items-center gap-1.5">
            <Badge tone="amber">draft</Badge>
            <Button variant="ghost" size="icon-sm" onClick={close} title="Close without applying">
              <X size={14} />
            </Button>
          </div>
        </div>

        {schema && table && (
          <div className="p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2 px-1">
              <span className="text-[12px] font-medium text-ink">{schema.label}</span>
              <span className="text-[11px] text-muted-2">{schema.description}</span>
              <span className="ml-auto font-mono text-[10px] text-muted-2">
                {table.rows.length} row{table.rows.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="overflow-auto rounded-lg border border-line">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 bg-panel-2/95 backdrop-blur">
                  <tr>
                    <th className="w-10 border-b border-line px-2 py-1.5 text-right text-[10px] font-medium uppercase tracking-wide text-muted-2">
                      #
                    </th>
                    {schema.columns.map((column) => (
                      <th key={column.name} className="border-b border-line px-2 py-1.5">
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-ink">
                          {column.primaryKey && <span className="h-1.5 w-1.5 rounded-full bg-pk" title="Primary key" />}
                          {column.references && <span className="h-1.5 w-1.5 rounded-full bg-fk" title="Foreign key" />}
                          {column.name}
                        </div>
                        <div className="font-mono text-[9px] font-normal uppercase text-muted-2">
                          {column.type}
                          {!column.nullable && !column.primaryKey ? ' · required' : ''}
                        </div>
                      </th>
                    ))}
                    <th className="w-8 border-b border-line px-1 py-1.5" />
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="border-b border-line last:border-0 hover:bg-panel-2/40">
                      <td className="px-2 py-0.5 text-right align-middle font-mono text-[10px] tabular-nums text-muted-2">
                        {rowIndex + 1}
                      </td>
                      {schema.columns.map((column) => {
                        const key = `${rowIndex}:${column.name}`
                        const invalid = issueKeys.has(key)
                        const value = row[column.name] ?? null
                        return (
                          <td key={column.name} className="px-0.5 py-0.5 align-middle">
                            <input
                              value={formatRaw(value)}
                              onChange={(event) => updateDraftCell(draftTable, rowIndex, column.name, event.target.value)}
                              placeholder={column.nullable ? 'NULL' : column.type}
                              title={`${draftTable}.${column.name} (${column.type})${
                                column.references ? ` → ${column.references.table}.${column.references.column}` : ''
                              }`}
                              className={cn(
                                'h-7 w-full min-w-[74px] rounded border bg-transparent px-1.5 font-mono text-[11px] text-ink outline-none transition-colors placeholder:italic placeholder:text-muted-2 hover:border-line focus:border-accent focus:bg-panel focus:ring-2 focus:ring-accent-line',
                                invalid ? 'border-rose-300 bg-rose-50/60 text-rose-700' : 'border-transparent',
                                value === null && 'italic text-muted-2',
                              )}
                            />
                          </td>
                        )
                      })}
                      <td className="px-1 py-0.5 align-middle">
                        <button
                          type="button"
                          onClick={() => deleteDraftRow(draftTable, rowIndex)}
                          className="rounded p-1 text-muted-2 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          title="Delete this row"
                        >
                          <Trash2 size={11} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {table.rows.length === 0 && (
                    <tr>
                      <td colSpan={schema.columns.length + 2} className="px-3 py-8 text-center text-[11px] text-muted-2">
                        No rows. Add one below.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => addDraftRow(draftTable)}>
                <Plus size={12} /> Add row
              </Button>
              <span className="text-[10px] text-muted-2">
                Empty nullable cells become NULL. Use the literal NULL for non-text columns.
              </span>
            </div>

            {currentIssues.length > 0 && (
              <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50/50 p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-rose-700">
                  <AlertTriangle size={10} /> Issues in {draftTable}
                </div>
                <ul className="mt-1 space-y-0.5">
                  {currentIssues.slice(0, 6).map((issue, index) => (
                    <li key={`${issue.rowIndex}-${issue.column}-${index}`} className="text-[10px] leading-4 text-rose-700/90">
                      Row {issue.rowIndex + 1}, {issue.column}: {issue.message}
                    </li>
                  ))}
                  {currentIssues.length > 6 && (
                    <li className="text-[10px] text-rose-500">+{currentIssues.length - 6} more issues</li>
                  )}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

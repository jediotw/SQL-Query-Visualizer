import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, GitBranch, KeyRound, Link2, Plus, Search, Table2 } from 'lucide-react'
import type { Dataset } from '../../types/schema'
import type { QuerySpec } from '../../types/query'
import type { FieldOption } from '../../lib/specs'
import { getRelationships, getTableSchema, primaryKeyOf } from '../../data/schema'
import { fieldOptions } from '../../lib/specs'
import { Badge, Button, Input, Tooltip, cn } from '../ui'
import { fieldKey, selectFieldGroups } from '../../lib/builder'

export function SchemaExplorer({
  dataset,
  spec,
  onStart,
  onJoin,
  onAddSelect,
  onAddGroup,
}: {
  dataset: Dataset
  spec: QuerySpec
  onStart: (table: string) => void
  onJoin: (table: string) => void
  onAddSelect: (field: FieldOption) => void
  onAddGroup: (field: FieldOption) => void
}) {
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(new Set(spec.from ? [spec.from.table] : ['authors']))
  const usedTables = new Set(spec.from ? [spec.from.table, ...spec.joins.map((join) => join.table)] : [])
  const fields = useMemo(() => fieldOptions(dataset, spec), [dataset, spec])
  const selectedColumnKeys = new Set(
    spec.select
      .filter((item) => item.expr.kind === 'column')
      .map((item) => (item.expr.kind === 'column' ? `${item.expr.table}.${item.expr.column}` : '')),
  )
  const groupedKeys = new Set(spec.groupBy.map((column) => `${column.table}.${column.column}`))
  const relationships = useMemo(() => getRelationships(dataset.tableOrder), [dataset.tableOrder])
  const query = search.trim().toLowerCase()

  useEffect(() => {
    if (spec.from) {
      setExpanded((current) => (current.has(spec.from!.table) ? current : new Set([...current, spec.from!.table])))
    }
  }, [spec.from])

  const groupedFields = selectFieldGroups(fields)

  return (
    <div className="space-y-2.5">
      <div className="relative">
        <Search size={12} className="pointer-events-none absolute left-2.5 top-2 text-muted-2" />
        <Input
          className="h-8 w-full pl-7"
          placeholder="Find a column…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {!spec.from && (
        <div className="rounded-lg border border-accent-line bg-accent-weak px-2.5 py-2 text-[10px] leading-4 text-accent">
          Pick a starting table below. RELATED tables become available as joins.
        </div>
      )}

      <div className="space-y-1.5">
        {dataset.tableOrder.map((tableName) => {
          const schema = getTableSchema(tableName)
          const data = dataset.tables[tableName]
          if (!schema || !data) return null
          const columns = query
            ? schema.columns.filter(
                (column) =>
                  column.name.includes(query) ||
                  tableName.includes(query) ||
                  column.type.toLowerCase().includes(query),
              )
            : schema.columns
          if (query && columns.length === 0 && !tableName.includes(query)) return null
          const isOpen = query.length > 0 || expanded.has(tableName)
          const isBase = spec.from?.table === tableName
          const isUsed = usedTables.has(tableName)
          const pk = primaryKeyOf(tableName)

          return (
            <div key={tableName} className="overflow-hidden rounded-lg border border-line bg-panel">
              <div className="flex items-center gap-1 bg-panel-2/60 px-2 py-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setExpanded((current) => {
                      const next = new Set(current)
                      if (next.has(tableName)) next.delete(tableName)
                      else next.add(tableName)
                      return next
                    })
                  }
                  className="focus-ring flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  <span className="text-muted-2">
                    {isOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                  </span>
                  <Table2 size={11} className={isBase ? 'text-pk' : 'text-muted-2'} />
                  <span className="font-mono text-[11px] font-semibold text-ink">{tableName}</span>
                  <span className="text-[9px] text-muted-2">{data.rows.length}</span>
                  {isBase && <Badge tone="blue" className="px-1 py-0 text-[9px]">FROM</Badge>}
                </button>
                {!isBase && (
                  <Tooltip label={spec.from ? `Join ${tableName}` : `Start from ${tableName}`}>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="h-5 w-5 text-muted-2 hover:bg-accent-weak hover:text-accent"
                      onClick={() => (spec.from ? onJoin(tableName) : onStart(tableName))}
                    >
                      <Plus size={11} />
                    </Button>
                  </Tooltip>
                )}
                {isBase && <span className="font-mono text-[9px] text-muted-2">{pk}</span>}
              </div>
              {isOpen && (
                <div className="divide-y divide-line py-0.5">
                  {columns.map((column) => {
                    const field = groupedFields
                      .find((group) => group.table === tableName)
                      ?.options.find((option) => option.column.name === column.name)
                    const key = field ? fieldKey(field) : ''
                    const selected = selectedColumnKeys.has(key)
                    const grouped = groupedKeys.has(key)
                    return (
                      <div key={column.name} className="group flex items-center gap-1 px-2 py-1 hover:bg-panel-2">
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <span className="w-3 shrink-0">
                            {column.primaryKey ? (
                              <KeyRound size={9} className="text-pk" />
                            ) : column.references ? (
                              <Link2 size={9} className="text-fk" />
                            ) : (
                              <span className="block h-1 w-1 rounded-full bg-line-strong" />
                            )}
                          </span>
                          <span className="truncate font-mono text-[10px] text-ink">{column.name}</span>
                          <span className="shrink-0 font-mono text-[9px] uppercase text-muted-2">{column.type}</span>
                          {column.references && (
                            <span className="hidden shrink-0 font-mono text-[9px] text-fk sm:inline">
                              →{column.references.table}
                            </span>
                          )}
                        </div>
                        {field && (
                          <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100">
                            <Tooltip label={selected ? 'Already selected' : 'Add to SELECT'}>
                              <button
                                type="button"
                                disabled={selected}
                                onClick={() => onAddSelect(field)}
                                className={cn(
                                  'rounded px-1 py-0.5 font-mono text-[9px] font-semibold',
                                  selected ? 'text-emerald-500' : 'text-muted-2 hover:bg-accent-weak hover:text-accent',
                                )}
                              >
                                {selected ? '✓' : '+sel'}
                              </button>
                            </Tooltip>
                            <Tooltip label={grouped ? 'Already grouped' : 'Group by this column'}>
                              <button
                                type="button"
                                disabled={grouped}
                                onClick={() => onAddGroup(field)}
                                className={cn(
                                  'rounded px-1 py-0.5 font-mono text-[9px] font-semibold',
                                  grouped ? 'text-emerald-500' : 'text-muted-2 hover:bg-violet-50 hover:text-violet-600',
                                )}
                              >
                                {grouped ? '✓' : '+grp'}
                              </button>
                            </Tooltip>
                          </div>
                        )}
                      </div>
                    )
                  })}
                  {columns.length === 0 && (
                    <div className="px-2 py-1.5 text-[10px] text-muted-2">No matching columns.</div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="rounded-lg border border-line bg-panel p-2">
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-2">
          <GitBranch size={11} /> Relationships
        </div>
        <div className="space-y-1">
          {relationships.length === 0 && (
            <div className="text-[10px] text-muted-2">No relationships in this dataset.</div>
          )}
          {relationships.map((relationship) => (
            <div
              key={`${relationship.fromTable}-${relationship.fromColumn}`}
              className="flex items-center gap-1 font-mono text-[9px] text-muted"
            >
              <span className="text-fk">{relationship.fromTable}.{relationship.fromColumn}</span>
              <span className="text-muted-2">→</span>
              <span className="text-pk">{relationship.toTable}.{relationship.toColumn}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="px-1 text-[9px] leading-4 text-muted-2">
        <span className="inline-flex items-center gap-1"><KeyRound size={8} className="text-pk" /> primary key</span>
        <span className="mx-1.5">·</span>
        <span className="inline-flex items-center gap-1"><Link2 size={8} className="text-fk" /> foreign key</span>
      </div>
    </div>
  )
}

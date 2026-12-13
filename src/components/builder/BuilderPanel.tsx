import { useMemo } from 'react'
import {
  ArrowRight,
  Columns3,
  Filter,
  GitMerge,
  Group,
  Hash,
  Layers,
  ListOrdered,
  RotateCcw,
  Search,
  Sparkles,
  Table2,
  ToggleLeft,
} from 'lucide-react'
import { useStudio } from '../../store/studio'
import {
  fieldOptions,
  joinSuggestions,
  makeJoin,
  stageForOp,
} from '../../lib/specs'
import { makeSelectFromColumn } from '../../lib/builder'
import { getTableSchema } from '../../data/schema'
import type { ColumnExpr, JoinType, OrderItem, SelectItem } from '../../types/query'
import { Badge, Button, EmptyState, Input, SegmentedControl, Select, Tooltip } from '../ui'
import { ClauseCard } from './ClauseCard'
import { PredicateGroupEditor, defaultFilterPredicate, defaultHavingPredicate, makeJoinPredicate } from './PredicateGroupEditor'
import { SelectEditor } from './SelectEditor'
import { SchemaExplorer } from './SchemaExplorer'
import {
  fieldKey,
  findFieldOption,
  removeAliasReferences,
  selectItemAlias,
} from '../../lib/builder'
import { plural } from '../../lib/display'

export function BuilderPanel() {
  const dataset = useStudio((s) => s.dataset)!
  const spec = useStudio((s) => s.spec)
  const trace = useStudio((s) => s.trace)
  const selectedOp = useStudio((s) => s.selectedOp)
  const builderTab = useStudio((s) => s.builderTab)
  const challengeId = useStudio((s) => s.challengeId)
  const updateSpec = useStudio((s) => s.updateSpec)
  const chooseStartTable = useStudio((s) => s.chooseStartTable)
  const setSelectedOp = useStudio((s) => s.setSelectedOp)
  const setBuilderTab = useStudio((s) => s.setBuilderTab)
  const resetQuery = useStudio((s) => s.resetQuery)
  const setInspectorTab = useStudio((s) => s.setInspectorTab)

  const fields = useMemo(() => fieldOptions(dataset, spec), [dataset, spec])
  const tableOrder = dataset.tableOrder
  const hasAggregate = spec.select.some((item) => item.expr.kind === 'aggregate')
  const selectAliases = spec.select.map((item) => selectItemAlias(item))

  const summaryFor = (op: string): string | undefined => {
    const stage = stageForOp(trace, op)
    if (!stage) return undefined
    return `${stage.summary.input} → ${stage.summary.output} · ${stage.summary.detail ?? stage.opLabel}`
  }

  const focus = (op: string) => setSelectedOp(op)

  const changeTable = (table: string) => {
    chooseStartTable(table)
  }

  const addJoin = (table: string) => {
    const next = makeJoin(dataset, spec, table)
    updateSpec((current) => ({ ...current, joins: [...current.joins, next] }), `join:${next.id}`)
  }

  const removeJoin = (joinId: string) => {
    const join = spec.joins.find((item) => item.id === joinId)
    if (!join) return
    updateSpec(
      (current) =>
        removeAliasReferences(
          { ...current, joins: current.joins.filter((item) => item.id !== joinId) },
          join.alias,
        ),
      'from',
    )
  }

  const changeJoinType = (joinId: string, type: JoinType) => {
    updateSpec((current) => {
      const join = current.joins.find((item) => item.id === joinId)
      if (!join) return current
      const nextFields = fieldOptions(dataset, current)
      const leftFields = nextFields.filter((field) => field.alias !== join.alias)
      const rightFields = nextFields.filter((field) => field.alias === join.alias)
      let on = join.on
      if (type === 'CROSS') on = null
      else if (!on) {
        const suggestion = joinSuggestions(dataset, current, join.table)[0]
        on = suggestion
          ? {
              id: `group-${join.id}`,
              combinator: 'AND',
              items: [
                {
                  id: `pred-${join.id}`,
                  left: suggestion.left,
                  op: '=',
                  right: suggestion.right,
                },
              ],
            }
          : {
              id: `group-${join.id}`,
              combinator: 'AND',
              items: [makeJoinPredicate(leftFields, rightFields)],
            }
      }
      return {
        ...current,
        joins: current.joins.map((item) => (item.id === joinId ? { ...item, type, on } : item)),
      }
    }, `join:${joinId}`)
  }

  const ensureSelectField = (current: typeof spec, field: (typeof fields)[number]) => {
    const key = fieldKey(field)
    const exists = current.select.some(
      (item) => item.expr.kind === 'column' && `${item.expr.table}.${item.expr.column}` === key,
    )
    return exists ? current.select : [...current.select, makeSelectFromColumn(field)]
  }

  const addSelectField = (field: (typeof fields)[number]) => {
    updateSpec((current) => ({ ...current, select: ensureSelectField(current, field) }), 'select')
  }

  const addGroupField = (field: (typeof fields)[number]) => {
    updateSpec((current) => {
      const key = fieldKey(field)
      const exists = current.groupBy.some((column) => `${column.table}.${column.column}` === key)
      const groupBy: ColumnExpr[] = exists
        ? current.groupBy
        : [...current.groupBy, { kind: 'column', table: field.alias, column: field.column.name }]
      const groupedKeys = new Set(groupBy.map((column) => `${column.table}.${column.column}`))
      // A grouped projection may only contain grouped columns and aggregates.
      // Drop the other selected columns instead of leaving an invalid query.
      let select = current.select.filter(
        (item) =>
          item.expr.kind === 'aggregate' ||
          (item.expr.kind === 'column' && groupedKeys.has(`${item.expr.table}.${item.expr.column}`)),
      )
      const options = fieldOptions(dataset, current)
      groupBy.forEach((column) => {
        const columnKey = `${column.table}.${column.column}`
        const present = select.some(
          (item) => item.expr.kind === 'column' && `${item.expr.table}.${item.expr.column}` === columnKey,
        )
        if (!present) {
          const option = findFieldOption(options, columnKey)
          if (option) select = [...select, makeSelectFromColumn(option)]
        }
      })
      return { ...current, groupBy, select }
    }, 'group')
  }

  const removeGroupField = (table: string, column: string) => {
    updateSpec(
      (current) => ({
        ...current,
        groupBy: current.groupBy.filter((item) => !(item.table === table && item.column === column)),
        select: current.select.filter(
          (item) =>
            !(item.expr.kind === 'column' && item.expr.table === table && item.expr.column === column),
        ),
      }),
      'group',
    )
  }

  const addOrderItem = () => {
    const first = selectAliases[0]
    if (!first) return
    updateSpec(
      (current) => ({
        ...current,
        orderBy: [
          ...current.orderBy,
          { id: `order-${Date.now()}`, expr: { kind: 'alias', name: first }, direction: 'ASC' } satisfies OrderItem,
        ],
      }),
      'order',
    )
  }

  const updateOrderItem = (id: string, patch: Partial<OrderItem>) => {
    updateSpec(
      (current) => ({
        ...current,
        orderBy: current.orderBy.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      }),
      'order',
    )
  }

  const setLimit = (raw: string) => {
    const value = raw.trim() === '' ? null : Math.max(0, Math.floor(Number(raw) || 0))
    updateSpec((current) => ({ ...current, limit: value }), 'limit')
  }
  const setOffset = (raw: string) => {
    const value = raw.trim() === '' ? null : Math.max(0, Math.floor(Number(raw) || 0))
    updateSpec((current) => ({ ...current, offset: value }), 'limit')
  }

  const stepNumbers: Record<string, number> = {}
  let step = 1
  stepNumbers.from = step++
  spec.joins.forEach((join) => {
    stepNumbers[`join:${join.id}`] = step++
  })
  stepNumbers.where = step++
  stepNumbers.group = step++
  stepNumbers.having = step++
  stepNumbers.select = step++
  stepNumbers.distinct = step++
  stepNumbers.order = step++
  stepNumbers.limit = step++

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 text-white">
            <Search size={12} />
          </div>
          <div>
            <div className="text-[12px] font-semibold tracking-tight text-slate-900">Query builder</div>
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate-400">Logical order</div>
          </div>
        </div>
        <Tooltip label="Reset the query">
          <Button variant="ghost" size="icon-sm" onClick={resetQuery}>
            <RotateCcw size={13} />
          </Button>
        </Tooltip>
      </div>

      <div className="border-b border-slate-100 px-3 py-2">
        <SegmentedControl
          full
          size="sm"
          value={builderTab}
          onChange={(tab) => setBuilderTab(tab)}
          options={[
            { value: 'build', label: <><Sparkles size={11} /> Build</> },
            { value: 'schema', label: <><Table2 size={11} /> Schema</> },
          ]}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
        {builderTab === 'schema' ? (
          <SchemaExplorer
            dataset={dataset}
            spec={spec}
            onStart={changeTable}
            onJoin={addJoin}
            onAddSelect={addSelectField}
            onAddGroup={addGroupField}
          />
        ) : (
          <div className="space-y-1.5">
            {challengeId && (
              <button
                type="button"
                onClick={() => setInspectorTab('practice')}
                className="mb-1 flex w-full items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-2 text-left text-[10px] font-medium text-emerald-700 hover:bg-emerald-50"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Challenge in progress
                <ArrowRight size={11} className="ml-auto" />
              </button>
            )}

            <ClauseCard
              step={stepNumbers.from}
              label="FROM"
              op="from"
              icon={<Layers size={12} />}
              tone="slate"
              active={selectedOp === 'from' || !spec.from}
              applied={Boolean(spec.from)}
              summary={
                spec.from
                  ? `${spec.from.table} · ${dataset.tables[spec.from.table]?.rows.length ?? 0} rows`
                  : 'Choose a source table'
              }
              onFocus={() => focus('from')}
            >
              {!spec.from ? (
                <div className="space-y-1.5">
                  <div className="px-0.5 text-[10px] leading-4 text-slate-500">
                    Every query starts with a relation. Choose the table whose rows should enter the pipeline.
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {tableOrder.map((tableName) => {
                      const schema = getTableSchema(tableName)
                      const rows = dataset.tables[tableName]?.rows.length ?? 0
                      if (!schema) return null
                      return (
                        <button
                          key={tableName}
                          type="button"
                          onClick={() => changeTable(tableName)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-left shadow-sm transition-all hover:-translate-y-px hover:border-blue-300 hover:shadow-card"
                        >
                          <div className="flex items-center gap-1.5">
                            <Table2 size={11} className="text-blue-500" />
                            <span className="font-mono text-[10px] font-semibold text-slate-700">{tableName}</span>
                          </div>
                          <div className="mt-0.5 text-[9px] text-slate-400">
                            {rows} rows · {schema.columns.length} cols
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5">
                    <Table2 size={12} className="text-blue-500" />
                    <span className="font-mono text-[11px] font-semibold text-slate-700">{spec.from.table}</span>
                    <span className="font-mono text-[9px] text-slate-400">AS {spec.from.alias}</span>
                    <Badge tone="blue" className="ml-auto">{dataset.tables[spec.from.table]?.rows.length ?? 0} rows</Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-[9px] text-slate-400">Change source:</span>
                    <Select
                      className="h-6 flex-1 text-[10px]"
                      value={spec.from.table}
                      onChange={(event) => changeTable(event.target.value)}
                    >
                      {tableOrder.map((tableName) => (
                        <option key={tableName} value={tableName}>
                          {tableName}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <p className="px-0.5 text-[9px] leading-4 text-slate-400">
                    Changing the source rebuilds the query from that table’s columns.
                  </p>
                </div>
              )}
            </ClauseCard>

            {spec.from && (
              <>
                {spec.joins.map((join, index) => {
                  const op = `join:${join.id}`
                  const rightFields = fields.filter((field) => field.alias === join.alias)
                  const leftFields = fields.filter((field) => field.alias !== join.alias)
                  return (
                    <ClauseCard
                      key={join.id}
                      step={stepNumbers[op]}
                      label={`${join.type} JOIN`}
                      op={op}
                      icon={<GitMerge size={12} />}
                      tone="blue"
                      active={selectedOp === op}
                      applied
                      summary={summaryFor(op)}
                      onFocus={() => focus(op)}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-1">
                          <Select
                            className="w-[5.3rem] text-[10px]"
                            value={join.type}
                            onChange={(event) => changeJoinType(join.id, event.target.value as JoinType)}
                          >
                            {(['INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS'] as JoinType[]).map((type) => (
                              <option key={type} value={type}>
                                {type}
                              </option>
                            ))}
                          </Select>
                          <div className="flex min-w-0 flex-1 items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-1">
                            <span className="font-mono text-[10px] font-semibold text-slate-700">{join.table}</span>
                            <span className="font-mono text-[9px] text-slate-400">AS {join.alias}</span>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-slate-300 hover:text-rose-500"
                            onClick={() => removeJoin(join.id)}
                            title="Remove join"
                          >
                            ×
                          </Button>
                        </div>
                        {join.type === 'CROSS' ? (
                          <div className="rounded-md border border-blue-100 bg-blue-50/60 px-2 py-1.5 text-[9px] leading-4 text-blue-700">
                            CROSS JOIN pairs every left row with every right row. No ON condition is used.
                          </div>
                        ) : (
                          <div>
                            <div className="mb-1 px-0.5 font-mono text-[9px] text-slate-400">ON</div>
                            <PredicateGroupEditor
                              group={join.on}
                              fields={fields}
                              variant="join"
                              compact
                              makeItem={() => makeJoinPredicate(leftFields, rightFields)}
                              onChange={(on) =>
                                updateSpec(
                                  (current) => ({
                                    ...current,
                                    joins: current.joins.map((item) => (item.id === join.id ? { ...item, on } : item)),
                                  }),
                                  op,
                                )
                              }
                            />
                          </div>
                        )}
                        {index > 0 && (
                          <div className="px-0.5 text-[9px] text-slate-400">
                            Joins are applied left to right; this one sees the result of the previous join.
                          </div>
                        )}
                      </div>
                    </ClauseCard>
                  )
                })}

                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/40 p-1.5">
                  <div className="mb-1 px-1 text-[9px] font-medium uppercase tracking-wide text-slate-400">
                    Add a related table
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {tableOrder
                      .filter((tableName) => tableName !== spec.from?.table)
                      .map((tableName) => (
                        <button
                          key={tableName}
                          type="button"
                          onClick={() => addJoin(tableName)}
                          className="rounded-md border border-slate-200 bg-white px-1.5 py-1 font-mono text-[9px] text-slate-500 shadow-sm transition-colors hover:border-blue-300 hover:text-blue-600"
                        >
                          + {tableName}
                        </button>
                      ))}
                  </div>
                </div>

                <ClauseCard
                  step={stepNumbers.where}
                  label="WHERE"
                  op="where"
                  icon={<Filter size={12} />}
                  tone="red"
                  active={selectedOp === 'where'}
                  applied={Boolean(spec.where)}
                  summary={spec.where ? summaryFor('where') : 'Filter individual rows'}
                  onFocus={() => focus('where')}
                >
                  <PredicateGroupEditor
                    group={spec.where}
                    fields={fields}
                    makeItem={() => defaultFilterPredicate(fields)}
                    onChange={(where) => updateSpec((current) => ({ ...current, where }), 'where')}
                  />
                </ClauseCard>

                <ClauseCard
                  step={stepNumbers.group}
                  label="GROUP BY"
                  op="group"
                  icon={<Group size={12} />}
                  tone="violet"
                  active={selectedOp === 'group'}
                  applied={spec.groupBy.length > 0}
                  summary={
                    spec.groupBy.length > 0
                      ? spec.groupBy.map((column) => column.column).join(', ')
                      : hasAggregate
                        ? 'Implicit group (aggregates present)'
                        : 'Partition rows into groups'
                  }
                  onFocus={() => focus('group')}
                >
                  <div className="space-y-1.5">
                    {spec.groupBy.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {spec.groupBy.map((column) => (
                          <span
                            key={`${column.table}.${column.column}`}
                            className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-1.5 py-0.5 font-mono text-[9px] text-violet-700"
                          >
                            {column.table}.{column.column}
                            <button
                              type="button"
                              onClick={() => removeGroupField(column.table, column.column)}
                              className="text-violet-400 hover:text-rose-500"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[9px] leading-4 text-slate-400">
                        {hasAggregate
                          ? 'No GROUP BY: all input rows form one implicit group.'
                          : 'No grouping yet. Add a column, or use an aggregate in SELECT.'}
                      </div>
                    )}
                    <Select
                      className="w-full text-[10px]"
                      value=""
                      onChange={(event) => {
                        const field = fields.find((option) => fieldKey(option) === event.target.value)
                        if (field) addGroupField(field)
                      }}
                    >
                      <option value="">Group by a column…</option>
                      {fields.map((field) => (
                        <option key={fieldKey(field)} value={fieldKey(field)}>
                          {fieldKey(field)}
                        </option>
                      ))}
                    </Select>
                    <p className="px-0.5 text-[9px] leading-4 text-slate-400">
                      Adding a grouping column also adds it to SELECT so the projection stays valid.
                    </p>
                  </div>
                </ClauseCard>

                <ClauseCard
                  step={stepNumbers.having}
                  label="HAVING"
                  op="having"
                  icon={<Filter size={12} />}
                  tone="amber"
                  active={selectedOp === 'having'}
                  applied={Boolean(spec.having)}
                  summary={spec.having ? summaryFor('having') : 'Filter completed groups'}
                  onFocus={() => focus('having')}
                >
                  {spec.groupBy.length === 0 && !hasAggregate ? (
                    <div className="rounded-md border border-amber-100 bg-amber-50/60 px-2 py-1.5 text-[9px] leading-4 text-amber-700">
                      HAVING filters groups. Add GROUP BY or an aggregate in SELECT first.
                    </div>
                  ) : (
                    <PredicateGroupEditor
                      group={spec.having}
                      fields={fields}
                      allowAggregates
                      makeItem={() => defaultHavingPredicate(fields)}
                      onChange={(having) => updateSpec((current) => ({ ...current, having }), 'having')}
                    />
                  )}
                </ClauseCard>

                <ClauseCard
                  step={stepNumbers.select}
                  label="SELECT"
                  op="select"
                  icon={<Columns3 size={12} />}
                  tone="green"
                  active={selectedOp === 'select'}
                  applied={spec.select.length > 0}
                  summary={
                    spec.select.length > 0
                      ? spec.select.map((item) => selectItemAlias(item)).join(', ')
                      : 'Choose output columns'
                  }
                  onFocus={() => focus('select')}
                >
                  <SelectEditor
                    items={spec.select}
                    fields={fields}
                    onChange={(select: SelectItem[]) => updateSpec((current) => ({ ...current, select }), 'select')}
                  />
                </ClauseCard>

                <ClauseCard
                  step={stepNumbers.distinct}
                  label="DISTINCT"
                  op="distinct"
                  icon={<ToggleLeft size={12} />}
                  tone="teal"
                  active={selectedOp === 'distinct'}
                  applied={spec.distinct}
                  summary={spec.distinct ? 'Remove duplicate output rows' : 'Duplicates are kept'}
                  onFocus={() => focus('distinct')}
                >
                  <label className="flex cursor-pointer items-start gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5">
                    <input
                      type="checkbox"
                      checked={spec.distinct}
                      onChange={(event) =>
                        updateSpec((current) => ({ ...current, distinct: event.target.checked }), 'distinct')
                      }
                      className="mt-0.5 h-3.5 w-3.5 accent-blue-600"
                    />
                    <span className="text-[10px] leading-4 text-slate-600">
                      Remove rows whose full projected values are identical.
                      <span className="block text-[9px] text-slate-400">
                        Applies to the whole SELECT list, after projection.
                      </span>
                    </span>
                  </label>
                </ClauseCard>

                <ClauseCard
                  step={stepNumbers.order}
                  label="ORDER BY"
                  op="order"
                  icon={<ListOrdered size={12} />}
                  tone="blue"
                  active={selectedOp === 'order'}
                  applied={spec.orderBy.length > 0}
                  summary={
                    spec.orderBy.length > 0
                      ? spec.orderBy
                          .map((item) =>
                            item.expr.kind === 'alias' ? `${item.expr.name} ${item.direction}` : `${item.direction}`,
                          )
                          .join(', ')
                      : 'Arrange the result'
                  }
                  onFocus={() => focus('order')}
                >
                  <div className="space-y-1.5">
                    {spec.orderBy.length === 0 && (
                      <div className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[9px] text-slate-400">
                        No explicit order. SQLite may return rows in any order.
                      </div>
                    )}
                    {spec.orderBy.map((item, index) => (
                      <div key={item.id} className="flex items-center gap-1">
                        <span className="w-3 text-center font-mono text-[9px] text-slate-300">{index + 1}</span>
                        <Select
                          className="flex-1 text-[10px]"
                          value={item.expr.kind === 'alias' ? item.expr.name : ''}
                          onChange={(event) =>
                            updateOrderItem(item.id, {
                              expr: { kind: 'alias', name: event.target.value },
                            })
                          }
                        >
                          {selectAliases.map((alias) => (
                            <option key={alias} value={alias}>
                              {alias}
                            </option>
                          ))}
                        </Select>
                        <Select
                          className="w-[3.9rem] text-[10px]"
                          value={item.direction}
                          onChange={(event) =>
                            updateOrderItem(item.id, { direction: event.target.value as 'ASC' | 'DESC' })
                          }
                        >
                          <option value="ASC">ASC</option>
                          <option value="DESC">DESC</option>
                        </Select>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="text-slate-300 hover:text-rose-500"
                          onClick={() =>
                            updateSpec(
                              (current) => ({
                                ...current,
                                orderBy: current.orderBy.filter((entry) => entry.id !== item.id),
                              }),
                              'order',
                            )
                          }
                        >
                          ×
                        </Button>
                      </div>
                    ))}
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="xs"
                        className="text-blue-600 hover:bg-blue-50"
                        disabled={selectAliases.length === 0}
                        onClick={addOrderItem}
                      >
                        + Sort key
                      </Button>
                      {spec.orderBy.length > 0 && (
                        <Button
                          variant="ghost"
                          size="xs"
                          className="text-slate-400 hover:text-rose-600"
                          onClick={() => updateSpec((current) => ({ ...current, orderBy: [] }), 'order')}
                        >
                          Clear
                        </Button>
                      )}
                    </div>
                    <p className="px-0.5 text-[9px] leading-4 text-slate-400">
                      Sort keys reference SELECT aliases, so the output stays unambiguous.
                    </p>
                  </div>
                </ClauseCard>

                <ClauseCard
                  step={stepNumbers.limit}
                  label="LIMIT / OFFSET"
                  op="limit"
                  icon={<Hash size={12} />}
                  tone="slate"
                  active={selectedOp === 'limit'}
                  applied={spec.limit !== null || spec.offset !== null}
                  summary={
                    spec.limit !== null || spec.offset !== null
                      ? `${spec.limit ?? 'all'} rows${spec.offset ? `, skip ${spec.offset}` : ''}`
                      : 'Return every row'
                  }
                  onFocus={() => focus('limit')}
                >
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="block">
                        <span className="mb-0.5 block text-[9px] font-medium text-slate-500">LIMIT</span>
                        <Input
                          className="w-full font-mono text-[10px]"
                          inputMode="numeric"
                          placeholder="all"
                          value={spec.limit ?? ''}
                          onChange={(event) => setLimit(event.target.value)}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-0.5 block text-[9px] font-medium text-slate-500">OFFSET</span>
                        <Input
                          className="w-full font-mono text-[10px]"
                          inputMode="numeric"
                          placeholder="0"
                          value={spec.offset ?? ''}
                          onChange={(event) => setOffset(event.target.value)}
                        />
                      </label>
                    </div>
                    {(spec.limit !== null || spec.offset !== null) && (
                      <Button
                        variant="ghost"
                        size="xs"
                        className="text-slate-400 hover:text-rose-600"
                        onClick={() =>
                          updateSpec((current) => ({ ...current, limit: null, offset: null }), 'limit')
                        }
                      >
                        Clear limit
                      </Button>
                    )}
                    {spec.orderBy.length === 0 && (spec.limit !== null || spec.offset !== null) && (
                      <div className="rounded-md border border-amber-100 bg-amber-50/70 px-2 py-1.5 text-[9px] leading-4 text-amber-700">
                        Without ORDER BY, LIMIT takes an arbitrary slice. Add a sort key for stable pagination.
                      </div>
                    )}
                  </div>
                </ClauseCard>

                <div className="flex items-center justify-between gap-2 px-1 pb-2 pt-1">
                  <span className="text-[9px] text-slate-400">
                    {plural(spec.select.length, 'output expression')} · {spec.joins.length} join
                    {spec.joins.length === 1 ? '' : 's'}
                  </span>
                  <Badge tone="slate">{plural(trace?.stages.length ?? 0, 'step')}</Badge>
                </div>
              </>
            )}

            {!spec.from && (
              <EmptyState
                compact
                icon={<Table2 size={18} />}
                title="No source table yet"
                body="Choose a table in FROM above. The rest of the pipeline will appear once rows exist."
              />
            )}
          </div>
        )}
      </div>
    </div>
  )
}

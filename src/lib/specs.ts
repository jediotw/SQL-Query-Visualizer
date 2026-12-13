import type { Dataset, ColumnDef, SqlValue } from '../types/schema'
import type {
  AggFn,
  ColumnExpr,
  JoinSpec,
  Predicate,
  PredicateGroup,
  QuerySpec,
  SelectItem,
  ValueExpr,
} from '../types/query'
import type { QueryTrace, TraceStage } from '../types/trace'
import { getRelationships, getTableSchema, primaryKeyOf } from '../data/schema'
import { parseUserValue } from '../engine/values'
import { selectItemLabel } from '../engine/sqlGenerator'

let counter = 0
export function uid(prefix: string): string {
  counter += 1
  return `${prefix}-${Date.now().toString(36)}-${counter}`
}

export interface FieldOption {
  key: string
  table: string
  alias: string
  column: ColumnDef
  label: string
  qualified: string
}

export function emptySpec(): QuerySpec {
  return {
    from: null,
    joins: [],
    where: null,
    groupBy: [],
    having: null,
    select: [],
    distinct: false,
    orderBy: [],
    limit: null,
    offset: null,
  }
}

export function specForTable(table: string): QuerySpec {
  const correlation = table
  const schema = getTableSchema(table)
  return {
    ...emptySpec(),
    from: { table, alias: table },
    select: (schema?.columns ?? []).map((column) => ({
      id: uid('sel'),
      expr: { kind: 'column', table: correlation, column: column.name },
      alias: column.name,
    })),
  }
}

export function specTables(spec: QuerySpec): Array<{ table: string; alias: string }> {
  if (!spec.from) return []
  return [spec.from, ...spec.joins.map((join) => ({ table: join.table, alias: join.alias }))]
}

export function fieldOptions(dataset: Dataset, spec: QuerySpec): FieldOption[] {
  const options: FieldOption[] = []
  for (const source of specTables(spec)) {
    const schema = getTableSchema(source.table)
    if (!schema) continue
    for (const column of schema.columns) {
      options.push({
        key: `${source.alias}.${column.name}`,
        table: source.table,
        alias: source.alias,
        column,
        label: column.name,
        qualified: `${source.alias}.${column.name}`,
      })
    }
  }
  return options
}

export function groupedFieldOptions(dataset: Dataset, spec: QuerySpec): Array<{ source: { table: string; alias: string }; options: FieldOption[] }> {
  const groups = new Map<string, { source: { table: string; alias: string }; options: FieldOption[] }>()
  for (const option of fieldOptions(dataset, spec)) {
    const source = { table: option.table, alias: option.alias }
    const key = `${option.table}:${option.alias}`
    if (!groups.has(key)) groups.set(key, { source, options: [] })
    groups.get(key)!.options.push(option)
  }
  return Array.from(groups.values())
}

export function findField(dataset: Dataset, spec: QuerySpec, key: string): FieldOption | undefined {
  return fieldOptions(dataset, spec).find((option) => option.key === key)
}

export function firstValueForColumn(dataset: Dataset, table: string, column: string): SqlValue {
  const rows = dataset.tables[table]?.rows ?? []
  for (const row of rows) {
    if (row[column] !== null && row[column] !== undefined) return row[column]
  }
  return null
}

export function makePredicate(dataset: Dataset, spec: QuerySpec): Predicate {
  const fields = fieldOptions(dataset, spec)
  const field = fields[0]
  if (!field) {
    return { id: uid('pred'), left: { kind: 'literal', value: 1 }, op: '=', right: { kind: 'literal', value: 1 } }
  }
  const sample = firstValueForColumn(dataset, field.table, field.column.name)
  const literalValue: SqlValue =
    field.column.type === 'TEXT'
      ? sample !== null
        ? sample
        : ''
      : sample !== null
        ? sample
        : 0
  return {
    id: uid('pred'),
    left: { kind: 'column', table: field.alias, column: field.column.name },
    op: field.column.type === 'TEXT' ? '=' : '>',
    right: { kind: 'literal', value: literalValue },
  }
}

export function defaultPredicateGroup(dataset: Dataset, spec: QuerySpec): PredicateGroup {
  return { id: uid('group'), combinator: 'AND', items: [makePredicate(dataset, spec)] }
}

export function makeHavingPredicate(): Predicate {
  return {
    id: uid('pred'),
    left: { kind: 'aggregate', fn: 'COUNT', column: '*' },
    op: '>',
    right: { kind: 'literal', value: 1 },
  }
}

export function defaultHavingGroup(): PredicateGroup {
  return { id: uid('group'), combinator: 'AND', items: [makeHavingPredicate()] }
}

export function joinSuggestions(dataset: Dataset, spec: QuerySpec, newTable: string) {
  const current = specTables(spec)
  const currentNames = new Set(current.map((t) => t.table))
  const currentAliases = new Map(current.map((t) => [t.table, t.alias]))
  const suggestions: Array<{
    left: ColumnExpr
    right: ColumnExpr
    label: string
    leftTable: string
    rightTable: string
  }> = []
  for (const relationship of getRelationships(dataset.tableOrder)) {
    if (relationship.fromTable === newTable && currentNames.has(relationship.toTable)) {
      suggestions.push({
        left: {
          kind: 'column',
          table: currentAliases.get(relationship.toTable) ?? relationship.toTable,
          column: relationship.toColumn,
        },
        right: { kind: 'column', table: newTable, column: relationship.fromColumn },
        label: `${relationship.toTable}.${relationship.toColumn} = ${relationship.fromTable}.${relationship.fromColumn}`,
        leftTable: relationship.toTable,
        rightTable: relationship.fromTable,
      })
    }
    if (relationship.toTable === newTable && currentNames.has(relationship.fromTable)) {
      suggestions.push({
        left: {
          kind: 'column',
          table: currentAliases.get(relationship.fromTable) ?? relationship.fromTable,
          column: relationship.fromColumn,
        },
        right: { kind: 'column', table: newTable, column: relationship.toColumn },
        label: `${relationship.fromTable}.${relationship.fromColumn} = ${relationship.toTable}.${relationship.toColumn}`,
        leftTable: relationship.fromTable,
        rightTable: relationship.toTable,
      })
    }
  }
  return suggestions
}

export function makeJoin(dataset: Dataset, spec: QuerySpec, table: string): JoinSpec {
  const usedAliases = new Set(specTables(spec).map((t) => t.alias))
  let alias = table
  let suffix = 2
  while (usedAliases.has(alias)) {
    alias = `${table}_${suffix}`
    suffix++
  }
  const suggestions = joinSuggestions(dataset, spec, table)
  const on =
    suggestions.length > 0
      ? {
          id: uid('group'),
          combinator: 'AND' as const,
          items: [
            {
              id: uid('pred'),
              left: suggestions[0].left,
              op: '=' as const,
              right: suggestions[0].right,
            },
          ],
        }
      : null
  return {
    id: uid('join'),
    table,
    alias,
    type: on ? 'INNER' : 'CROSS',
    on,
  }
}

export function makeColumnSelect(table: string, column: string, alias?: string): SelectItem {
  return {
    id: uid('sel'),
    expr: { kind: 'column', table, column },
    alias: alias ?? column,
  }
}

export function makeAggregateSelect(fn: AggFn, table: string | undefined, column: string, alias?: string): SelectItem {
  return {
    id: uid('sel'),
    expr: { kind: 'aggregate', fn, table, column },
    alias: alias ?? (column === '*' ? `${fn} of rows` : `${fn} of ${column}`),
  }
}

export function selectAllFromSpec(table: string, alias?: string): SelectItem[] {
  const schema = getTableSchema(table)
  if (!schema) return []
  return schema.columns.map((column) => makeColumnSelect(alias ?? table, column.name, column.name))
}

export function selectFromGroupColumns(groupBy: ColumnExpr[]): SelectItem[] {
  const items = groupBy.map((column) => makeColumnSelect(column.table, column.column, column.column))
  return [...items, makeAggregateSelect('COUNT', undefined, '*', 'row_count')]
}

export function stageForOp(trace: QueryTrace | null, op: string): TraceStage | undefined {
  if (!trace) return undefined
  if (op === 'from') return trace.stages.find((stage) => stage.kind === 'from')
  if (op.startsWith('join:')) {
    const joinId = op.slice('join:'.length)
    return trace.stages.find((stage) => stage.kind === 'join' && stage.id === `join-${joinId}`)
  }
  if (op === 'distinct') return trace.stages.find((stage) => stage.kind === 'distinct')
  if (op === 'order') return trace.stages.find((stage) => stage.kind === 'order')
  if (op === 'limit') return trace.stages.find((stage) => stage.kind === 'limit')
  return trace.stages.find((stage) => stage.kind === op)
}

export function stageIndexForOp(trace: QueryTrace | null, op: string): number {
  if (!trace) return 0
  if (op.startsWith('join:')) {
    const joinId = op.slice('join:'.length)
    const index = trace.stages.findIndex((stage) => stage.kind === 'join' && stage.id === `join-${joinId}`)
    return index >= 0 ? index : 0
  }
  const index = trace.stages.findIndex((stage) => stage.kind === op)
  return index >= 0 ? index : 0
}

export function opForStage(stage: TraceStage, spec: QuerySpec): string {
  if (stage.kind === 'join') {
    const join = spec.joins.find((item) => `join-${item.id}` === stage.id)
    return join ? `join:${join.id}` : 'from'
  }
  return stage.kind
}

export function cloneSpec(spec: QuerySpec): QuerySpec {
  return structuredClone(spec)
}

export function cloneDataset(dataset: Dataset): Dataset {
  return {
    ...dataset,
    tables: Object.fromEntries(
      Object.entries(dataset.tables).map(([name, table]) => [
        name,
        { name: table.name, rows: table.rows.map((row) => ({ ...row })) },
      ]),
    ),
  }
}

export function specWithoutOp(spec: QuerySpec, op: string): QuerySpec {
  const next = cloneSpec(spec)
  if (op === 'where') next.where = null
  else if (op === 'having') next.having = null
  else if (op === 'distinct') next.distinct = false
  else if (op === 'limit') {
    next.limit = null
    next.offset = null
  } else if (op === 'order') next.orderBy = []
  return next
}

export function calculateFieldSummary(dataset: Dataset, table: string): string {
  const rows = dataset.tables[table]?.rows.length ?? 0
  return `${rows} row${rows === 1 ? '' : 's'}`
}

export function safeParseCell(raw: string, type: ColumnDef['type'], nullable: boolean): SqlValue {
  return parseUserValue(raw, type, nullable)
}

export function diagnoseSpec(dataset: Dataset, spec: QuerySpec): string | null {
  if (!spec.from) return 'Choose a table in FROM to begin.'
  if (spec.select.length === 0) return 'Add at least one column or aggregate to SELECT.'
  const sources = specTables(spec)
  const schemas = new Map(sources.map((source) => [source.alias, getTableSchema(source.table)]))
  const collect = (expr: ValueExpr): string | null => {
    if (expr.kind === 'column') {
      // Imported SQL may reference a column without a table qualifier. That is
      // valid SQLite as long as exactly one source table owns the name.
      const owners = sources.filter((source) =>
        schemas.get(source.alias)?.columns.some((column) => column.name === expr.column),
      )
      if (expr.table) {
        const schema = schemas.get(expr.table)
        if (!schema) {
          return `Expression references table alias "${expr.table}", which is no longer part of the query.`
        }
        if (!schema.columns.some((column) => column.name === expr.column)) {
          return `Unknown column "${expr.column}".`
        }
      } else if (owners.length === 0) {
        return `Unknown column "${expr.column}".`
      } else if (owners.length > 1) {
        return `Column "${expr.column}" is ambiguous. Qualify it with a table, for example ${owners[0].alias}.${expr.column}.`
      }
    }
    return null
  }
  for (const item of spec.select) {
    const issue = collect(item.expr)
    if (issue) return issue
  }
  for (const group of [spec.where, spec.having]) {
    if (!group) continue
    for (const predicate of group.items) {
      for (const expr of [predicate.left, predicate.right, predicate.betweenHigh]) {
        if (!expr) continue
        const issue = collect(expr)
        if (issue) return issue
      }
    }
  }
  return null
}

export function makeSelectLabel(columnOrAggregate: ValueExpr): string {
  if (columnOrAggregate.kind === 'column') return columnOrAggregate.column
  if (columnOrAggregate.kind === 'aggregate') {
    return columnOrAggregate.column === '*'
      ? `${columnOrAggregate.fn} of rows`
      : `${columnOrAggregate.fn} of ${columnOrAggregate.column}`
  }
  return String(columnOrAggregate.value ?? 'value')
}

export function labelForSelectItem(item: SelectItem): string {
  return selectItemLabel(item)
}

export function pkOf(table: string): string {
  return primaryKeyOf(table)
}

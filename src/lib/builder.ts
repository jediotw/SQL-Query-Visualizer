import type { ColumnDef, SqlType, SqlValue } from '../types/schema'
import type {
  AggFn,
  ColumnExpr,
  Predicate,
  PredicateGroup,
  QuerySpec,
  SelectItem,
  ValueExpr,
} from '../types/query'
import type { FieldOption } from './specs'
import { fieldOptions } from './specs'
import { renderValueExpr, selectItemLabel } from '../engine/sqlGenerator'
import { cloneSpec, uid } from './specs'

export const AGGREGATES: AggFn[] = ['COUNT', 'SUM', 'AVG', 'MIN', 'MAX']
export const NUMERIC_AGGS: AggFn[] = ['SUM', 'AVG', 'MIN', 'MAX']

export function fieldKey(option: FieldOption): string {
  return `${option.alias}.${option.column.name}`
}

export function findFieldOption(fields: FieldOption[], key: string): FieldOption | undefined {
  return fields.find((field) => fieldKey(field) === key)
}

export function columnExprFor(option: FieldOption): ColumnExpr {
  return { kind: 'column', table: option.alias, column: option.column.name }
}

export function aggregateKey(expr: { fn: AggFn; table?: string; column: string }): string {
  return `agg:${expr.fn}:${expr.table ?? ''}.${expr.column}`
}

export function parseAggregateKey(key: string): { fn: AggFn; table?: string; column: string } | null {
  if (!key.startsWith('agg:')) return null
  const [, fn, rest] = key.split(':')
  if (!AGGREGATES.includes(fn as AggFn)) return null
  const dot = rest.indexOf('.')
  const table = dot >= 0 ? rest.slice(0, dot) : undefined
  const column = dot >= 0 ? rest.slice(dot + 1) : rest
  return { fn: fn as AggFn, table: table || undefined, column }
}

export function exprLabel(expr: ValueExpr): string {
  return renderValueExpr(expr)
}

export function autoAlias(expr: ValueExpr): string {
  if (expr.kind === 'aggregate') {
    return expr.column === '*' ? `${expr.fn} of rows` : `${expr.fn} of ${expr.column}`
  }
  if (expr.kind === 'column') return expr.column
  return expr.value === null ? 'value' : String(expr.value)
}

export function selectItemAlias(item: SelectItem): string {
  return selectItemLabel(item)
}

export function parseLiteralInput(raw: string, type: SqlType, nullable = true): SqlValue {
  const trimmed = raw.trim()
  if (trimmed === '' || trimmed.toUpperCase() === 'NULL') return nullable ? null : type === 'TEXT' ? '' : null
  if (type === 'INTEGER') {
    const numeric = Number(trimmed)
    return Number.isFinite(numeric) ? Math.trunc(numeric) : trimmed
  }
  if (type === 'REAL') {
    const numeric = Number(trimmed)
    return Number.isFinite(numeric) ? numeric : trimmed
  }
  return trimmed
}

export function literalToInput(value: SqlValue | undefined): string {
  if (value === undefined) return ''
  if (value === null) return ''
  return String(value)
}

export function predicateGroupWith(
  group: PredicateGroup | null,
  id: string,
  combinator: 'AND' | 'OR',
): PredicateGroup {
  return group ?? { id, combinator, items: [] }
}

export function updatePredicate(group: PredicateGroup, predicate: Predicate): PredicateGroup {
  return { ...group, items: group.items.map((item) => (item.id === predicate.id ? predicate : item)) }
}

export function selectFieldGroups(fields: FieldOption[]): Array<{ alias: string; table: string; options: FieldOption[] }> {
  const map = new Map<string, { alias: string; table: string; options: FieldOption[] }>()
  for (const field of fields) {
    const existing = map.get(field.alias)
    if (existing) existing.options.push(field)
    else map.set(field.alias, { alias: field.alias, table: field.table, options: [field] })
  }
  return [...map.values()]
}

export function allFields(spec: QuerySpec, dataset: Parameters<typeof fieldOptions>[0]): FieldOption[] {
  return fieldOptions(dataset, spec)
}

export function columnsByName(fields: FieldOption[]): Map<string, ColumnDef> {
  const map = new Map<string, ColumnDef>()
  for (const field of fields) map.set(field.column.name, field.column)
  return map
}

export function removeAliasReferences(spec: QuerySpec, alias: string): QuerySpec {
  const next = cloneSpec(spec)
  next.select = next.select.filter((item) => !(item.expr.kind === 'column' && item.expr.table === alias))
  next.orderBy = next.orderBy.filter(
    (item) => !(item.expr.kind === 'column' && item.expr.table === alias),
  )
  next.groupBy = next.groupBy.filter((column) => column.table !== alias)
  const filterGroup = (group: PredicateGroup | null): PredicateGroup | null => {
    if (!group) return null
    const items = group.items.filter((predicate) => {
      const refs = [predicate.left, predicate.right, predicate.betweenHigh]
      return !refs.some((expr) => expr?.kind === 'column' && expr.table === alias)
    })
    return items.length > 0 ? { ...group, items } : null
  }
  next.where = filterGroup(next.where)
  next.having = filterGroup(next.having)
  return next
}

export function makeSelectFromColumn(option: FieldOption): SelectItem {
  const expr = columnExprFor(option)
  return { id: uid('sel'), expr, alias: autoAlias(expr) }
}

export function makeSelectFromAggregate(fn: AggFn, column: string, table?: string): SelectItem {
  const expr: ValueExpr = { kind: 'aggregate', fn, table, column }
  return { id: uid('sel'), expr, alias: autoAlias(expr) }
}

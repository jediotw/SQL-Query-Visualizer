import type { AggFn, ColumnExpr, Predicate, PredicateGroup, QuerySpec, SelectItem, ValueExpr } from '../types/query'
import { toSqlLiteral } from './values'

export function renderColumnRef(column: ColumnExpr): string {
  return column.table ? `${column.table}.${column.column}` : column.column
}

export function renderAggregate(fn: AggFn, table: string | undefined, column: string): string {
  if (column === '*') return `${fn}(*)`
  return `${fn}(${table ? `${table}.` : ''}${column})`
}

export function renderValueExpr(expr: ValueExpr): string {
  if (expr.kind === 'literal') return toSqlLiteral(expr.value)
  if (expr.kind === 'column') return renderColumnRef(expr)
  return renderAggregate(expr.fn, expr.table, expr.column)
}

export function selectItemLabel(item: SelectItem): string {
  if (item.alias && item.alias.trim()) return item.alias.trim()
  if (item.expr.kind === 'column') return item.expr.column
  if (item.expr.kind === 'literal') return toSqlLiteral(item.expr.value)
  return renderAggregate(item.expr.fn, undefined, item.expr.column)
}

export function renderPredicate(pred: Predicate): string {
  const left = renderValueExpr(pred.left)
  if (pred.op === 'IS NULL' || pred.op === 'IS NOT NULL') {
    return `${left} ${pred.op}`
  }
  if (pred.op === 'IN' || pred.op === 'NOT IN') {
    const values = (pred.values ?? []).map(toSqlLiteral).join(', ')
    return `${left} ${pred.op} (${values})`
  }
  if (pred.op === 'BETWEEN' || pred.op === 'NOT BETWEEN') {
    return `${left} ${pred.op} ${pred.right ? renderValueExpr(pred.right) : 'NULL'} AND ${
      pred.betweenHigh ? renderValueExpr(pred.betweenHigh) : 'NULL'
    }`
  }
  return `${left} ${pred.op} ${pred.right ? renderValueExpr(pred.right) : 'NULL'}`
}

export function renderPredicateGroup(group: PredicateGroup | null): string {
  if (!group || group.items.length === 0) return ''
  return group.items.map(renderPredicate).join(` ${group.combinator} `)
}

export interface LineRange {
  start: number
  end: number
}

export interface GeneratedSql {
  sql: string
  lines: string[]
  ranges: {
    select?: LineRange
    distinct?: LineRange
    from?: LineRange
    joins: LineRange[]
    where?: LineRange
    group?: LineRange
    having?: LineRange
    order?: LineRange
    limit?: LineRange
  }
}

export function generateSql(spec: QuerySpec): GeneratedSql {
  const joins: LineRange[] = []
  const lines: string[] = []
  const ranges: GeneratedSql['ranges'] = { joins }

  if (!spec.from) {
    return {
      sql: '-- Choose a table to begin building your query.',
      lines: ['-- Choose a table to begin building your query.'],
      ranges,
    }
  }

  // SELECT ---------------------------------------------------------------
  const selectItems = spec.select.length > 0 ? spec.select : []
  const selectStart = lines.length + 1
  lines.push(spec.distinct ? 'SELECT DISTINCT' : 'SELECT')
  if (selectItems.length === 0) {
    lines.push('  *')
  } else {
    selectItems.forEach((item, index) => {
      const expr = renderValueExpr(item.expr)
      const label = selectItemLabel(item)
      const renderedLabel = /^[A-Za-z_][A-Za-z0-9_]*$/.test(label) ? label : `"${label.replace(/"/g, '""')}"`
      const comma = index === selectItems.length - 1 ? '' : ','
      lines.push(`  ${expr} AS ${renderedLabel}${comma}`)
    })
  }
  const selectEnd = lines.length
  ranges.select = { start: selectStart, end: selectEnd }
  if (spec.distinct) ranges.distinct = { start: selectStart, end: selectStart }

  // FROM ----------------------------------------------------------------
  const fromStart = lines.length + 1
  const fromAlias = spec.from.alias && spec.from.alias !== spec.from.table ? ` AS ${spec.from.alias}` : ''
  lines.push(`FROM ${spec.from.table}${fromAlias}`)
  ranges.from = { start: fromStart, end: fromStart }

  // JOINs ---------------------------------------------------------------
  for (const join of spec.joins) {
    const start = lines.length + 1
    const alias = join.alias && join.alias !== join.table ? ` AS ${join.alias}` : ''
    if (join.type === 'CROSS') {
      lines.push(`CROSS JOIN ${join.table}${alias}`)
    } else {
      const keyword =
        join.type === 'INNER'
          ? 'JOIN'
          : join.type === 'LEFT'
            ? 'LEFT JOIN'
            : join.type === 'RIGHT'
              ? 'RIGHT JOIN'
              : 'FULL OUTER JOIN'
      const condition = renderPredicateGroup(join.on) || '1 = 1'
      lines.push(`${keyword} ${join.table}${alias} ON ${condition}`)
    }
    joins.push({ start, end: start })
  }

  // WHERE ---------------------------------------------------------------
  if (spec.where && spec.where.items.length > 0) {
    const start = lines.length + 1
    lines.push(`WHERE ${renderPredicateGroup(spec.where)}`)
    ranges.where = { start, end: start }
  }

  // GROUP BY ------------------------------------------------------------
  if (spec.groupBy.length > 0) {
    const start = lines.length + 1
    lines.push(`GROUP BY ${spec.groupBy.map(renderColumnRef).join(', ')}`)
    ranges.group = { start, end: start }
  }

  // HAVING --------------------------------------------------------------
  if (spec.having && spec.having.items.length > 0) {
    const start = lines.length + 1
    lines.push(`HAVING ${renderPredicateGroup(spec.having)}`)
    ranges.having = { start, end: start }
  }

  // ORDER BY ------------------------------------------------------------
  if (spec.orderBy.length > 0) {
    const start = lines.length + 1
    const rendered = spec.orderBy.map((item) => {
      const expr = item.expr.kind === 'alias' ? item.expr.name : renderValueExpr(item.expr)
      return `${expr} ${item.direction}`
    })
    lines.push(`ORDER BY ${rendered.join(', ')}`)
    ranges.order = { start, end: start }
  }

  // LIMIT / OFFSET ------------------------------------------------------
  if (spec.limit !== null || spec.offset !== null) {
    const start = lines.length + 1
    const limitPart = spec.limit !== null ? `LIMIT ${spec.limit}` : 'LIMIT -1'
    const offsetPart = spec.offset !== null && spec.offset > 0 ? ` OFFSET ${spec.offset}` : spec.offset !== null ? ' OFFSET 0' : ''
    lines.push(`${limitPart}${offsetPart}`)
    ranges.limit = { start, end: start }
  }

  return { sql: lines.join('\n'), lines, ranges }
}

export function describePredicateGroup(group: PredicateGroup | null): string {
  const rendered = renderPredicateGroup(group)
  return rendered || 'no condition'
}

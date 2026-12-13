import { Parser } from 'node-sql-parser'
import type { Dataset, SqlType, SqlValue } from '../types/schema'
import type {
  AggFn,
  ColumnExpr,
  ComparisonOp,
  JoinSpec,
  JoinType,
  OrderItem,
  Predicate,
  PredicateGroup,
  QuerySpec,
  SelectItem,
  ValueExpr,
} from '../types/query'
import { getTableSchema } from '../data/schema'
import { selectItemLabel } from './sqlGenerator'

/* eslint-disable @typescript-eslint/no-explicit-any */

const parser = new Parser()

export class UnsupportedSqlError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnsupportedSqlError'
  }
}

export interface ImportSuccess {
  ok: true
  spec: QuerySpec
  sql: string
  lineRanges: {
    select?: { start: number; end: number }
    distinct?: { start: number; end: number }
    from?: { start: number; end: number }
    joins: Array<{ start: number; end: number }>
    where?: { start: number; end: number }
    group?: { start: number; end: number }
    having?: { start: number; end: number }
    order?: { start: number; end: number }
    limit?: { start: number; end: number }
  }
  notes: string[]
}

export interface ImportFailure {
  ok: false
  error: string
  unsupported: string[]
}

export type ImportResult = ImportSuccess | ImportFailure

let idCounter = 0
const nextId = (prefix: string) => `${prefix}-${++idCounter}`

function aliasName(value: any): string | undefined {
  if (!value) return undefined
  if (typeof value === 'string') return value
  if (typeof value.value === 'string') return value.value
  return undefined
}

function tableName(value: any): string | undefined {
  if (!value) return undefined
  if (typeof value === 'string') return value
  if (typeof value.table === 'string') return value.table
  return undefined
}

function normalizeJoinType(join: string | undefined): JoinType {
  if (!join) return 'CROSS'
  const normalized = join.toUpperCase()
  if (normalized.includes('FULL')) return 'FULL'
  if (normalized.includes('RIGHT')) return 'RIGHT'
  if (normalized.includes('LEFT')) return 'LEFT'
  if (normalized.includes('CROSS')) return 'CROSS'
  return 'INNER'
}

function normalizeComparator(operator: string): ComparisonOp | null {
  const op = operator.toUpperCase()
  const map: Record<string, ComparisonOp> = {
    '=': '=',
    '==': '=',
    '<>': '!=',
    '!=': '!=',
    '>': '>',
    '>=': '>=',
    '<': '<',
    '<=': '<=',
    LIKE: 'LIKE',
    'NOT LIKE': 'NOT LIKE',
    IN: 'IN',
    'NOT IN': 'NOT IN',
    BETWEEN: 'BETWEEN',
    'NOT BETWEEN': 'NOT BETWEEN',
  }
  return map[op] ?? null
}

function isColumnRef(node: any): boolean {
  return node?.type === 'column_ref'
}

function isAggregate(node: any): boolean {
  return node?.type === 'aggr_func'
}

function isLiteralNode(node: any): boolean {
  return ['number', 'single_quote_string', 'double_quote_string', 'null', 'bool'].includes(node?.type)
}

function toColumnExpr(node: any): ColumnExpr {
  if (!isColumnRef(node) || node.column === '*') {
    throw new UnsupportedSqlError('Only direct column references are supported in this visualizer.')
  }
  return {
    kind: 'column',
    table: node.table ?? '',
    column: node.column,
  }
}

function toLiteral(node: any): SqlValue {
  if (node.type === 'null') return null
  if (node.type === 'number') {
    const numeric = Number(node.value)
    if (!Number.isFinite(numeric)) throw new UnsupportedSqlError(`Unsupported number literal: ${node.value}`)
    return numeric
  }
  if (node.type === 'single_quote_string' || node.type === 'double_quote_string') {
    return String(node.value)
  }
  if (node.type === 'bool') return node.value ? 1 : 0
  throw new UnsupportedSqlError(`Unsupported literal type: ${node.type}`)
}

function toValueExpr(node: any): ValueExpr {
  if (!node) throw new UnsupportedSqlError('Missing expression.')
  if (node.type === 'column_ref') {
    if (node.column === '*') throw new UnsupportedSqlError('A bare * is only supported as COUNT(*).')
    return toColumnExpr(node)
  }
  if (isLiteralNode(node)) {
    return { kind: 'literal', value: toLiteral(node) }
  }
  if (node.type === 'unary_expr' && node.operator === '-' && node.expr?.type === 'number') {
    return { kind: 'literal', value: -Number(node.expr.value) }
  }
  if (isAggregate(node)) {
    if (node.over) {
      throw new UnsupportedSqlError('Window functions (OVER) are not visualized yet.')
    }
    const fn = String(node.name).toUpperCase() as AggFn
    if (!['COUNT', 'SUM', 'AVG', 'MIN', 'MAX'].includes(fn)) {
      throw new UnsupportedSqlError(`Aggregate ${fn} is not supported yet. Supported: COUNT, SUM, AVG, MIN, MAX.`)
    }
    if (node.args?.distinct) {
      throw new UnsupportedSqlError('DISTINCT inside aggregates (for example COUNT(DISTINCT x)) is not supported yet.')
    }
    const arg = node.args?.expr
    if (!arg) throw new UnsupportedSqlError(`Missing argument for ${fn}().`)
    if (arg.type === 'star' || (arg.type === 'column_ref' && arg.column === '*')) {
      if (fn !== 'COUNT') throw new UnsupportedSqlError(`${fn}(*) is not valid SQL. Only COUNT(*) is supported.`)
      return { kind: 'aggregate', fn, column: '*' }
    }
    if (arg.type === 'column_ref') {
      return { kind: 'aggregate', fn, table: arg.table ?? undefined, column: arg.column }
    }
    throw new UnsupportedSqlError(`Aggregate arguments other than a single column are not supported yet (${fn}).`)
  }
  if (node.type === 'paren' && node.expr) return toValueExpr(node.expr)
  if (node.type === 'expr' && node.ast) {
    throw new UnsupportedSqlError('Subqueries are not visualized yet.')
  }
  throw new UnsupportedSqlError(`Expression type "${node.type}" is not supported yet.`)
}

interface ConditionConversion {
  groups: Predicate[]
  combinator: 'AND' | 'OR'
}

function flattenCondition(node: any, target?: 'AND' | 'OR'): ConditionConversion {
  if (!node) throw new UnsupportedSqlError('Malformed condition.')
  if (node.type === 'unary_expr' && node.operator === 'NOT') {
    throw new UnsupportedSqlError('NOT conditions are not visualized yet. Invert the operator instead (for example, use <= instead of NOT >).')
  }
  if (node.type === 'binary_expr' && (node.operator === 'AND' || node.operator === 'OR')) {
    const combinator = node.operator as 'AND' | 'OR'
    if (target && target !== combinator) {
      throw new UnsupportedSqlError(
        'This visualizer currently supports conditions that use either AND or OR, not a mix with nested precedence. Split the query or use uniform conditions.',
      )
    }
    const left = flattenCondition(node.left, combinator)
    const right = flattenCondition(node.right, combinator)
    return { groups: [...left.groups, ...right.groups], combinator }
  }
  if (node.type !== 'binary_expr') {
    throw new UnsupportedSqlError(`Condition type "${node.type}" is not supported yet.`)
  }

  const operator = String(node.operator).toUpperCase()
  const left = toValueExpr(node.left)

  if (operator === 'IS' || operator === 'IS NOT') {
    if (node.right?.type !== 'null') {
      throw new UnsupportedSqlError('Only IS NULL and IS NOT NULL are supported for the IS operator.')
    }
    return {
      groups: [
        {
          id: nextId('pred'),
          left,
          op: operator === 'IS' ? 'IS NULL' : 'IS NOT NULL',
        },
      ],
      combinator: target ?? 'AND',
    }
  }

  const op = normalizeComparator(operator)
  if (!op) throw new UnsupportedSqlError(`Operator "${operator}" is not supported yet.`)

  if (op === 'IN' || op === 'NOT IN') {
    if (node.right?.type !== 'expr_list') {
      throw new UnsupportedSqlError('Only literal IN lists are supported. Subquery IN clauses are not visualized yet.')
    }
    const values = (node.right.value as any[]).map((valueNode) => {
      if (!isLiteralNode(valueNode)) {
        throw new UnsupportedSqlError('Only literal values are supported inside IN (...).')
      }
      return toLiteral(valueNode)
    })
    return {
      groups: [{ id: nextId('pred'), left, op, values }],
      combinator: target ?? 'AND',
    }
  }

  if (op === 'BETWEEN' || op === 'NOT BETWEEN') {
    if (node.right?.type !== 'expr_list' || (node.right.value as any[]).length !== 2) {
      throw new UnsupportedSqlError('BETWEEN requires exactly two literal bounds.')
    }
    const [low, high] = (node.right.value as any[]).map(toValueExpr)
    return {
      groups: [{ id: nextId('pred'), left, op, right: low, betweenHigh: high }],
      combinator: target ?? 'AND',
    }
  }

  const right = toValueExpr(node.right)
  return {
    groups: [{ id: nextId('pred'), left, op, right }],
    combinator: target ?? 'AND',
  }
}

function toPredicateGroup(node: any): PredicateGroup | null {
  if (!node) return null
  const flattened = flattenCondition(node)
  return {
    id: nextId('group'),
    combinator: flattened.combinator,
    items: flattened.groups,
  }
}

function ordinalToSelectItem(node: any, select: SelectItem[]): SelectItem {
  const ordinal = Number(node.value)
  if (!Number.isInteger(ordinal) || ordinal < 1 || ordinal > select.length) {
    throw new UnsupportedSqlError(`ORDER BY position ${node.value} does not match a SELECT column.`)
  }
  return select[ordinal - 1]
}

function collectOrderLabel(item: SelectItem, used: Set<string>): string {
  let label = selectItemLabel(item)
  if (!item.alias && used.has(label)) {
    let suffix = 2
    while (used.has(`${label}_${suffix}`)) suffix++
    label = `${label}_${suffix}`
  }
  used.add(label)
  return label
}

function scanLineRanges(sql: string, joinCount: number): ImportSuccess['lineRanges'] {
  const lines = sql.split('\n')
  const find = (regex: RegExp, fromIndex = 0): number => {
    for (let i = fromIndex; i < lines.length; i++) {
      if (regex.test(lines[i])) return i + 1
    }
    return 0
  }
  const fromLine = find(/^\s*from\b/i)
  const selectLine = find(/^\s*select\b/i)
  const joinLines: Array<{ start: number; end: number }> = []
  let cursor = fromLine
  for (let i = 0; i < joinCount; i++) {
    const joinLine = find(/\bjoin\b/i, cursor)
    if (!joinLine) break
    joinLines.push({ start: joinLine, end: joinLine })
    cursor = joinLine
  }
  const rangeFor = (regex: RegExp): { start: number; end: number } | undefined => {
    const line = find(regex)
    return line ? { start: line, end: line } : undefined
  }
  return {
    select: selectLine ? { start: selectLine, end: Math.max(selectLine, (fromLine || lines.length + 1) - 1) } : undefined,
    distinct: /select\s+distinct\b/i.test(sql) ? { start: selectLine, end: selectLine } : undefined,
    from: fromLine ? { start: fromLine, end: fromLine } : undefined,
    joins: joinLines,
    where: rangeFor(/^\s*where\b/i),
    group: rangeFor(/^\s*group\s+by\b/i),
    having: rangeFor(/^\s*having\b/i),
    order: rangeFor(/^\s*order\s+by\b/i),
    limit: rangeFor(/^\s*limit\b/i),
  }
}

function preflight(sql: string) {
  const unsupported: string[] = []
  if (/\bwith\b/i.test(sql)) unsupported.push('Common table expressions (WITH) are not visualized yet.')
  if (/\bunion\b/i.test(sql)) unsupported.push('Set operations (UNION / INTERSECT / EXCEPT) are not visualized yet.')
  if (/\bintersect\b/i.test(sql)) unsupported.push('Set operations (UNION / INTERSECT / EXCEPT) are not visualized yet.')
  if (/\bexcept\b/i.test(sql)) unsupported.push('Set operations (UNION / INTERSECT / EXCEPT) are not visualized yet.')
  if (/\bover\s*\(/i.test(sql)) unsupported.push('Window functions (OVER) are not visualized yet.')
  if (/\bcase\s+when\b/i.test(sql)) unsupported.push('CASE expressions are not visualized yet.')
  return Array.from(new Set(unsupported))
}

export function parseSqlToSpec(sql: string, dataset: Dataset): ImportResult {
  const unsupported = preflight(sql)
  if (unsupported.length > 0) {
    return {
      ok: false,
      error: 'This query uses features outside the visualized SQL subset.',
      unsupported,
    }
  }

  let ast: any
  try {
    ast = parser.astify(sql, { database: 'sqlite' })
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'The SQL parser could not understand this query.',
      unsupported: ['Syntax errors or syntax outside the SQLite subset supported by the parser.'],
    }
  }

  if (Array.isArray(ast)) {
    return { ok: false, error: 'Only one statement can be visualized at a time.', unsupported: ['Multiple statements'] }
  }

  try {
    if (!ast || ast.type !== 'select') {
      throw new UnsupportedSqlError('Only SELECT statements are visualized in this mode.')
    }
    if (ast.with) throw new UnsupportedSqlError('Common table expressions (WITH) are not visualized yet.')
    if (ast._next || ast.set_op) {
      throw new UnsupportedSqlError('Set operations (UNION / INTERSECT / EXCEPT) are not visualized yet.')
    }
    if (ast.into) throw new UnsupportedSqlError('SELECT ... INTO is not supported.')
    if (ast.for_update) throw new UnsupportedSqlError('FOR UPDATE is not supported.')
    if (!ast.from || ast.from.length === 0) {
      throw new UnsupportedSqlError('SELECT without FROM is not visualized yet. Start from a table.')
    }

    const notes: string[] = []

    // FROM + JOINs --------------------------------------------------------
    const fromNode = ast.from[0]
    const baseTable = tableName(fromNode)
    if (!baseTable) throw new UnsupportedSqlError('Subqueries in FROM are not visualized yet.')
    if (!dataset.tables[baseTable]) throw new UnsupportedSqlError(`Table "${baseTable}" is not loaded in this dataset.`)
    const baseAlias = aliasName(fromNode.as) ?? baseTable
    const from = { table: baseTable, alias: baseAlias }
    const joins: JoinSpec[] = []
    const aliases = new Set<string>([baseAlias])

    for (let index = 1; index < ast.from.length; index++) {
      const node = ast.from[index]
      const table = tableName(node)
      if (!table) throw new UnsupportedSqlError('Subqueries in FROM are not visualized yet.')
      if (!dataset.tables[table]) throw new UnsupportedSqlError(`Table "${table}" is not loaded in this dataset.`)
      if (node.using) throw new UnsupportedSqlError('JOIN ... USING is not supported yet. Use an explicit ON condition.')
      const alias = aliasName(node.as) ?? table
      if (aliases.has(alias)) {
        throw new UnsupportedSqlError(`The table/alias "${alias}" is used more than once. Use unique aliases for self-joins.`)
      }
      aliases.add(alias)
      const type = normalizeJoinType(node.join)
      if (type === 'CROSS' && node.on) {
        throw new UnsupportedSqlError('CROSS JOIN with ON is not supported.')
      }
      if (type !== 'CROSS' && !node.on) {
        throw new UnsupportedSqlError('This JOIN has no ON condition. Use CROSS JOIN if you truly want every pair.')
      }
      if (!node.join) {
        notes.push(`FROM ${table} without JOIN is treated as a CROSS JOIN, matching SQLite's comma-join semantics.`)
      }
      joins.push({
        id: nextId('join'),
        type,
        table,
        alias,
        on: node.on ? toPredicateGroup(node.on) : null,
      })
    }

    // Aliases available for unqualified-name resolution -------------------
    const aliasToTable = new Map<string, string>()
    aliasToTable.set(baseAlias, baseTable)
    for (const join of joins) aliasToTable.set(join.alias, join.table)

    const fieldsForAlias = (alias: string) => {
      const table = aliasToTable.get(alias)
      return table ? getTableSchema(table)?.columns ?? [] : []
    }

    // Resolve unqualified column names to the alias that owns them. SQLite does
    // this implicitly; doing it while importing keeps the rest of the visual
    // builder fully qualified. Ambiguous names are left alone so the engine can
    // report the same ambiguity SQLite would.
    const aliasForColumn = (column: string): string | undefined => {
      let match: string | undefined
      for (const [alias, table] of aliasToTable) {
        if (getTableSchema(table)?.columns.some((item) => item.name === column)) {
          if (match) return undefined
          match = alias
        }
      }
      return match
    }

    const qualifyColumn = (column: ColumnExpr): ColumnExpr => {
      if (!column.table) {
        const alias = aliasForColumn(column.column)
        if (alias) return { ...column, table: alias }
      }
      return column
    }

    const qualifyExpr = (expr: ValueExpr): ValueExpr => {
      if (expr.kind === 'column') return qualifyColumn(expr)
      if (expr.kind === 'aggregate' && !expr.table && expr.column !== '*') {
        const alias = aliasForColumn(expr.column)
        if (alias) return { ...expr, table: alias }
      }
      return expr
    }

    const qualifyGroup = (group: PredicateGroup | null): PredicateGroup | null => {
      if (!group) return null
      return {
        ...group,
        items: group.items.map((predicate) => ({
          ...predicate,
          left: qualifyExpr(predicate.left),
          right: predicate.right ? qualifyExpr(predicate.right) : undefined,
          betweenHigh: predicate.betweenHigh ? qualifyExpr(predicate.betweenHigh) : undefined,
        })),
      }
    }

    // SELECT --------------------------------------------------------------
    const select: SelectItem[] = []
    const usedLabels = new Set<string>()
    for (const columnNode of ast.columns as any[]) {
      const exprNode = columnNode.expr
      if (exprNode?.type === 'column_ref' && exprNode.column === '*') {
        if (ast.groupby || (ast.having && !ast.groupby)) {
          throw new UnsupportedSqlError('SELECT * cannot be combined with GROUP BY in the visualized subset.')
        }
        const targets = exprNode.table ? [exprNode.table] : Array.from(aliasToTable.keys())
        for (const alias of targets) {
          if (!aliasToTable.has(alias)) {
            throw new UnsupportedSqlError(`Unknown table alias "${alias}" in ${alias}.*`)
          }
          for (const column of fieldsForAlias(alias)) {
            select.push({
              id: nextId('sel'),
              expr: { kind: 'column', table: alias, column: column.name },
            })
          }
        }
        continue
      }
      const expr = toValueExpr(exprNode)
      const alias = aliasName(columnNode.as)
      const item: SelectItem = { id: nextId('sel'), expr, alias }
      collectOrderLabel(item, usedLabels)
      select.push(item)
    }
    if (select.length === 0) throw new UnsupportedSqlError('SELECT has no columns.')

    // WHERE ---------------------------------------------------------------
    const where = toPredicateGroup(ast.where)

    // GROUP BY ------------------------------------------------------------
    const groupBy: ColumnExpr[] = []
    if (ast.groupby?.columns) {
      for (const node of ast.groupby.columns as any[]) {
        if (node.type === 'number') {
          const item = ordinalToSelectItem(node, select)
          if (item.expr.kind !== 'column') {
            throw new UnsupportedSqlError('GROUP BY positions must refer to a plain column in SELECT.')
          }
          groupBy.push(item.expr)
        } else if (node.type === 'column_ref') {
          const unqualified = !node.table
          if (unqualified) {
            const aliasItem = select.find((item) => selectItemLabel(item) === node.column)
            if (aliasItem && aliasItem.expr.kind === 'column') {
              groupBy.push(aliasItem.expr)
              continue
            }
          }
          groupBy.push(toColumnExpr(node))
        } else {
          throw new UnsupportedSqlError(`GROUP BY expression "${node.type}" is not supported yet.`)
        }
      }
    }

    // HAVING --------------------------------------------------------------
    const having = toPredicateGroup(ast.having)
    if (having) {
      const groupKeys = new Set(groupBy.map((column) => `${column.table}.${column.column}`))
      const checkOperand = (expr: ValueExpr) => {
        if (expr.kind === 'column') {
          const key = `${expr.table}.${expr.column}`
          const matchesUnqualified = groupBy.some(
            (group) => group.column === expr.column && (!expr.table || !group.table || group.table === expr.table),
          )
          if (!matchesUnqualified && !groupKeys.has(key)) {
            throw new UnsupportedSqlError(
              'HAVING references a column that is neither grouped nor aggregated. This visualizer requires deterministic group values.',
            )
          }
        }
      }
      for (const predicate of having.items) {
        checkOperand(predicate.left)
        if (predicate.right) checkOperand(predicate.right)
        if (predicate.betweenHigh) checkOperand(predicate.betweenHigh)
      }
    }

    // Validate grouped projection semantics --------------------------------
    const hasAggregates = select.some((item) => item.expr.kind === 'aggregate') || Boolean(having)
    if (groupBy.length > 0 || hasAggregates) {
      const groupKeys = new Set(groupBy.map((column) => `${column.table}.${column.column}`))
      for (const item of select) {
        if (item.expr.kind === 'column') {
          const itemExpr = item.expr
          const matchesGroup = groupBy.some(
            (group) =>
              group.column === itemExpr.column &&
              (!itemExpr.table || !group.table || group.table === itemExpr.table),
          )
          if (!matchesGroup && !groupKeys.has(`${itemExpr.table}.${itemExpr.column}`)) {
            throw new UnsupportedSqlError(
              `Column "${itemExpr.column}" is selected without appearing in GROUP BY or an aggregate. SQLite permits this as a bare column, but its value is not deterministic, so this visualizer does not pretend to visualize it.`,
            )
          }
        }
      }
    }

    // ORDER BY ------------------------------------------------------------
    const orderBy: OrderItem[] = []
    const selectLabels = new Set(select.map((item) => selectItemLabel(item)))
    if (ast.orderby) {
      for (const node of ast.orderby as any[]) {
        const direction = String(node.type ?? 'ASC').toUpperCase() === 'DESC' ? 'DESC' : 'ASC'
        let expr: ValueExpr | { kind: 'alias'; name: string }
        if (node.expr?.type === 'number' && !node.expr.table) {
          const item = ordinalToSelectItem(node.expr, select)
          expr = { kind: 'alias', name: selectItemLabel(item) }
        } else if (node.expr?.type === 'column_ref') {
          const unqualified = !node.expr.table
          const label = node.expr.column
          if (unqualified && selectLabels.has(label)) {
            expr = { kind: 'alias', name: label }
          } else {
            expr = toColumnExpr(node.expr)
          }
        } else {
          expr = toValueExpr(node.expr)
        }
        if (ast.distinct) {
          const isOutput =
            expr.kind === 'alias' ||
            (expr.kind === 'column' &&
              select.some(
                (item) =>
                  item.expr.kind === 'column' &&
                  item.expr.column === expr.column &&
                  (!expr.table || !item.expr.table || item.expr.table === expr.table),
              )) ||
            (expr.kind === 'aggregate' &&
              select.some(
                (item) =>
                  item.expr.kind === 'aggregate' &&
                  item.expr.fn === expr.fn &&
                  item.expr.column === expr.column &&
                  item.expr.table === expr.table,
              ))
          if (!isOutput) {
            throw new UnsupportedSqlError(
              'With SELECT DISTINCT, every ORDER BY expression must also appear in the SELECT list. Add it to SELECT or remove DISTINCT.',
            )
          }
        }
        if (node.nulls) throw new UnsupportedSqlError('NULLS FIRST / NULLS LAST ordering is not supported yet.')
        orderBy.push({ id: nextId('order'), expr, direction })
      }
    }

    // LIMIT / OFFSET ------------------------------------------------------
    let limit: number | null = null
    let offset: number | null = null
    if (ast.limit) {
      const values: any[] = ast.limit.value ?? []
      const numeric = values.map((value) => Number(value.value))
      if (numeric.some((value) => !Number.isFinite(value))) {
        throw new UnsupportedSqlError('LIMIT/OFFSET must use numeric literals.')
      }
      if (ast.limit.seperator === ',') {
        offset = numeric[0] ?? null
        limit = numeric[1] ?? null
      } else if (ast.limit.seperator === 'offset') {
        limit = numeric[0] ?? null
        offset = numeric[1] ?? null
      } else {
        limit = numeric[0] ?? null
      }
      if (limit !== null && limit < 0) limit = null
      if (offset !== null && offset < 0) throw new UnsupportedSqlError('OFFSET cannot be negative.')
    }

    const spec: QuerySpec = {
      from,
      joins: joins.map((join) => ({ ...join, on: qualifyGroup(join.on) })),
      where: qualifyGroup(where),
      groupBy: groupBy.map(qualifyColumn),
      having: qualifyGroup(having),
      select: select.map((item) => ({ ...item, expr: qualifyExpr(item.expr) })),
      distinct: ast.distinct === 'DISTINCT',
      orderBy: orderBy.map((item) =>
        item.expr.kind === 'alias' ? item : { ...item, expr: qualifyExpr(item.expr) },
      ),
      limit,
      offset,
    }

    return {
      ok: true,
      spec,
      sql: sql.trim(),
      lineRanges: scanLineRanges(sql, joins.length),
      notes,
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'This query cannot be visualized.',
      unsupported:
        error instanceof UnsupportedSqlError
          ? [error.message]
          : ['The query parsed, but contains constructs outside the supported subset.'],
    }
  }
}

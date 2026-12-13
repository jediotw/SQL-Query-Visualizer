import type { SqlType, SqlValue } from '../types/schema'
import type { AggregateExpr, ColumnExpr, Predicate, PredicateGroup, ValueExpr } from '../types/query'
import { EngineError, type FieldMeta, type WorkingRow } from './model'
import { computeAggregate } from './aggregates'
import {
  coerceToType,
  formatCellValue,
  formatLiteral,
  likeMatch,
  not3,
  and3,
  or3,
  preparePair,
  compareSqlValues,
  truthLabel,
  type Truth,
} from './values'

export interface EvalEnv {
  fields: FieldMeta[]
  row: WorkingRow
  /** Output aliases from the SELECT projection, used by ORDER BY. */
  outputs?: Record<string, SqlValue>
  outputAliases?: Set<string>
}

export interface EvaluatedValue {
  value: SqlValue
  type?: SqlType
  symbolic: string
  actual: string
  isAggregate: boolean
  column?: ColumnExpr
  aggregate?: AggregateExpr
}

export interface PredicateResult {
  id: string
  op: string
  leftSymbolic: string
  leftActual: string
  rightSymbolic?: string
  rightActual?: string
  truth: Truth
  expression: string
  actualExpression: string
}

export interface PredicateGroupResult {
  truth: Truth
  expression: string
  actualExpression: string
  details: PredicateResult[]
  truthLabel: 'TRUE' | 'FALSE' | 'UNKNOWN'
}

export function resolveField(expr: ColumnExpr, fields: FieldMeta[]): FieldMeta {
  let candidates: FieldMeta[]
  if (expr.table) {
    candidates = fields.filter(
      (f) => (f.alias === expr.table || f.table === expr.table) && f.column.name === expr.column,
    )
  } else {
    candidates = fields.filter((f) => f.column.name === expr.column)
  }
  if (candidates.length === 0) {
    const known = fields.some((f) => f.column.name === expr.column)
    if (known && expr.table) {
      throw new EngineError(
        `Column ${expr.table}.${expr.column} is not available. ${expr.table} may not be a joined table or alias.`,
      )
    }
    throw new EngineError(`Unknown column "${expr.column}". Add the table that contains it before referencing it.`)
  }
  if (candidates.length > 1) {
    throw new EngineError(
      `Column "${expr.column}" is ambiguous. Qualify it with a table, for example ${candidates[0].alias}.${expr.column}.`,
    )
  }
  return candidates[0]
}

function groupMembers(env: EvalEnv): WorkingRow[] {
  return env.row.group?.members ?? [env.row]
}

export function evaluateValue(expr: ValueExpr, env: EvalEnv): EvaluatedValue {
  if (expr.kind === 'literal') {
    return {
      value: expr.value,
      symbolic: expr.value === null ? 'NULL' : formatLiteral(expr.value),
      actual: formatLiteral(expr.value),
      isAggregate: false,
    }
  }

  if (expr.kind === 'column') {
    const field = resolveField(expr, env.fields)
    const value = env.row.values[field.key] ?? null
    return {
      value,
      type: field.column.type,
      symbolic: `${field.alias}.${field.column.name}`,
      actual: formatLiteral(value),
      isAggregate: false,
      column: expr,
    }
  }

  const members = groupMembers(env)
  let values: SqlValue[]
  let symbolic: string
  if (expr.column === '*') {
    values = members.map(() => 1)
    symbolic = `${expr.fn}(*)`
  } else {
    const field = resolveField({ kind: 'column', table: expr.table ?? '', column: expr.column }, env.fields)
    values = members.map((m) => m.values[field.key] ?? null)
    symbolic = `${expr.fn}(${field.alias}.${field.column.name})`
  }
  const value = computeAggregate(expr.fn, values, expr.column === '*')
  return {
    value,
    symbolic,
    actual: formatLiteral(value),
    isAggregate: true,
    aggregate: expr,
  }
}

function columnAffinity(expr: ValueExpr, env: EvalEnv): SqlType | undefined {
  if (expr.kind !== 'column') return undefined
  try {
    return resolveField(expr, env.fields).column.type
  } catch {
    return undefined
  }
}

function actualComparable(
  left: EvaluatedValue,
  right: EvaluatedValue,
  leftExpr: ValueExpr,
  rightExpr: ValueExpr,
  env: EvalEnv,
): [SqlValue, SqlValue] {
  if (left.value === null || right.value === null) return [left.value, right.value]
  const leftType = columnAffinity(leftExpr, env)
  const rightType = columnAffinity(rightExpr, env)
  if (leftType) return preparePair(left.value, right.value, leftType)
  if (rightType) {
    const [a, b] = preparePair(right.value, left.value, rightType)
    return [b, a]
  }
  return preparePair(left.value, right.value)
}

function comparisonTruth(a: SqlValue, b: SqlValue): Truth {
  if (a === null || b === null) return null
  return compareSqlValues(a, b) === 0
}

function orderTruth(a: SqlValue, b: SqlValue, op: '>' | '>=' | '<' | '<='): Truth {
  if (a === null || b === null) return null
  const cmp = compareSqlValues(a, b)
  if (op === '>') return cmp > 0
  if (op === '>=') return cmp >= 0
  if (op === '<') return cmp < 0
  return cmp <= 0
}

export function evaluatePredicate(pred: Predicate, env: EvalEnv): PredicateResult {
  const left = evaluateValue(pred.left, env)
  const leftType = columnAffinity(pred.left, env)

  const base = {
    id: pred.id,
    op: pred.op,
    leftSymbolic: left.symbolic,
    leftActual: left.actual,
  }

  let truth: Truth = null
  let right: EvaluatedValue | undefined
  let expression = ''
  let actualExpression = ''

  if (pred.op === 'IS NULL' || pred.op === 'IS NOT NULL') {
    truth = pred.op === 'IS NULL' ? left.value === null : left.value !== null
    expression = `${left.symbolic} ${pred.op}`
    actualExpression = `${left.actual} ${pred.op}`
    return { ...base, truth, expression, actualExpression }
  }

  if (pred.op === 'IN' || pred.op === 'NOT IN') {
    const values = pred.values ?? []
    const prepared = values.map((v) => (leftType ? coerceToType(v, leftType) : v))
    const comparisons = prepared.map((v) => comparisonTruth(left.value, v))
    let inTruth: Truth
    if (left.value === null) inTruth = null
    else if (comparisons.some((c) => c === true)) inTruth = true
    else if (comparisons.some((c) => c === null)) inTruth = null
    else inTruth = false
    truth = pred.op === 'NOT IN' ? not3(inTruth) : inTruth
    expression = `${left.symbolic} ${pred.op} (${values.map(formatLiteral).join(', ')})`
    actualExpression = `${left.actual} ${pred.op} (${values.map(formatLiteral).join(', ')})`
    return { ...base, truth, expression, actualExpression }
  }

  if (pred.op === 'BETWEEN' || pred.op === 'NOT BETWEEN') {
    const low = pred.right ? evaluateValue(pred.right, env) : undefined
    const high = pred.betweenHigh ? evaluateValue(pred.betweenHigh, env) : undefined
    if (!low || !high) {
      throw new EngineError(`${pred.op} requires both a lower and upper bound.`)
    }
    const lowVal = leftType ? coerceToType(low.value, leftType) : low.value
    const highVal = leftType ? coerceToType(high.value, leftType) : high.value
    let between: Truth
    if (left.value === null || lowVal === null || highVal === null) between = null
    else between = compareSqlValues(left.value, lowVal) >= 0 && compareSqlValues(left.value, highVal) <= 0
    truth = pred.op === 'NOT BETWEEN' ? not3(between) : between
    expression = `${left.symbolic} ${pred.op} ${low.symbolic} AND ${high.symbolic}`
    actualExpression = `${left.actual} ${pred.op} ${low.actual} AND ${high.actual}`
    return { ...base, truth, expression, actualExpression }
  }

  if (!pred.right) {
    throw new EngineError(`The ${pred.op} operator needs a value on the right-hand side.`)
  }

  right = evaluateValue(pred.right, env)

  if (pred.op === 'LIKE' || pred.op === 'NOT LIKE') {
    const like = likeMatch(left.value, right.value)
    truth = pred.op === 'NOT LIKE' ? not3(like) : like
    expression = `${left.symbolic} ${pred.op} ${right.symbolic}`
    actualExpression = `${left.actual} ${pred.op} ${right.actual}`
    return { ...base, rightSymbolic: right.symbolic, rightActual: right.actual, truth, expression, actualExpression }
  }

  const [a, b] = actualComparable(left, right, pred.left, pred.right, env)
  switch (pred.op) {
    case '=':
      truth = comparisonTruth(a, b)
      break
    case '!=':
      truth = not3(comparisonTruth(a, b))
      break
    case '>':
    case '>=':
    case '<':
    case '<=':
      truth = orderTruth(a, b, pred.op)
      break
    default:
      throw new EngineError(`Unsupported comparison operator: ${pred.op}`)
  }

  expression = `${left.symbolic} ${pred.op} ${right.symbolic}`
  actualExpression = `${left.actual} ${pred.op} ${right.actual}`
  return {
    ...base,
    rightSymbolic: right.symbolic,
    rightActual: right.actual,
    truth,
    expression,
    actualExpression,
  }
}

export function evaluatePredicateGroup(group: PredicateGroup, env: EvalEnv): PredicateGroupResult {
  if (!group || group.items.length === 0) {
    return {
      truth: true,
      expression: '',
      actualExpression: '',
      details: [],
      truthLabel: 'TRUE',
    }
  }

  const results = group.items.map((item) => evaluatePredicate(item, env))
  let truth: Truth = group.combinator === 'AND' ? true : false
  for (const result of results) {
    truth = group.combinator === 'AND' ? and3(truth, result.truth) : or3(truth, result.truth)
  }

  return {
    truth,
    expression: results.map((r) => r.expression).join(` ${group.combinator} `),
    actualExpression: results.map((r) => r.actualExpression).join(` ${group.combinator} `),
    details: results,
    truthLabel: truthLabel(truth),
  }
}

export function predicateResultSummary(result: PredicateGroupResult): {
  expression: string
  actualExpression: string
  result: string
  truth: 'TRUE' | 'FALSE' | 'UNKNOWN'
  details: Array<{ expression: string; result: string }>
} {
  return {
    expression: result.expression || 'no condition',
    actualExpression: result.actualExpression || 'no condition',
    result: result.truthLabel,
    truth: result.truthLabel,
    details: result.details.map((d) => ({
      expression: `${d.actualExpression}`,
      result: truthLabel(d.truth),
    })),
  }
}

export function evaluateOrderAlias(alias: string, env: EvalEnv): SqlValue | undefined {
  if (!env.outputs) return undefined
  return env.outputs[alias]
}

export function sanitizeValueForDisplay(value: SqlValue): string {
  return formatCellValue(value)
}

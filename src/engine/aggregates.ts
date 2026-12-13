import type { SqlValue } from '../types/schema'
import type { AggFn } from '../types/query'
import { compareSqlValues, formatNumber } from './values'

function toNumeric(value: SqlValue): number {
  if (typeof value === 'number') return value
  if (value === null) return 0
  const n = Number(value.trim())
  return Number.isFinite(n) ? n : 0
}

/**
 * SQL aggregate semantics:
 *  - COUNT(*) counts rows; COUNT(column) ignores NULLs.
 *  - SUM/AVG ignore NULLs and return NULL for an empty input.
 *  - MIN/MAX ignore NULLs and respect SQLite type ordering.
 */
export function computeAggregate(fn: AggFn, values: SqlValue[], countStar = false): SqlValue {
  if (fn === 'COUNT') {
    if (countStar) return values.length
    return values.filter((v) => v !== null).length
  }

  const nonNull = values.filter((v) => v !== null)
  if (nonNull.length === 0) return null

  switch (fn) {
    case 'SUM': {
      const sum = nonNull.reduce<number>((acc, v) => acc + toNumeric(v), 0)
      return Math.round(sum * 1e9) / 1e9
    }
    case 'AVG': {
      const sum = nonNull.reduce<number>((acc, v) => acc + toNumeric(v), 0)
      return Math.round((sum / nonNull.length) * 1e9) / 1e9
    }
    case 'MIN':
      return nonNull.reduce((min, v) => (compareSqlValues(v, min) < 0 ? v : min))
    case 'MAX':
      return nonNull.reduce((max, v) => (compareSqlValues(v, max) > 0 ? v : max))
  }
}

export function describeAggregate(
  fn: AggFn,
  column: string,
  values: SqlValue[],
  countStar = false,
): string {
  const result = computeAggregate(fn, values, countStar)
  const nonNull = values.filter((v) => v !== null).length
  const nulls = values.length - nonNull
  const target = countStar ? 'all rows' : `${nonNull} non-NULL value${nonNull === 1 ? '' : 's'}`
  const nullNote = !countStar && nulls > 0 ? ` (${nulls} NULL${nulls === 1 ? '' : 's'} ignored)` : ''
  const display = result === null ? 'NULL' : typeof result === 'number' ? formatNumber(result) : `'${result}'`
  return `${fn}(${column}) over ${target}${nullNote} = ${display}`
}

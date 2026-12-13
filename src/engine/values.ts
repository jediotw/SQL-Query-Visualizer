import type { SqlType, SqlValue } from '../types/schema'

export type Truth = boolean | null

export function isNull(value: SqlValue): value is null {
  return value === null || value === undefined
}

export function typeRank(value: SqlValue): number {
  if (value === null) return 0
  if (typeof value === 'number') return 1
  return 2
}

export function formatNumber(value: number): string {
  if (Number.isInteger(value)) return String(value)
  return String(Math.round(value * 1e6) / 1e6)
}

/** Human-friendly cell display; NULL is explicit. */
export function formatCellValue(value: SqlValue): string {
  if (value === null) return 'NULL'
  if (typeof value === 'number') return formatNumber(value)
  return value
}

/** Literal display used inside evaluations, e.g. 'USA' vs 24. */
export function formatLiteral(value: SqlValue): string {
  if (value === null) return 'NULL'
  if (typeof value === 'number') return formatNumber(value)
  return `'${value.replace(/'/g, "''")}'`
}

/** SQL literal renderer. */
export function toSqlLiteral(value: SqlValue): string {
  if (value === null) return 'NULL'
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'NULL'
    return formatNumber(value)
  }
  return `'${value.replace(/'/g, "''")}'`
}

export function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`
}

export function valueKey(value: SqlValue): string {
  if (value === null) return 'null:'
  if (typeof value === 'number') return `num:${Object.is(value, -0) ? 0 : value}`
  return `txt:${value}`
}

export function rowValuesKey(values: SqlValue[]): string {
  return values.map(valueKey).join('|')
}

export function rowValuesKeyFromRecord(values: Record<string, SqlValue>): string {
  return Object.keys(values)
    .sort()
    .map((key) => `${key}=${valueKey(values[key])}`)
    .join('|')
}

export function truthFromValue(value: SqlValue): Truth {
  if (value === null) return null
  if (typeof value === 'number') return value !== 0
  const numeric = Number(value)
  if (trimmedNumeric(value)) return numeric !== 0
  return false
}

function trimmedNumeric(value: string): boolean {
  return /^\s*[+-]?(\d+(\.\d*)?|\.\d+)\s*$/.test(value)
}

export function and3(a: Truth, b: Truth): Truth {
  if (a === false || b === false) return false
  if (a === null || b === null) return null
  return true
}

export function or3(a: Truth, b: Truth): Truth {
  if (a === true || b === true) return true
  if (a === null || b === null) return null
  return false
}

export function not3(value: Truth): Truth {
  return value === null ? null : !value
}

export function truthLabel(value: Truth): 'TRUE' | 'FALSE' | 'UNKNOWN' {
  if (value === null) return 'UNKNOWN'
  return value ? 'TRUE' : 'FALSE'
}

export function coerceToType(value: SqlValue, type: SqlType): SqlValue {
  if (value === null) return null
  if (type === 'TEXT') return typeof value === 'number' ? formatNumber(value) : value
  const numeric =
    typeof value === 'number'
      ? value
      : trimmedNumeric(value)
        ? Number(value.trim())
        : Number.NaN
  if (Number.isNaN(numeric)) return value
  return numeric
}

export function coerceByAffinity(value: SqlValue, affinity: SqlType | undefined): SqlValue {
  if (!affinity || value === null) return value
  return coerceToType(value, affinity)
}

/** SQLite-style ordering: NULL < numbers < text. */
export function compareSqlValues(a: SqlValue, b: SqlValue): number {
  const ra = typeRank(a)
  const rb = typeRank(b)
  if (ra !== rb) return ra < rb ? -1 : 1
  if (a === null && b === null) return 0
  if (typeof a === 'number' && typeof b === 'number') return a === b ? 0 : a < b ? -1 : 1
  if (typeof a === 'string' && typeof b === 'string') return a === b ? 0 : a < b ? -1 : 1
  return 0
}

export function sqlEquals(a: SqlValue, b: SqlValue): boolean {
  if (a === null || b === null) return false
  if (typeof a !== typeof b) return false
  if (typeof a === 'number') return a === b
  return a === b
}

/**
 * Equality with a small amount of left-side affinity handling. Column affinity is
 * applied before this is called, so this only compares prepared values.
 */
export function sqlEqualityTruth(a: SqlValue, b: SqlValue): Truth {
  if (a === null || b === null) return null
  return compareSqlValues(a, b) === 0
}

export function likeMatch(value: SqlValue, pattern: SqlValue): Truth {
  if (value === null || pattern === null) return null
  const text = typeof value === 'number' ? formatNumber(value) : value
  const pat = typeof pattern === 'number' ? formatNumber(pattern) : pattern
  let regex = '^'
  for (const ch of pat) {
    if (ch === '%') regex += '[\\s\\S]*'
    else if (ch === '_') regex += '[\\s\\S]'
    else if ('\\^$.*+?()[]{}|'.includes(ch)) regex += `\\${ch}`
    else regex += ch
  }
  regex += '$'
  try {
    return new RegExp(regex, 'i').test(text)
  } catch {
    return false
  }
}

/** SQLite default ORDER BY: NULLs first ascending, last descending. */
export function compareForSort(a: SqlValue, b: SqlValue, direction: 'ASC' | 'DESC'): number {
  if (a === null && b === null) return 0
  if (a === null) return direction === 'ASC' ? -1 : 1
  if (b === null) return direction === 'ASC' ? 1 : -1
  const cmp = compareSqlValues(a, b)
  return direction === 'ASC' ? cmp : -cmp
}

/** Coerce the right side using the left side's declared affinity (SQLite-like). */
export function preparePair(
  left: SqlValue,
  right: SqlValue,
  leftAffinity?: SqlType,
): [SqlValue, SqlValue] {
  if (left === null || right === null) return [left, right]
  if (leftAffinity) {
    const coercedRight = coerceToType(right, leftAffinity)
    // If coercion failed (non-numeric text against a numeric column) SQLite
    // keeps the comparison numeric-vs-text; our rank comparison handles that.
    return [left, coercedRight]
  }
  if (typeof left === 'number' && typeof right === 'string' && trimmedNumeric(right)) {
    return [left, Number(right.trim())]
  }
  if (typeof left === 'string' && typeof right === 'number') {
    return [left, formatNumber(right)]
  }
  return [left, right]
}

export function truncate(text: string, max = 42): string {
  if (text.length <= max) return text
  return `${text.slice(0, max - 1)}…`
}

export function parseUserValue(raw: string, type: SqlType, nullable = false): SqlValue {
  const trimmed = raw.trim()
  if (trimmed === '' || trimmed.toUpperCase() === 'NULL') {
    return nullable ? null : type === 'TEXT' ? '' : null
  }
  if (type === 'INTEGER') {
    const n = Number(trimmed)
    return Number.isFinite(n) ? Math.trunc(n) : raw
  }
  if (type === 'REAL') {
    const n = Number(trimmed)
    return Number.isFinite(n) ? n : raw
  }
  return raw
}

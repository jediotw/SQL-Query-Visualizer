import type { RowStatus, StageRow } from '../types/trace'
import type { SqlValue } from '../types/schema'
import type { Tone } from '../components/ui'

export function formatValue(value: SqlValue, options: { long?: boolean } = {}): string {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'number') {
    if (Number.isInteger(value)) return value.toLocaleString('en-US')
    const rounded = Math.round(value * 1000) / 1000
    return rounded.toLocaleString('en-US', { maximumFractionDigits: options.long ? 4 : 2 })
  }
  return value
}

export function formatRaw(value: SqlValue): string {
  if (value === null || value === undefined) return ''
  return String(value)
}

export const STATUS_META: Record<
  RowStatus,
  { label: string; tone: Tone; dot: string; row: string; text: string }
> = {
  kept: {
    label: 'Kept',
    tone: 'green',
    dot: 'bg-emerald-500',
    row: 'bg-emerald-50/40 hover:bg-emerald-50',
    text: 'text-emerald-700',
  },
  rejected: {
    label: 'Removed',
    tone: 'red',
    dot: 'bg-rose-500',
    row: 'bg-rose-50/50 hover:bg-rose-50',
    text: 'text-rose-700',
  },
  duplicate: {
    label: 'Duplicate',
    tone: 'amber',
    dot: 'bg-amber-500',
    row: 'bg-amber-50/50 hover:bg-amber-50',
    text: 'text-amber-700',
  },
  matched: {
    label: 'Matched',
    tone: 'blue',
    dot: 'bg-blue-500',
    row: 'bg-blue-50/30 hover:bg-blue-50/60',
    text: 'text-blue-700',
  },
  'null-extended': {
    label: 'NULL extended',
    tone: 'violet',
    dot: 'bg-violet-500',
    row: 'bg-violet-50/50 hover:bg-violet-50',
    text: 'text-violet-700',
  },
}

export function rowStatusTone(row: StageRow): Tone {
  return STATUS_META[row.status]?.tone ?? 'slate'
}

export const STAGE_LABELS: Record<string, string> = {
  from: 'FROM',
  join: 'JOIN',
  where: 'WHERE',
  group: 'GROUP BY',
  having: 'HAVING',
  select: 'SELECT',
  distinct: 'DISTINCT',
  order: 'ORDER BY',
  limit: 'LIMIT',
}

export const STAGE_TONE: Record<string, Tone> = {
  from: 'slate',
  join: 'blue',
  where: 'red',
  group: 'violet',
  having: 'amber',
  select: 'green',
  distinct: 'teal',
  order: 'blue',
  limit: 'slate',
}

export function plural(n: number, singular: string, pluralWord?: string): string {
  return `${n} ${n === 1 ? singular : pluralWord ?? `${singular}s`}`
}

export function percent(part: number, total: number): string {
  if (total <= 0) return '0%'
  return `${Math.round((part / total) * 100)}%`
}

export function shortAlias(alias: string): string {
  if (alias.length <= 8) return alias
  return `${alias.slice(0, 6)}…`
}

export function describeRow(row: StageRow, max = 3): string {
  const meaningful = row.cells.filter((cell) => cell.value !== null).slice(0, max)
  return meaningful.map((cell) => `${cell.label} = ${formatValue(cell.value)}`).join(', ')
}

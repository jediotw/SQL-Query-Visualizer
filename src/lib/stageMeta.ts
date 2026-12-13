import {
  ArrowUpDown,
  Columns3,
  Copy,
  Filter,
  Folders,
  GitMerge,
  Scissors,
  ShieldCheck,
  Table2,
  type LucideIcon,
} from 'lucide-react'
import type { Tone } from '../components/ui'
import type { StageKind } from '../types/trace'

export interface StageInfo {
  icon: LucideIcon
  label: string
  headline: string
  description: string
  fundamental: string
  tone: Tone
  text: string
  soft: string
  border: string
  dot: string
}

/**
 * Single source of truth for how each logical SQL stage presents itself.
 * Keeping copy and colour here means the timeline, canvas header, and
 * reasoning inspector never drift apart.
 */
export const STAGE_META: Record<StageKind, StageInfo> = {
  from: {
    icon: Table2,
    label: 'FROM',
    headline: 'Load the source table',
    description: 'Every stored row becomes an input row.',
    fundamental: 'FROM decides which rows exist before any other clause runs.',
    tone: 'slate',
    text: 'text-slate-600',
    soft: 'bg-slate-100',
    border: 'border-slate-200',
    dot: 'bg-slate-400',
  },
  join: {
    icon: GitMerge,
    label: 'JOIN',
    headline: 'Combine related rows',
    description: 'Match rows from two tables on a shared key.',
    fundamental: 'A JOIN pairs rows whose keys satisfy the ON condition.',
    tone: 'blue',
    text: 'text-blue-600',
    soft: 'bg-blue-50',
    border: 'border-blue-200',
    dot: 'bg-blue-500',
  },
  where: {
    icon: Filter,
    label: 'WHERE',
    headline: 'Filter individual rows',
    description: 'Keep rows whose condition evaluates to TRUE.',
    fundamental: 'WHERE judges each row on its own; FALSE and NULL are removed.',
    tone: 'red',
    text: 'text-rose-600',
    soft: 'bg-rose-50',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
  },
  group: {
    icon: Folders,
    label: 'GROUP BY',
    headline: 'Collect rows into buckets',
    description: 'Rows sharing a key value form one group.',
    fundamental: 'GROUP BY collapses many rows into one row per distinct key.',
    tone: 'violet',
    text: 'text-violet-600',
    soft: 'bg-violet-50',
    border: 'border-violet-200',
    dot: 'bg-violet-500',
  },
  having: {
    icon: ShieldCheck,
    label: 'HAVING',
    headline: 'Filter whole groups',
    description: 'Keep groups whose aggregate condition is TRUE.',
    fundamental: 'HAVING runs after grouping, so it can test aggregates.',
    tone: 'amber',
    text: 'text-amber-600',
    soft: 'bg-amber-50',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
  },
  select: {
    icon: Columns3,
    label: 'SELECT',
    headline: 'Choose the output columns',
    description: 'Project expressions and compute aliases.',
    fundamental: 'SELECT decides which values survive into the result set.',
    tone: 'green',
    text: 'text-emerald-600',
    soft: 'bg-emerald-50',
    border: 'border-emerald-200',
    dot: 'bg-emerald-500',
  },
  distinct: {
    icon: Copy,
    label: 'DISTINCT',
    headline: 'Remove duplicate rows',
    description: 'Collapse rows whose projected values are identical.',
    fundamental: 'DISTINCT compares whole rows after projection, not before.',
    tone: 'teal',
    text: 'text-teal-600',
    soft: 'bg-teal-50',
    border: 'border-teal-200',
    dot: 'bg-teal-500',
  },
  order: {
    icon: ArrowUpDown,
    label: 'ORDER BY',
    headline: 'Sort the rows',
    description: 'Reorder rows by the chosen sort keys.',
    fundamental: 'ORDER BY changes position only; membership stays the same.',
    tone: 'blue',
    text: 'text-blue-600',
    soft: 'bg-blue-50',
    border: 'border-blue-200',
    dot: 'bg-blue-500',
  },
  limit: {
    icon: Scissors,
    label: 'LIMIT',
    headline: 'Slice the result',
    description: 'Keep only the requested rows from the sorted set.',
    fundamental: 'LIMIT runs last, so it slices whatever ORDER BY produced.',
    tone: 'slate',
    text: 'text-slate-600',
    soft: 'bg-slate-100',
    border: 'border-slate-200',
    dot: 'bg-slate-400',
  },
}

export const PIPELINE_ORDER: StageKind[] = [
  'from',
  'join',
  'where',
  'group',
  'having',
  'select',
  'distinct',
  'order',
  'limit',
]

export const STAGE_LABELS: Record<StageKind, string> = Object.fromEntries(
  Object.entries(STAGE_META).map(([kind, info]) => [kind, info.label]),
) as Record<StageKind, string>

export interface LearningStep {
  id: string
  label: string
  hint: string
  icon: LucideIcon
}

export const LEARNING_STEPS: LearningStep[] = [
  { id: 'understand', label: 'Understand', hint: 'Read the goal', icon: Folders },
  { id: 'choose', label: 'Choose', hint: 'Pick a table and clause', icon: Table2 },
  { id: 'predict', label: 'Predict', hint: 'Guess the row count', icon: Filter },
  { id: 'execute', label: 'Execute', hint: 'Run the query', icon: GitMerge },
  { id: 'observe', label: 'Observe', hint: 'Inspect each stage', icon: Columns3 },
  { id: 'explain', label: 'Explain', hint: 'Say what happened', icon: ShieldCheck },
]

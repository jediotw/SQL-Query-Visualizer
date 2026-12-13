import type { SqlType, SqlValue } from './schema'
import type { JoinType, QuerySpec } from './query'

export type StageKind =
  | 'from'
  | 'join'
  | 'where'
  | 'group'
  | 'having'
  | 'select'
  | 'distinct'
  | 'order'
  | 'limit'

export type RowStatus = 'kept' | 'rejected' | 'duplicate' | 'matched' | 'null-extended'

export interface LineageEntry {
  table: string
  alias: string
  primaryKey: SqlValue
  row: Record<string, SqlValue>
}

export interface RowEvent {
  stageId: string
  stageKind: StageKind
  title: string
  outcome: 'kept' | 'rejected' | 'grouped' | 'matched' | 'padded' | 'projected' | 'sorted'
  detail: string
}

export interface EvaluationDetail {
  expression: string
  result: string
}

export interface EvaluationSummary {
  expression: string
  actualExpression?: string
  result: string
  truth: 'TRUE' | 'FALSE' | 'UNKNOWN'
  details?: EvaluationDetail[]
}

export interface StageCell {
  key: string
  label: string
  value: SqlValue
  table?: string
  type?: SqlType
  primaryKey?: boolean
  foreignKey?: boolean
  expression?: string
}

export interface StageRow {
  id: string
  cells: StageCell[]
  status: RowStatus
  note?: string
  evaluation?: EvaluationSummary
  lineage: LineageEntry[]
  history: RowEvent[]
  groupId?: string
  sortRank?: number
  originalIndex?: number
}

export interface GroupTrace {
  id: string
  keyValues: SqlValue[]
  keyDisplay: string
  rows: StageRow[]
  count: number
  status: 'kept' | 'rejected'
  evaluation?: EvaluationSummary
  note?: string
}

export interface StageColumn {
  key: string
  label: string
  table?: string
  type?: SqlType
  primaryKey?: boolean
  foreignKey?: boolean
  expression?: string
}

export interface StageSummary {
  input: number
  output: number
  removed: number
  detail?: string
}

export interface StageExplanation {
  what: string
  why: string
  how: string
  happened: string
  without?: string
  caution?: string
}

export interface StageMeta {
  joinType?: JoinType
  joinTable?: string
  joinAlias?: string
  pairsTested?: number
  matchedPairs?: number
  nullExtended?: number
  implicitGroup?: boolean
  groupColumns?: string[]
  sortKeys?: Array<{ rowId: string; keys: SqlValue[] }>
  sortLabels?: string[]
  offset?: number | null
  limit?: number | null
  distinctRemoved?: number
  aggregateLabels?: string[]
  selectExpressions?: Array<{ label: string; expression: string; aggregate: boolean }>
}

export interface TraceStage {
  id: string
  kind: StageKind
  opLabel: string
  title: string
  question: string
  sqlFragment: string
  sqlLineStart: number
  sqlLineEnd: number
  columns: StageColumn[]
  rows: StageRow[]
  groups?: GroupTrace[]
  summary: StageSummary
  explanation: StageExplanation
  meta?: StageMeta
  warnings?: string[]
}

export interface FinalColumn {
  key: string
  label: string
  type?: SqlType
  expression?: string
}

export interface QueryTrace {
  spec: QuerySpec
  sql: string
  sqlLines: string[]
  stages: TraceStage[]
  finalColumns: FinalColumn[]
  finalRows: SqlValue[][]
  finalStageRows: StageRow[]
  warnings: string[]
  engineNotes: string[]
}

export interface RowJourney {
  row: StageRow
  stage: TraceStage
}

export interface EngineIssue {
  message: string
  severity: 'error' | 'warning'
}

import type { SqlValue } from './schema'

export type AggFn = 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX'

export type ComparisonOp =
  | '='
  | '!='
  | '>'
  | '>='
  | '<'
  | '<='
  | 'LIKE'
  | 'NOT LIKE'
  | 'IN'
  | 'NOT IN'
  | 'BETWEEN'
  | 'NOT BETWEEN'
  | 'IS NULL'
  | 'IS NOT NULL'

export type Combinator = 'AND' | 'OR'
export type JoinType = 'INNER' | 'LEFT' | 'RIGHT' | 'FULL' | 'CROSS'

export interface ColumnExpr {
  kind: 'column'
  table: string
  column: string
}

export interface LiteralExpr {
  kind: 'literal'
  value: SqlValue
}

export interface AggregateExpr {
  kind: 'aggregate'
  fn: AggFn
  table?: string
  column: string
}

export interface AliasExpr {
  kind: 'alias'
  name: string
}

export type ValueExpr = ColumnExpr | LiteralExpr | AggregateExpr

export interface Predicate {
  id: string
  left: ValueExpr
  op: ComparisonOp
  right?: ValueExpr
  values?: SqlValue[]
  betweenHigh?: ValueExpr
}

export interface PredicateGroup {
  id: string
  combinator: Combinator
  items: Predicate[]
}

export interface FromSpec {
  table: string
  alias: string
}

export interface JoinSpec {
  id: string
  type: JoinType
  table: string
  alias: string
  on: PredicateGroup | null
}

export interface SelectItem {
  id: string
  expr: ValueExpr
  alias?: string
}

export interface OrderItem {
  id: string
  expr: ValueExpr | AliasExpr
  direction: 'ASC' | 'DESC'
}

export interface QuerySpec {
  from: FromSpec | null
  joins: JoinSpec[]
  where: PredicateGroup | null
  groupBy: ColumnExpr[]
  having: PredicateGroup | null
  select: SelectItem[]
  distinct: boolean
  orderBy: OrderItem[]
  limit: number | null
  offset: number | null
}

export type QueryMode = 'builder' | 'editor'

export interface QueryValidation {
  status: 'pending' | 'ok' | 'mismatch' | 'error' | 'skipped'
  message: string
  sqliteRowCount?: number
  pipelineRowCount?: number
  sqliteColumns?: string[]
  sqliteRows?: SqlValue[][]
  details?: string[]
}

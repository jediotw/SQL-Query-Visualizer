import type { ColumnDef, SqlValue } from '../types/schema'
import type { LineageEntry, RowEvent } from '../types/trace'

export interface FieldMeta {
  key: string
  table: string
  alias: string
  column: ColumnDef
}

export interface GroupContext {
  keyValues: SqlValue[]
  members: WorkingRow[]
  id: string
}

export interface WorkingRow {
  id: string
  values: Record<string, SqlValue>
  lineage: LineageEntry[]
  history: RowEvent[]
  group?: GroupContext
}

export class EngineError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EngineError'
  }
}

export function fieldKey(alias: string, column: string): string {
  return `${alias}.${column}`
}

export type SqlValue = string | number | null
export type SqlType = 'INTEGER' | 'REAL' | 'TEXT'

export interface ForeignKeyRef {
  table: string
  column: string
}

export interface ColumnDef {
  name: string
  type: SqlType
  primaryKey?: boolean
  nullable?: boolean
  references?: ForeignKeyRef
  description?: string
  role?: 'key' | 'dimension' | 'measure' | 'time' | 'label'
}

export interface TableSchema {
  name: string
  label: string
  description: string
  columns: ColumnDef[]
  accent: string
  sampleQuestion?: string
}

export interface SchemaDefinition {
  name: string
  description: string
  tables: TableSchema[]
}

export type RowRecord = Record<string, SqlValue>

export interface TableData {
  name: string
  rows: RowRecord[]
}

export interface Dataset {
  id: string
  seed: number
  createdAt: number
  tableOrder: string[]
  tables: Record<string, TableData>
}

export interface Relationship {
  fromTable: string
  fromColumn: string
  toTable: string
  toColumn: string
  fromNullable: boolean
}

export interface ColumnRefPath {
  table: string
  column: string
  type: SqlType
}

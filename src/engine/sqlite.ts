import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'
import type { Dataset, SqlValue } from '../types/schema'
import type { QueryValidation } from '../types/query'
import type { QueryTrace } from '../types/trace'
import { getTableSchema } from '../data/schema'

export interface SqlResult {
  columns: string[]
  rows: SqlValue[][]
}

let sqlModule: SqlJsStatic | null = null
let sqlModulePromise: Promise<SqlJsStatic> | null = null

export async function getSqlJs(): Promise<SqlJsStatic> {
  if (sqlModule) return sqlModule
  if (!sqlModulePromise) {
    const locateFile = (file: string) => {
      // BASE_URL is './' in production builds, so this resolves correctly both
      // at a domain root and under a subpath such as GitHub Pages.
      if (typeof window !== 'undefined') return `${import.meta.env.BASE_URL}sql-wasm.wasm`
      if (typeof process !== 'undefined') return `${process.cwd()}/node_modules/sql.js/dist/${file}`
      return `/node_modules/sql.js/dist/${file}`
    }
    sqlModulePromise = initSqlJs({ locateFile }).then((module) => {
      sqlModule = module
      return module
    })
  }
  return sqlModulePromise
}

const databaseCache = new WeakMap<Dataset, Promise<Database>>()

function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`
}

function createTableSql(tableName: string): string {
  const schema = getTableSchema(tableName)
  if (!schema) throw new Error(`Unknown schema table: ${tableName}`)
  const definitions = schema.columns.map((column) => {
    let definition = `${quoteIdent(column.name)} ${column.type}`
    if (column.primaryKey) definition += ' PRIMARY KEY'
    if (!column.nullable || column.primaryKey) definition += ' NOT NULL'
    if (column.references) {
      definition += ` REFERENCES ${quoteIdent(column.references.table)}(${quoteIdent(column.references.column)})`
    }
    return definition
  })
  return `CREATE TABLE ${quoteIdent(tableName)} (${definitions.join(', ')})`
}

async function buildDatabase(dataset: Dataset): Promise<Database> {
  const SQL = await getSqlJs()
  const db = new SQL.Database()
  db.run('PRAGMA foreign_keys = ON;')

  for (const tableName of dataset.tableOrder) {
    const table = dataset.tables[tableName]
    const schema = getTableSchema(tableName)
    if (!table || !schema) continue
    db.run(createTableSql(tableName))
    const columnNames = schema.columns.map((column) => column.name)
    const placeholders = columnNames.map(() => '?').join(', ')
    const insert = db.prepare(
      `INSERT INTO ${quoteIdent(tableName)} (${columnNames.map(quoteIdent).join(', ')}) VALUES (${placeholders})`,
    )
    try {
      for (const row of table.rows) {
        insert.run(columnNames.map((name) => row[name] ?? null))
      }
    } finally {
      insert.free()
    }
  }

  return db
}

export function getDatabase(dataset: Dataset): Promise<Database> {
  let cached = databaseCache.get(dataset)
  if (!cached) {
    cached = buildDatabase(dataset)
    databaseCache.set(dataset, cached)
  }
  return cached
}

export function executeSql(db: Database, sql: string): SqlResult {
  const statement = db.prepare(sql)
  try {
    const columns = statement.getColumnNames()
    const rows: SqlValue[][] = []
    while (statement.step()) {
      rows.push(statement.get() as SqlValue[])
    }
    return { columns, rows }
  } finally {
    statement.free()
  }
}

export async function runSqlOnDataset(dataset: Dataset, sql: string): Promise<SqlResult> {
  const db = await getDatabase(dataset)
  return executeSql(db, sql)
}

function normalizeColumnName(name: string): string {
  return name.trim().replace(/^["'`[]|["'`\]]$/g, '').toLowerCase()
}

function numbersClose(a: number, b: number): boolean {
  if (a === b) return true
  const scale = Math.max(1, Math.abs(a), Math.abs(b))
  return Math.abs(a - b) <= 1e-8 * scale
}

function valuesEqual(a: SqlValue, b: SqlValue): boolean {
  if (a === null || b === null) return a === b
  if (typeof a === 'number' && typeof b === 'number') return numbersClose(a, b)
  if (typeof a === 'string' && typeof b === 'string') return a === b
  return false
}

function rowKey(row: SqlValue[]): string {
  return row
    .map((value) => {
      if (value === null) return 'null'
      if (typeof value === 'number') return `num:${Math.round(value * 1e8) / 1e8}`
      return `txt:${value}`
    })
    .join('\u0001')
}

export interface ResultComparison {
  equal: boolean
  reason?: string
}

export function compareResults(
  expected: SqlResult,
  actual: SqlResult,
  ordered: boolean,
): ResultComparison {
  if (expected.columns.length !== actual.columns.length) {
    return {
      equal: false,
      reason: `Column count differs: expected ${expected.columns.length}, got ${actual.columns.length}.`,
    }
  }
  if (expected.rows.length !== actual.rows.length) {
    return {
      equal: false,
      reason: `Row count differs: expected ${expected.rows.length}, got ${actual.rows.length}.`,
    }
  }

  if (ordered) {
    for (let r = 0; r < expected.rows.length; r++) {
      for (let c = 0; c < expected.columns.length; c++) {
        if (!valuesEqual(expected.rows[r][c] ?? null, actual.rows[r][c] ?? null)) {
          return {
            equal: false,
            reason: `First difference at row ${r + 1}, column ${c + 1} ("${expected.columns[c]}"): expected ${JSON.stringify(
              expected.rows[r][c],
            )}, got ${JSON.stringify(actual.rows[r][c])}.`,
          }
        }
      }
    }
    return { equal: true }
  }

  const remaining = new Map<string, number>()
  for (const row of expected.rows) {
    const key = rowKey(row)
    remaining.set(key, (remaining.get(key) ?? 0) + 1)
  }
  for (const row of actual.rows) {
    const key = rowKey(row)
    const count = remaining.get(key)
    if (!count) {
      return {
        equal: false,
        reason: `Unexpected row in generated result: ${JSON.stringify(row)}.`,
      }
    }
    remaining.set(key, count - 1)
  }
  const leftover = Array.from(remaining.entries()).find(([, count]) => count > 0)
  if (leftover) {
    return { equal: false, reason: `Missing expected row: ${leftover[0].replace(/\u0001/g, ', ')}.` }
  }
  return { equal: true }
}

export function resultsEqualValues(expected: SqlResult, actual: SqlResult, ordered: boolean): boolean {
  // Column labels may legitimately differ for challenge checks; compare positionally.
  if (expected.rows.length !== actual.rows.length) return false
  if ((expected.rows[0]?.length ?? 0) !== (actual.rows[0]?.length ?? 0)) return false
  return compareResults({ ...expected, columns: expected.columns.map((_, i) => `c${i}`) }, { ...actual, columns: actual.columns.map((_, i) => `c${i}`) }, ordered).equal
}

export async function validateQuery(
  dataset: Dataset,
  sql: string,
  trace: QueryTrace,
): Promise<QueryValidation> {
  if (!sql.trim() || sql.trim().startsWith('--')) {
    return { status: 'skipped', message: 'No executable SQL yet.' }
  }

  try {
    const result = await runSqlOnDataset(dataset, sql)
    const pipeline: SqlResult = {
      columns: trace.finalColumns.map((column) => column.label),
      rows: trace.finalRows,
    }
    const pipelineNames = pipeline.columns.map(normalizeColumnName)
    const sqliteNames = result.columns.map(normalizeColumnName)
    const namesMatch =
      pipelineNames.length === sqliteNames.length && pipelineNames.every((name, index) => name === sqliteNames[index])

    const ordered = trace.spec.orderBy.length > 0
    const comparisons = compareResults(pipeline, result, ordered)

    if (!comparisons.equal && ordered) {
      // SQL does not define an order among rows whose ORDER BY keys tie. If the
      // ordered comparison fails only because of a tie, the multisets still match.
      const unordered = compareResults(pipeline, result, false)
      if (unordered.equal) {
        return {
          status: 'ok',
          message: `Values verified against SQLite (${result.rows.length} row${
            result.rows.length === 1 ? '' : 's'
          }). Order among tied sort keys is implementation-dependent, so SQLite may place ties differently.`,
          sqliteRowCount: result.rows.length,
          pipelineRowCount: trace.finalRows.length,
          sqliteColumns: result.columns,
          sqliteRows: result.rows,
          details: ['Tie ordering is not part of SQL semantics unless a unique key is included in ORDER BY.'],
        }
      }
    }

    if (!comparisons.equal) {
      return {
        status: 'mismatch',
        message: comparisons.reason ?? 'The visualization and SQLite produced different results.',
        sqliteRowCount: result.rows.length,
        pipelineRowCount: trace.finalRows.length,
        sqliteColumns: result.columns,
        sqliteRows: result.rows,
        details: [
          'This is a real disagreement, not a rendering detail. Check expression evaluation, NULL handling, aliases, or ordering.',
        ],
      }
    }

    return {
      status: 'ok',
      message: namesMatch
        ? `Verified against SQLite: ${result.rows.length} row${result.rows.length === 1 ? '' : 's'}, ${
            result.columns.length
          } column${result.columns.length === 1 ? '' : 's'} match exactly.`
        : `Values verified against SQLite. Column labels differ (visualization: ${pipeline.columns.join(
            ', ',
          )}; SQLite: ${result.columns.join(', ')}).`,
      sqliteRowCount: result.rows.length,
      pipelineRowCount: trace.finalRows.length,
      sqliteColumns: result.columns,
      sqliteRows: result.rows,
      details: namesMatch ? undefined : ['Unlabeled expressions can receive different display names; cell values still match positionally.'],
    }
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'SQLite could not execute this query.',
      pipelineRowCount: trace.finalRows.length,
    }
  }
}

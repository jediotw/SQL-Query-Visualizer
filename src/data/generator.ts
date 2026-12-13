import type { Dataset, RowRecord, SqlValue, TableData, TableSchema } from '../types/schema'
import {
  bookstoreSchema,
  getTableSchema,
  primaryKeyOf,
  schemaTablesForCount,
} from './schema'

/* -------------------------------------------------------------------------- */
/* Seeded randomness                                                          */
/* -------------------------------------------------------------------------- */

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Rng = () => number
const int = (rng: Rng, min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min
const pick = <T>(rng: Rng, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]
const chance = (rng: Rng, p: number) => rng() < p
const round2 = (n: number) => Math.round(n * 100) / 100

function shuffle<T>(rng: Rng, arr: T[]): T[] {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/* -------------------------------------------------------------------------- */
/* Source material                                                            */
/* -------------------------------------------------------------------------- */

const AUTHOR_NAMES = [
  'Amara Okafor',
  'Lucas Meyer',
  'Priya Raman',
  'Sofia Alvarez',
  'Kenji Watanabe',
  'Nora Lindqvist',
  'Elias Haddad',
  'Mei Chen',
  'Tomás Ferreira',
  'Ingrid Solberg',
]

const COUNTRIES = ['Nigeria', 'Germany', 'India', 'Mexico', 'Japan', 'Sweden', 'Lebanon', 'China', 'Brazil', 'Norway']

const BOOK_CATALOG = [
  { title: 'The Silent Orchard', genre: 'Fiction' },
  { title: 'Glass Harbor', genre: 'Fiction' },
  { title: 'A Map of Small Things', genre: 'Fiction' },
  { title: 'The Last Theorem', genre: 'Mystery' },
  { title: 'Midnight at the Archive', genre: 'Mystery' },
  { title: 'The Cartographer’s Lie', genre: 'Mystery' },
  { title: 'Orbital Mechanics', genre: 'Science' },
  { title: 'The Living Cell', genre: 'Science' },
  { title: 'Signals in the Dark', genre: 'Science' },
  { title: 'The River That Remembers', genre: 'History' },
  { title: 'Cities Before Roads', genre: 'History' },
  { title: 'The Cartridge Years', genre: 'History' },
  { title: 'Crown of Ash', genre: 'Fantasy' },
  { title: 'The Ninth Gate', genre: 'Fantasy' },
  { title: 'Where the Sky Splits', genre: 'Fantasy' },
  { title: 'A Life in Nine Objects', genre: 'Biography' },
  { title: 'The Quiet Engineer', genre: 'Biography' },
  { title: 'Notes from the Field', genre: 'Biography' },
]

const CHANNELS = ['Online', 'In-store', 'Partner'] as const

const REVIEWER_NAMES = [
  'Ravi',
  'Hannah',
  'Diego',
  'Yuki',
  'Sam',
  'Lena',
  'Omar',
  'Grace',
  'Noah',
  'Ines',
  'Theo',
  'Maya',
]

const POSITIVE_COMMENTS = [
  'Could not put it down.',
  'Beautifully written and paced.',
  'A thoughtful, surprising read.',
  'The ending stayed with me.',
  'Worth every page.',
]

const MIXED_COMMENTS = [
  'Strong start, uneven finish.',
  'Interesting ideas, slow middle.',
  'Good, but not quite great.',
  'The characters carried it.',
]

const NEGATIVE_COMMENTS = [
  'Not for me, unfortunately.',
  'Promising premise, flat execution.',
  'I expected more from the ending.',
]

/* -------------------------------------------------------------------------- */
/* Generation                                                                 */
/* -------------------------------------------------------------------------- */

export interface GenerateOptions {
  tableCount: number
  seed?: number
}

export function generateDataset({ tableCount, seed }: GenerateOptions): Dataset {
  const resolvedSeed = seed ?? Math.floor(Math.random() * 1_000_000)
  const rng = mulberry32(resolvedSeed)
  const tables = schemaTablesForCount(tableCount)
  const allowed = new Set(tables.map((t) => t.name))
  const data: Record<string, TableData> = {}

  // --- authors -------------------------------------------------------------
  const authorCount = 6
  const authors: RowRecord[] = []
  for (let i = 0; i < authorCount; i++) {
    authors.push({
      author_id: i + 1,
      name: AUTHOR_NAMES[i],
      country: chance(rng, 0.16) ? null : COUNTRIES[i],
      born_year: chance(rng, 0.1) ? null : int(rng, 1948, 1989),
    })
  }
  if (allowed.has('authors')) data.authors = { name: 'authors', rows: authors }

  // --- books ---------------------------------------------------------------
  const bookCount = Math.min(12, BOOK_CATALOG.length)
  const catalog = shuffle(rng, [...BOOK_CATALOG]).slice(0, bookCount)
  const books: RowRecord[] = []
  for (let i = 0; i < bookCount; i++) {
    // Leave the final author without any books so outer joins have something to reveal.
    const authorIndex = i < bookCount ? int(rng, 0, authorCount - 2) : authorCount - 1
    const price = round2(8.99 + rng() * 21)
    books.push({
      book_id: 101 + i,
      author_id: authorIndex + 1,
      title: catalog[i].title,
      genre: catalog[i].genre,
      price,
      published_year: int(rng, 1985, 2025),
    })
  }
  if (allowed.has('books')) data.books = { name: 'books', rows: books }

  // --- sales ---------------------------------------------------------------
  if (allowed.has('sales')) {
    const saleCount = 20
    const sales: RowRecord[] = []
    // Keep two books unsold so LEFT JOIN + IS NULL lessons are always possible.
    const sellableBooks = books.slice(0, Math.max(1, books.length - 2))
    for (let i = 0; i < saleCount; i++) {
      const book = pick(rng, sellableBooks)
      const month = int(rng, 1, 12)
      const day = int(rng, 1, 27)
      sales.push({
        sale_id: 1001 + i,
        book_id: book.book_id,
        quantity: chance(rng, 0.72) ? 1 : int(rng, 2, 4),
        sold_on: `2025-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        channel: pick(rng, CHANNELS),
      })
    }
    data.sales = { name: 'sales', rows: sales }
  }

  // --- reviews -------------------------------------------------------------
  if (allowed.has('reviews')) {
    const reviewCount = 14
    const reviewedBooks = shuffle(rng, books).slice(0, Math.max(1, books.length - 2))
    const reviews: RowRecord[] = []
    for (let i = 0; i < reviewCount; i++) {
      const book = pick(rng, reviewedBooks)
      const rating = chance(rng, 0.58) ? int(rng, 4, 5) : chance(rng, 0.6) ? 3 : int(rng, 1, 2)
      let comment: string | null = null
      if (chance(rng, 0.7)) {
        comment = rating >= 4 ? pick(rng, POSITIVE_COMMENTS) : rating === 3 ? pick(rng, MIXED_COMMENTS) : pick(rng, NEGATIVE_COMMENTS)
      }
      reviews.push({
        review_id: 2001 + i,
        book_id: book.book_id,
        reviewer: REVIEWER_NAMES[i % REVIEWER_NAMES.length],
        rating,
        comment,
      })
    }
    data.reviews = { name: 'reviews', rows: reviews }
  }

  return {
    id: `bookstore-${resolvedSeed}`,
    seed: resolvedSeed,
    createdAt: Date.now(),
    tableOrder: tables.map((t) => t.name),
    tables: data,
  }
}

/* -------------------------------------------------------------------------- */
/* Validation & row helpers                                                   */
/* -------------------------------------------------------------------------- */

export interface DatasetIssue {
  table: string
  rowIndex: number
  column: string
  message: string
}

function isTypeValid(type: string, value: SqlValue): boolean {
  if (value === null) return true
  if (type === 'INTEGER') return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value)
  if (type === 'REAL') return typeof value === 'number' && Number.isFinite(value)
  return typeof value === 'string'
}

export function validateDataset(dataset: Dataset): DatasetIssue[] {
  const issues: DatasetIssue[] = []
  const tables = Object.keys(dataset.tables)

  for (const tableName of tables) {
    const schema = getTableSchema(tableName)
    const table = dataset.tables[tableName]
    if (!schema || !table) continue
    const seenPk = new Set<string>()
    for (let rowIndex = 0; rowIndex < table.rows.length; rowIndex++) {
      const row = table.rows[rowIndex]
      for (const column of schema.columns) {
        const value = row[column.name] ?? null
        if (!column.nullable && !column.primaryKey && value === null) {
          issues.push({ table: tableName, rowIndex, column: column.name, message: `${column.name} cannot be NULL` })
        }
        if (!isTypeValid(column.type, value)) {
          issues.push({ table: tableName, rowIndex, column: column.name, message: `${column.name} must be ${column.type}` })
        }
        if (column.primaryKey) {
          if (value === null) {
            issues.push({ table: tableName, rowIndex, column: column.name, message: `${column.name} is required` })
          } else {
            const key = String(value)
            if (seenPk.has(key)) {
              issues.push({ table: tableName, rowIndex, column: column.name, message: `${column.name} must be unique (duplicate ${value})` })
            }
            seenPk.add(key)
          }
        }
        if (column.references && value !== null) {
          const parent = dataset.tables[column.references.table]
          if (!parent) {
            issues.push({ table: tableName, rowIndex, column: column.name, message: `Referenced table ${column.references.table} is not loaded` })
          } else if (!parent.rows.some((r) => String(r[column.references!.column]) === String(value))) {
            issues.push({
              table: tableName,
              rowIndex,
              column: column.name,
              message: `${value} does not exist in ${column.references.table}.${column.references.column}`,
            })
          }
        }
      }
    }
  }
  return issues
}

export function makeBlankRow(dataset: Dataset, tableName: string): RowRecord {
  const schema = getTableSchema(tableName)!
  const rows = dataset.tables[tableName]?.rows ?? []
  const pk = primaryKeyOf(tableName)
  const maxPk = rows.reduce((max, row) => {
    const v = row[pk]
    return typeof v === 'number' ? Math.max(max, v) : max
  }, 0)
  const row: RowRecord = {}
  for (const column of schema.columns) {
    if (column.primaryKey) {
      row[column.name] = maxPk + 1
    } else if (column.references) {
      const parentRows = dataset.tables[column.references.table]?.rows ?? []
      const first = parentRows[0]?.[column.references.column]
      row[column.name] = first ?? null
    } else if (column.name === 'name' || column.name.endsWith('_name') || column.name === 'title') {
      row[column.name] = 'New entry'
    } else if (column.name === 'reviewer') {
      row[column.name] = 'New reader'
    } else if (column.name === 'comment') {
      row[column.name] = null
    } else if (column.name.endsWith('_on')) {
      row[column.name] = '2026-01-01'
    } else if (column.type === 'TEXT') {
      row[column.name] = 'new'
    } else if (column.type === 'INTEGER') {
      row[column.name] = 0
    } else {
      row[column.name] = 0
    }
  }
  // Give nullable dimension columns a useful starter value rather than NULL.
  if (tableName === 'authors' && row.country === null) row.country = 'Unknown'
  if (tableName === 'reviews' && row.rating === 0) row.rating = 3
  return row
}

export function defaultTableCountForSeed(seed: number): number {
  return (seed % 4) + 1
}

export const demoSchema = bookstoreSchema
export type { TableSchema, TableData }

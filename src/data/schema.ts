import type { Relationship, SchemaDefinition, TableSchema } from '../types/schema'

/**
 * A single, fixed teaching schema. Table exposure increases in dependency order:
 * authors -> books -> sales -> reviews. Every prefix is a valid relational schema.
 */
export const bookstoreSchema: SchemaDefinition = {
  name: 'Bookstore',
  description: 'A small independent bookstore: authors write books, books are sold, readers leave reviews.',
  tables: [
    {
      name: 'authors',
      label: 'Authors',
      description: 'People who write the books.',
      accent: 'indigo',
      sampleQuestion: 'Which country has the most authors?',
      columns: [
        { name: 'author_id', type: 'INTEGER', primaryKey: true, nullable: false, description: 'Unique author identifier', role: 'key' },
        { name: 'name', type: 'TEXT', nullable: false, description: 'Full name', role: 'label' },
        { name: 'country', type: 'TEXT', nullable: true, description: 'Country of origin (sometimes unknown)', role: 'dimension' },
        { name: 'born_year', type: 'INTEGER', nullable: true, description: 'Year of birth', role: 'measure' },
      ],
    },
    {
      name: 'books',
      label: 'Books',
      description: 'Titles published by authors.',
      accent: 'blue',
      sampleQuestion: 'What is the average price per genre?',
      columns: [
        { name: 'book_id', type: 'INTEGER', primaryKey: true, nullable: false, description: 'Unique book identifier', role: 'key' },
        { name: 'author_id', type: 'INTEGER', nullable: false, references: { table: 'authors', column: 'author_id' }, description: 'Author who wrote the book', role: 'key' },
        { name: 'title', type: 'TEXT', nullable: false, description: 'Book title', role: 'label' },
        { name: 'genre', type: 'TEXT', nullable: false, description: 'Literary genre', role: 'dimension' },
        { name: 'price', type: 'REAL', nullable: false, description: 'Retail price in dollars', role: 'measure' },
        { name: 'published_year', type: 'INTEGER', nullable: false, description: 'Year published', role: 'time' },
      ],
    },
    {
      name: 'sales',
      label: 'Sales',
      description: 'Individual sales transactions for books.',
      accent: 'teal',
      sampleQuestion: 'How many copies were sold through each channel?',
      columns: [
        { name: 'sale_id', type: 'INTEGER', primaryKey: true, nullable: false, description: 'Unique sale identifier', role: 'key' },
        { name: 'book_id', type: 'INTEGER', nullable: false, references: { table: 'books', column: 'book_id' }, description: 'Book that was sold', role: 'key' },
        { name: 'quantity', type: 'INTEGER', nullable: false, description: 'Number of copies in this sale', role: 'measure' },
        { name: 'sold_on', type: 'TEXT', nullable: false, description: 'Sale date (YYYY-MM-DD)', role: 'time' },
        { name: 'channel', type: 'TEXT', nullable: false, description: 'Online, In-store, or Partner', role: 'dimension' },
      ],
    },
    {
      name: 'reviews',
      label: 'Reviews',
      description: 'Reader reviews with ratings and optional comments.',
      accent: 'amber',
      sampleQuestion: 'Do reviews with comments tend to have higher ratings?',
      columns: [
        { name: 'review_id', type: 'INTEGER', primaryKey: true, nullable: false, description: 'Unique review identifier', role: 'key' },
        { name: 'book_id', type: 'INTEGER', nullable: false, references: { table: 'books', column: 'book_id' }, description: 'Book being reviewed', role: 'key' },
        { name: 'reviewer', type: 'TEXT', nullable: false, description: 'Name of the reviewer', role: 'label' },
        { name: 'rating', type: 'INTEGER', nullable: false, description: 'Rating from 1 to 5', role: 'measure' },
        { name: 'comment', type: 'TEXT', nullable: true, description: 'Optional written comment', role: 'dimension' },
      ],
    },
  ],
}

export const TABLES_IN_DEPENDENCY_ORDER = ['authors', 'books', 'sales', 'reviews']

export function schemaTablesForCount(count: number): TableSchema[] {
  const n = Math.max(1, Math.min(4, count))
  return TABLES_IN_DEPENDENCY_ORDER.slice(0, n).map(
    (name) => bookstoreSchema.tables.find((t) => t.name === name)!,
  )
}

export function getTableSchema(tableName: string): TableSchema | undefined {
  return bookstoreSchema.tables.find((t) => t.name === tableName)
}

export function getRelationships(tableNames?: string[]): Relationship[] {
  const allowed = tableNames ? new Set(tableNames) : null
  const rels: Relationship[] = []
  for (const table of bookstoreSchema.tables) {
    for (const column of table.columns) {
      if (!column.references) continue
      if (allowed && (!allowed.has(table.name) || !allowed.has(column.references.table))) continue
      rels.push({
        fromTable: table.name,
        fromColumn: column.name,
        toTable: column.references.table,
        toColumn: column.references.column,
        fromNullable: Boolean(column.nullable),
      })
    }
  }
  return rels
}

export function primaryKeyOf(tableName: string): string {
  const table = getTableSchema(tableName)
  return table?.columns.find((c) => c.primaryKey)?.name ?? 'id'
}

export function columnMeta(tableName: string, columnName: string) {
  return getTableSchema(tableName)?.columns.find((c) => c.name === columnName)
}

export function hasForeignKeys(tableName: string): boolean {
  return getTableSchema(tableName)?.columns.some((c) => c.references) ?? false
}

import { describe, expect, it } from 'vitest'
import { generateDataset, validateDataset } from '../../data/generator'
import type { Dataset } from '../../types/schema'
import type {
  AggFn,
  ColumnExpr,
  JoinSpec,
  Predicate,
  PredicateGroup,
  QuerySpec,
  SelectItem,
  ValueExpr,
} from '../../types/query'
import { runPipeline } from '../pipeline'
import { generateSql } from '../sqlGenerator'
import { validateQuery } from '../sqlite'
import { parseSqlToSpec } from '../sqlImport'
import { diagnoseSpec } from '../../lib/specs'
import { CHALLENGES } from '../../lib/challenges'

let seq = 0
const nid = (p: string) => `${p}-${++seq}`

const col = (table: string, column: string): ColumnExpr => ({ kind: 'column', table, column })
const lit = (value: string | number | null): ValueExpr => ({ kind: 'literal', value })
const colExpr = (table: string, column: string): ValueExpr => col(table, column)
const agg = (fn: AggFn, table: string | undefined, column: string): ValueExpr => ({
  kind: 'aggregate',
  fn,
  table,
  column,
})

const pred = (left: ValueExpr, op: Predicate['op'], right?: ValueExpr, extra?: Partial<Predicate>): Predicate => ({
  id: nid('p'),
  left,
  op,
  right,
  ...extra,
})
const where = (items: Predicate[], combinator: 'AND' | 'OR' = 'AND'): PredicateGroup => ({
  id: nid('g'),
  combinator,
  items,
})
const sel = (expr: ValueExpr, alias?: string): SelectItem => ({ id: nid('s'), expr, alias })
const join = (
  table: string,
  type: JoinSpec['type'],
  on: PredicateGroup | null,
  alias = table,
): JoinSpec => ({ id: nid('j'), table, type, alias, on })
const base = (partial: Partial<QuerySpec> & { from: QuerySpec['from'] }): QuerySpec => ({
  from: partial.from,
  joins: partial.joins ?? [],
  where: partial.where ?? null,
  groupBy: partial.groupBy ?? [],
  having: partial.having ?? null,
  select: partial.select ?? [],
  distinct: partial.distinct ?? false,
  orderBy: partial.orderBy ?? [],
  limit: partial.limit ?? null,
  offset: partial.offset ?? null,
})

const dataset: Dataset = generateDataset({ tableCount: 4, seed: 20260213 })

async function check(label: string, spec: QuerySpec, opts?: { sql?: string; lineRanges?: any }) {
  const trace = runPipeline(dataset, spec, opts ? { sqlOverride: opts.sql, ...(opts.lineRanges ? { lineRangesOverride: opts.lineRanges } : {}) } : {})
  const sql = opts?.sql ?? generateSql(spec).sql
  const validation = await validateQuery(dataset, sql, trace)
  if (validation.status !== 'ok') {
    console.error(`\n[${label}] ${validation.status}: ${validation.message}`)
    console.error('SQL:', sql)
    console.error('Pipeline rows:', trace.finalRows.slice(0, 5))
    console.error('SQLite rows:', validation.sqliteRows?.slice(0, 5))
  }
  expect(validation.status, `${label}: ${validation.message}`).toBe('ok')
  return trace
}

describe('dataset generator', () => {
  it('creates valid, related tables', () => {
    expect(validateDataset(dataset)).toEqual([])
    expect(Object.keys(dataset.tables)).toEqual(['authors', 'books', 'sales', 'reviews'])
    const pkSets = dataset.tables.authors.rows.map((r) => r.author_id)
    expect(new Set(pkSets).size).toBe(pkSets.length)
  })

  it('leaves unsold books and bookless authors for outer join lessons', () => {
    const soldBookIds = new Set(dataset.tables.sales.rows.map((r) => r.book_id))
    const unsold = dataset.tables.books.rows.filter((b) => !soldBookIds.has(b.book_id))
    expect(unsold.length).toBeGreaterThan(0)
    const authored = new Set(dataset.tables.books.rows.map((r) => r.author_id))
    const bookless = dataset.tables.authors.rows.filter((a) => !authored.has(a.author_id))
    expect(bookless.length).toBeGreaterThan(0)
  })
})

describe('pipeline matches SQLite', () => {
  it('scans, filters, and sorts with NULLs', async () => {
    await check(
      'where + order',
      base({
        from: { table: 'authors', alias: 'authors' },
        select: [sel(colExpr('authors', 'name')), sel(colExpr('authors', 'born_year')), sel(colExpr('authors', 'country'))],
        where: where([pred(colExpr('authors', 'born_year'), '>', lit(1970))]),
        orderBy: [{ id: nid('o'), expr: colExpr('authors', 'born_year'), direction: 'DESC' }],
      }),
    )

    await check(
      'null country order',
      base({
        from: { table: 'authors', alias: 'authors' },
        select: [sel(colExpr('authors', 'name')), sel(colExpr('authors', 'country'))],
        orderBy: [{ id: nid('o'), expr: { kind: 'alias', name: 'country' }, direction: 'ASC' }],
      }),
    )
  })

  it('handles LIKE, IN, BETWEEN, OR, and IS NULL', async () => {
    await check(
      'like',
      base({
        from: { table: 'books', alias: 'books' },
        select: [sel(colExpr('books', 'title')), sel(colExpr('books', 'price'))],
        where: where([pred(colExpr('books', 'title'), 'LIKE', lit('%the%'))]),
      }),
    )
    await check(
      'in + between or',
      base({
        from: { table: 'books', alias: 'books' },
        select: [sel(colExpr('books', 'title')), sel(colExpr('books', 'genre')), sel(colExpr('books', 'price'))],
        where: where(
          [
            pred(colExpr('books', 'genre'), 'IN', undefined, { values: ['Fantasy', 'Mystery'] }),
            pred(colExpr('books', 'price'), 'BETWEEN', lit(12), { betweenHigh: lit(20) }),
          ],
          'OR',
        ),
      }),
    )
    await check(
      'is null',
      base({
        from: { table: 'authors', alias: 'authors' },
        select: [sel(colExpr('authors', 'name')), sel(colExpr('authors', 'country'))],
        where: where([pred(colExpr('authors', 'country'), 'IS NULL')]),
      }),
    )
  })

  it('handles joins of every type', async () => {
    const on = where([
      pred(colExpr('authors', 'author_id'), '=', colExpr('books', 'author_id')),
    ])
    for (const type of ['INNER', 'LEFT', 'RIGHT', 'FULL'] as const) {
      await check(
        `${type} join`,
        base({
          from: { table: 'authors', alias: 'authors' },
          joins: [join('books', type, on)],
          select: [
            sel(colExpr('authors', 'name'), 'author'),
            sel(colExpr('books', 'title'), 'book'),
            sel(colExpr('authors', 'author_id'), 'author_id'),
            sel(colExpr('books', 'book_id'), 'book_id'),
          ],
          orderBy: [
            { id: nid('o'), expr: { kind: 'alias', name: 'author_id' }, direction: 'ASC' },
            { id: nid('o'), expr: { kind: 'alias', name: 'book_id' }, direction: 'ASC' },
          ],
        }),
      )
    }

    await check(
      'left join unsold',
      base({
        from: { table: 'books', alias: 'books' },
        joins: [join('sales', 'LEFT', where([pred(colExpr('books', 'book_id'), '=', colExpr('sales', 'book_id'))]))],
        select: [sel(colExpr('books', 'title')), sel(colExpr('sales', 'sale_id'))],
        where: where([pred(colExpr('sales', 'sale_id'), 'IS NULL')]),
        orderBy: [{ id: nid('o'), expr: { kind: 'alias', name: 'title' }, direction: 'ASC' }],
      }),
    )

    await check(
      'cross join',
      base({
        from: { table: 'authors', alias: 'authors' },
        joins: [join('books', 'CROSS', null)],
        select: [sel(colExpr('authors', 'name')), sel(colExpr('books', 'title'))],
        limit: 7,
      }),
    )
  })

  it('supports multi-table chains', async () => {
    await check(
      'three joins',
      base({
        from: { table: 'authors', alias: 'authors' },
        joins: [
          join('books', 'INNER', where([pred(colExpr('authors', 'author_id'), '=', colExpr('books', 'author_id'))])),
          join('sales', 'INNER', where([pred(colExpr('books', 'book_id'), '=', colExpr('sales', 'book_id'))])),
          join('reviews', 'LEFT', where([pred(colExpr('books', 'book_id'), '=', colExpr('reviews', 'book_id'))])),
        ],
        select: [
          sel(colExpr('authors', 'name'), 'author'),
          sel(colExpr('books', 'title'), 'book'),
          sel(colExpr('sales', 'sale_id'), 'sale'),
          sel(colExpr('reviews', 'review_id'), 'review'),
        ],
        orderBy: [
          { id: nid('o'), expr: { kind: 'alias', name: 'sale' }, direction: 'ASC' },
          { id: nid('o'), expr: { kind: 'alias', name: 'review' }, direction: 'ASC' },
        ],
        limit: 20,
      }),
    )
  })

  it('groups and aggregates with NULL semantics', async () => {
    await check(
      'group channel',
      base({
        from: { table: 'sales', alias: 'sales' },
        select: [
          sel(colExpr('sales', 'channel'), 'channel'),
          sel(agg('COUNT', undefined, '*'), 'sales_count'),
          sel(agg('SUM', 'sales', 'quantity'), 'copies'),
          sel(agg('AVG', 'sales', 'quantity'), 'avg_qty'),
          sel(agg('MIN', 'sales', 'quantity'), 'min_qty'),
          sel(agg('MAX', 'sales', 'quantity'), 'max_qty'),
        ],
        groupBy: [col('sales', 'channel')],
        orderBy: [{ id: nid('o'), expr: { kind: 'alias', name: 'channel' }, direction: 'ASC' }],
      }),
    )

    await check(
      'count vs count nulls',
      base({
        from: { table: 'authors', alias: 'authors' },
        select: [
          sel(agg('COUNT', undefined, '*'), 'all_authors'),
          sel(agg('COUNT', 'authors', 'country'), 'known_countries'),
        ],
      }),
    )

    await check(
      'having',
      base({
        from: { table: 'sales', alias: 'sales' },
        joins: [join('books', 'INNER', where([pred(colExpr('sales', 'book_id'), '=', colExpr('books', 'book_id'))]))],
        select: [
          sel(colExpr('books', 'genre'), 'genre'),
          sel(agg('SUM', 'sales', 'quantity'), 'copies'),
        ],
        groupBy: [col('books', 'genre')],
        having: where([pred(agg('SUM', 'sales', 'quantity'), '>=', lit(4))]),
        orderBy: [{ id: nid('o'), expr: { kind: 'alias', name: 'genre' }, direction: 'ASC' }],
      }),
    )

    await check(
      'multi-column group',
      base({
        from: { table: 'books', alias: 'books' },
        select: [
          sel(colExpr('books', 'genre'), 'genre'),
          sel(colExpr('books', 'published_year'), 'year'),
          sel(agg('COUNT', undefined, '*'), 'n'),
        ],
        groupBy: [col('books', 'genre'), col('books', 'published_year')],
        orderBy: [
          { id: nid('o'), expr: { kind: 'alias', name: 'genre' }, direction: 'ASC' },
          { id: nid('o'), expr: { kind: 'alias', name: 'year' }, direction: 'ASC' },
        ],
      }),
    )
  })

  it('handles distinct, limit, offset and implicit groups', async () => {
    await check(
      'distinct countries',
      base({
        from: { table: 'authors', alias: 'authors' },
        select: [sel(colExpr('authors', 'country'), 'country')],
        distinct: true,
        orderBy: [{ id: nid('o'), expr: { kind: 'alias', name: 'country' }, direction: 'ASC' }],
      }),
    )

    await check(
      'global aggregate',
      base({
        from: { table: 'books', alias: 'books' },
        select: [
          sel(agg('COUNT', undefined, '*'), 'n'),
          sel(agg('AVG', 'books', 'price'), 'avg_price'),
          sel(agg('MIN', 'books', 'price'), 'min_price'),
        ],
      }),
    )

    await check(
      'aggregate empty input',
      base({
        from: { table: 'books', alias: 'books' },
        select: [sel(agg('COUNT', undefined, '*'), 'n'), sel(agg('SUM', 'books', 'price'), 's')],
        where: where([pred(colExpr('books', 'price'), '>', lit(9999))]),
      }),
    )

    await check(
      'limit offset',
      base({
        from: { table: 'books', alias: 'books' },
        select: [sel(colExpr('books', 'title')), sel(colExpr('books', 'price'))],
        orderBy: [{ id: nid('o'), expr: { kind: 'alias', name: 'price' }, direction: 'DESC' }],
        limit: 4,
        offset: 2,
      }),
    )
  })
})

describe('SQL importer + visualization', () => {
  const queries = [
    `SELECT name, country FROM authors WHERE born_year > 1970 ORDER BY name`,
    `SELECT authors.name AS author, books.title AS book
     FROM authors
     LEFT JOIN books ON authors.author_id = books.author_id
     WHERE books.book_id IS NULL
     ORDER BY authors.name`,
    `SELECT channel, COUNT(*) AS n, SUM(quantity) AS copies
     FROM sales
     GROUP BY channel
     HAVING COUNT(*) > 5
     ORDER BY n DESC`,
    `SELECT DISTINCT country FROM authors ORDER BY country`,
    `SELECT b.genre, COUNT(*) AS n
     FROM books AS b
     WHERE b.price BETWEEN 10 AND 22
     GROUP BY b.genre
     ORDER BY n DESC, b.genre ASC
     LIMIT 3 OFFSET 1`,
    `SELECT COUNT(*) AS n, AVG(quantity) AS avg_qty FROM sales`,
    `SELECT a.name, SUM(s.quantity) AS copies
     FROM authors a
     JOIN books b ON a.author_id = b.author_id
     JOIN sales s ON b.book_id = s.book_id
     GROUP BY a.name
     ORDER BY copies DESC`,
    `SELECT name, title
     FROM authors
     JOIN books ON authors.author_id = books.author_id
     ORDER BY title, name`,
    `SELECT name, title
     FROM authors a
     JOIN books b ON a.author_id = b.author_id
     ORDER BY title, name`,
    `SELECT country, COUNT(*) AS n
     FROM authors
     GROUP BY country
     HAVING COUNT(*) > 1
     ORDER BY n DESC`,
  ]

  for (const sql of queries) {
    it(`imports and matches: ${sql.split('\n')[0]}`, async () => {
      const imported = parseSqlToSpec(sql, dataset)
      expect(imported.ok, imported.ok ? '' : imported.error).toBe(true)
      if (!imported.ok) return
      const trace = runPipeline(dataset, imported.spec, {
        sqlOverride: sql,
        lineRangesOverride: imported.lineRanges,
        joinLineRangesOverride: imported.lineRanges.joins,
      })
      const validation = await validateQuery(dataset, sql, trace)
      if (validation.status !== 'ok') {
        console.error(validation.message)
        console.error(trace.finalRows.slice(0, 5))
        console.error(validation.sqliteRows?.slice(0, 5))
      }
      expect(validation.status, validation.message).toBe('ok')
    })
  }

  it('resolves unqualified columns for the visualizer preflight', () => {
    const single = parseSqlToSpec('SELECT name, country FROM authors WHERE country IS NOT NULL ORDER BY name', dataset)
    expect(single.ok).toBe(true)
    if (!single.ok) return
    expect(diagnoseSpec(dataset, single.spec)).toBeNull()

    const joined = parseSqlToSpec(
      'SELECT name, title FROM authors JOIN books ON authors.author_id = books.author_id',
      dataset,
    )
    expect(joined.ok).toBe(true)
    if (!joined.ok) return
    expect(diagnoseSpec(dataset, joined.spec)).toBeNull()

    const aliased = parseSqlToSpec(
      'SELECT name, title FROM authors a JOIN books b ON a.author_id = b.author_id',
      dataset,
    )
    expect(aliased.ok).toBe(true)
    if (!aliased.ok) return
    expect(diagnoseSpec(dataset, aliased.spec)).toBeNull()

    const ambiguous = parseSqlToSpec(
      'SELECT author_id FROM authors JOIN books ON authors.author_id = books.author_id',
      dataset,
    )
    expect(ambiguous.ok).toBe(true)
    if (!ambiguous.ok) return
    expect(diagnoseSpec(dataset, ambiguous.spec)).toMatch(/ambiguous/i)

    const unknown = parseSqlToSpec('SELECT nope FROM authors', dataset)
    expect(unknown.ok).toBe(true)
    if (!unknown.ok) return
    expect(diagnoseSpec(dataset, unknown.spec)).toMatch(/unknown column/i)
  })

  it('reports unsupported syntax clearly', () => {
    const cte = parseSqlToSpec('WITH x AS (SELECT 1 AS n) SELECT * FROM x', dataset)
    expect(cte.ok).toBe(false)
    const union = parseSqlToSpec('SELECT name FROM authors UNION SELECT title FROM books', dataset)
    expect(union.ok).toBe(false)
    const bare = parseSqlToSpec('SELECT genre, title FROM books GROUP BY genre', dataset)
    expect(bare.ok).toBe(false)
    const mixed = parseSqlToSpec('SELECT title FROM books WHERE price > 10 OR price < 5 AND genre = \'Mystery\'', dataset)
    expect(mixed.ok).toBe(false)
  })
})

describe('challenge reference SQL', () => {
  for (const challenge of CHALLENGES) {
    it(`visualizes and verifies: ${challenge.title}`, async () => {
      const imported = parseSqlToSpec(challenge.sql, dataset)
      expect(imported.ok, imported.ok ? '' : imported.error).toBe(true)
      if (!imported.ok) return
      expect(diagnoseSpec(dataset, imported.spec)).toBeNull()
      const trace = runPipeline(dataset, imported.spec, {
        sqlOverride: imported.sql,
        lineRangesOverride: imported.lineRanges,
        joinLineRangesOverride: imported.lineRanges.joins,
      })
      expect(trace.stages.length).toBeGreaterThan(0)
      const validation = await validateQuery(dataset, challenge.sql, trace)
      if (validation.status !== 'ok') {
        console.error(`[${challenge.title}] ${validation.status}: ${validation.message}`)
      }
      expect(validation.status, validation.message).toBe('ok')
    })
  }
})

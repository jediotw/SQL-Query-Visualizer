export interface Challenge {
  id: string
  title: string
  prompt: string
  difficulty: 'Warm-up' | 'Practice' | 'Challenge'
  requiredTables: string[]
  sql: string
  hint: string
  lesson: string
  starterTable: string
}

export const CHALLENGES: Challenge[] = [
  {
    id: 'country-roster',
    title: 'Known countries',
    prompt: 'List each author’s name and country, but only authors whose country is known. Sort by name.',
    difficulty: 'Warm-up',
    requiredTables: ['authors'],
    sql: `SELECT name, country FROM authors WHERE country IS NOT NULL ORDER BY name`,
    hint: 'Use WHERE with IS NOT NULL on country, then add an ORDER BY step.',
    lesson: 'IS NULL / IS NOT NULL test for missing values without using = NULL.',
    starterTable: 'authors',
  },
  {
    id: 'premium-shelf',
    title: 'Premium shelf',
    prompt: 'Show the title and price of every book priced at least 18. Highest price first.',
    difficulty: 'Warm-up',
    requiredTables: ['books'],
    sql: `SELECT title, price FROM books WHERE price >= 18 ORDER BY price DESC, title ASC`,
    hint: 'Filter books with a numeric comparison in WHERE, then sort by price descending.',
    lesson: 'WHERE evaluates each row independently and keeps only TRUE comparisons.',
    starterTable: 'books',
  },
  {
    id: 'shelf-census',
    title: 'Shelf census',
    prompt: 'For every genre, show the genre and how many books it contains. Largest genre first.',
    difficulty: 'Practice',
    requiredTables: ['books'],
    sql: `SELECT genre, COUNT(*) AS book_count FROM books GROUP BY genre ORDER BY book_count DESC, genre ASC`,
    hint: 'Group by genre, put COUNT(*) in SELECT, and order by the count alias.',
    lesson: 'GROUP BY creates one output row per distinct genre; COUNT(*) summarizes each group.',
    starterTable: 'books',
  },
  {
    id: 'prolific-authors',
    title: 'Prolific authors',
    prompt: 'Show authors who wrote at least two books, with their name and book count. Sort by author name.',
    difficulty: 'Practice',
    requiredTables: ['authors', 'books'],
    sql: `SELECT a.name AS author, COUNT(b.book_id) AS book_count
FROM authors a
JOIN books b ON a.author_id = b.author_id
GROUP BY a.name
HAVING COUNT(b.book_id) >= 2
ORDER BY author`,
    hint: 'Join authors to books, group by author name, then filter the groups with HAVING.',
    lesson: 'JOIN gathers each author’s books; GROUP BY collapses them; HAVING filters completed groups.',
    starterTable: 'authors',
  },
  {
    id: 'unsold-inventory',
    title: 'Unsold inventory',
    prompt: 'Find book titles that have never been sold. Sort the titles alphabetically.',
    difficulty: 'Challenge',
    requiredTables: ['books', 'sales'],
    sql: `SELECT b.title AS title
FROM books b
LEFT JOIN sales s ON b.book_id = s.book_id
WHERE s.sale_id IS NULL
ORDER BY b.title`,
    hint: 'A LEFT JOIN keeps books without sales. Those rows have NULL on the sales side; filter with IS NULL.',
    lesson: 'LEFT JOIN preserves unmatched left rows and pads the right side with NULL.',
    starterTable: 'books',
  },
  {
    id: 'channel-copies',
    title: 'Channel copies',
    prompt: 'Show total copies sold through each channel. Largest total first.',
    difficulty: 'Practice',
    requiredTables: ['sales'],
    sql: `SELECT channel, SUM(quantity) AS copies
FROM sales
GROUP BY channel
ORDER BY copies DESC, channel ASC`,
    hint: 'GROUP BY channel and use SUM(quantity) as the aggregate.',
    lesson: 'SUM ignores NULLs and aggregates only the rows inside each group.',
    starterTable: 'sales',
  },
  {
    id: 'top-genres',
    title: 'Top three genres',
    prompt: 'Return the three genres with the most books, showing genre and book count. Largest first.',
    difficulty: 'Challenge',
    requiredTables: ['books'],
    sql: `SELECT genre, COUNT(*) AS n
FROM books
GROUP BY genre
ORDER BY n DESC, genre ASC
LIMIT 3`,
    hint: 'Group and count first. Then sort by the count and apply LIMIT.',
    lesson: 'ORDER BY runs before LIMIT, so LIMIT takes a slice of a meaningful order.',
    starterTable: 'books',
  },
  {
    id: 'review-engagement',
    title: 'Reviews with context',
    prompt: 'In one row, show the total number of reviews and the number of reviews that include a comment.',
    difficulty: 'Practice',
    requiredTables: ['reviews'],
    sql: `SELECT COUNT(*) AS all_reviews, COUNT(comment) AS with_comment FROM reviews`,
    hint: 'Both aggregates go in SELECT. Use COUNT(*) for all rows and COUNT(comment) for non-NULL comments.',
    lesson: 'COUNT(*) counts rows; COUNT(column) counts only non-NULL values in that column.',
    starterTable: 'reviews',
  },
  {
    id: 'author-reach',
    title: 'Author reach',
    prompt: 'Return the top three authors by total copies sold, with author name and total copies. Largest first.',
    difficulty: 'Challenge',
    requiredTables: ['authors', 'books', 'sales'],
    sql: `SELECT a.name AS author, SUM(s.quantity) AS copies
FROM authors a
JOIN books b ON a.author_id = b.author_id
JOIN sales s ON b.book_id = s.book_id
GROUP BY a.name
ORDER BY copies DESC, author ASC
LIMIT 3`,
    hint: 'Chain joins from authors to books to sales, group by author, sum quantity, then sort and limit.',
    lesson: 'Multi-table joins reconstruct a complete fact row before aggregation.',
    starterTable: 'authors',
  },
]

export function availableChallenges(tableNames: string[]): Challenge[] {
  const available = new Set(tableNames)
  return CHALLENGES.filter((challenge) => challenge.requiredTables.every((table) => available.has(table)))
}

export function lockedChallenges(tableNames: string[]): Challenge[] {
  const available = new Set(tableNames)
  return CHALLENGES.filter((challenge) => !challenge.requiredTables.every((table) => available.has(table)))
}

export interface ComparisonPreset {
  id: string
  title: string
  subtitle: string
  requiredTables: string[]
  a: { title: string; sql: string; note: string }
  b: { title: string; sql: string; note: string }
  takeaway: string
}

export const COMPARISONS: ComparisonPreset[] = [
  {
    id: 'where-having',
    title: 'WHERE vs HAVING',
    subtitle: 'Row filter before grouping vs group filter after aggregation',
    requiredTables: ['sales'],
    a: {
      title: 'WHERE (rows first)',
      sql: `SELECT channel, COUNT(*) AS n FROM sales WHERE quantity > 1 GROUP BY channel ORDER BY channel`,
      note: 'Only sales rows with quantity > 1 enter the groups.',
    },
    b: {
      title: 'HAVING (groups later)',
      sql: `SELECT channel, COUNT(*) AS n FROM sales GROUP BY channel HAVING COUNT(*) > 1 ORDER BY channel`,
      note: 'All sales rows enter the groups; groups survive only when they contain more than one row.',
    },
    takeaway:
      'WHERE sees individual rows before groups exist. HAVING sees completed groups and can use aggregates. They are not interchangeable even when results sometimes look similar.',
  },
  {
    id: 'inner-left',
    title: 'INNER JOIN vs LEFT JOIN',
    subtitle: 'Drop unmatched left rows vs preserve them with NULLs',
    requiredTables: ['authors', 'books'],
    a: {
      title: 'INNER JOIN',
      sql: `SELECT a.name AS author, COUNT(b.book_id) AS books FROM authors a JOIN books b ON a.author_id = b.author_id GROUP BY a.name ORDER BY author`,
      note: 'Authors without books disappear entirely.',
    },
    b: {
      title: 'LEFT JOIN',
      sql: `SELECT a.name AS author, COUNT(b.book_id) AS books FROM authors a LEFT JOIN books b ON a.author_id = b.author_id GROUP BY a.name ORDER BY author`,
      note: 'Authors without books remain, with a book count of 0.',
    },
    takeaway:
      'LEFT JOIN preserves every left row. COUNT(b.book_id) counts only non-NULL matched values, which is why unmatched authors show 0 while COUNT(*) would show 1.',
  },
  {
    id: 'union-unionall',
    title: 'UNION vs UNION ALL',
    subtitle: 'Set deduplication vs preserving every occurrence',
    requiredTables: ['authors', 'books'],
    a: {
      title: 'UNION',
      sql: `SELECT country AS value FROM authors WHERE country IS NOT NULL UNION SELECT genre AS value FROM books ORDER BY value`,
      note: 'Duplicate values across both queries appear once.',
    },
    b: {
      title: 'UNION ALL',
      sql: `SELECT country AS value FROM authors WHERE country IS NOT NULL UNION ALL SELECT genre AS value FROM books ORDER BY value`,
      note: 'Every row from both queries is preserved, including duplicates.',
    },
    takeaway:
      'UNION compares and removes duplicate result rows. UNION ALL concatenates streams without deduplication and is therefore cheaper.',
  },
  {
    id: 'group-distinct',
    title: 'GROUP BY vs DISTINCT',
    subtitle: 'Unique output vs grouped output with aggregates',
    requiredTables: ['books'],
    a: {
      title: 'DISTINCT',
      sql: `SELECT DISTINCT genre FROM books ORDER BY genre`,
      note: 'Produces one row per distinct genre, with no aggregate values.',
    },
    b: {
      title: 'GROUP BY',
      sql: `SELECT genre, COUNT(*) AS n FROM books GROUP BY genre ORDER BY genre`,
      note: 'Produces one row per genre and allows aggregates such as the book count.',
    },
    takeaway:
      'Both can collapse duplicates, but GROUP BY defines groups that aggregates can summarize. DISTINCT only deduplicates the final projected rows.',
  },
  {
    id: 'count-star-column',
    title: 'COUNT(*) vs COUNT(column)',
    subtitle: 'Rows vs non-NULL values',
    requiredTables: ['reviews'],
    a: {
      title: 'COUNT(*)',
      sql: `SELECT COUNT(*) AS total FROM reviews`,
      note: 'Counts every review row, including rows with a NULL comment.',
    },
    b: {
      title: 'COUNT(comment)',
      sql: `SELECT COUNT(comment) AS with_comment FROM reviews`,
      note: 'Counts only reviews whose comment is not NULL.',
    },
    takeaway:
      'COUNT(*) counts rows. COUNT(expression) counts non-NULL values. The difference is exactly the number of NULLs in that expression.',
  },
  {
    id: 'join-subquery',
    title: 'JOIN vs IN subquery',
    subtitle: 'Two ways to use a related relation',
    requiredTables: ['authors', 'books'],
    a: {
      title: 'JOIN + DISTINCT',
      sql: `SELECT DISTINCT a.name AS author FROM authors a JOIN books b ON a.author_id = b.author_id ORDER BY author`,
      note: 'Rows are multiplied by the join, then collapsed with DISTINCT.',
    },
    b: {
      title: 'IN (subquery)',
      sql: `SELECT a.name AS author FROM authors a WHERE a.author_id IN (SELECT b.author_id FROM books b) ORDER BY author`,
      note: 'The subquery supplies a set of author ids; the outer query stays one row per author.',
    },
    takeaway:
      'Both answer “authors with at least one book”, but a join creates a row per match, while IN tests membership. Subqueries are not visualized yet, but SQLite can still execute them in the comparison lab.',
  },
]

export function availableComparisons(tableNames: string[]): ComparisonPreset[] {
  const available = new Set(tableNames)
  return COMPARISONS.filter((preset) => preset.requiredTables.every((table) => available.has(table)))
}

# SQL Query Visualizer

**Think in SQL.** Stop memorizing SQL. Start understanding it.

An interactive SQL learning studio that shows **what a query does to real rows**, step by step.

Instead of only printing a result table, the studio runs a SELECT statement through an instrumented relational pipeline and visualizes each logical SQL phase — FROM, JOIN, WHERE, GROUP BY, HAVING, SELECT, DISTINCT, ORDER BY, and LIMIT/OFFSET. Every final result is also executed against SQLite (sql.js) and compared with the visualized output.

![React](https://img.shields.io/badge/React-19-61dafb) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6) ![SQLite](https://img.shields.io/badge/SQLite-sql.js-003b57) ![Vite](https://img.shields.io/badge/Vite-8-646cff)

## Highlights

- **Real data only** — generated, PK/FK-valid Bookstore data with editable rows. No canned query results.
- **Two query modes** — a visual clause builder and a Monaco SQL editor that share the same engine.
- **SQLite verification** — generated and editor SQL are executed in SQLite WASM and compared row-by-row.
- **Step timeline** — previous / next / play / pause / reset / speed controls, plus a stage progress strip.
- **Learning tools** — Predict the Output, Why This Row?, What If?, Compare Operations, and Challenge Mode.
- **Explainable failures** — unsupported constructs are reported, not silently mis-visualized.
- **Responsive UI** — three-panel desktop layout and Build/Canvas/Explain tabs on mobile.

## Dataset

The studio models a small bookstore with four related tables:

| Table | Purpose |
| --- | --- |
| `authors` | People who write books |
| `books` | Titles, genres, prices, and author references |
| `sales` | Transaction facts linked to books |
| `reviews` | Review rows, including optional comments |

You can choose 1–4 tables on the setup screen, regenerate data with a seed, and edit rows in the data editor. Foreign keys, types, non-null rules, and uniqueness are validated before changes are applied.

## Supported SQL subset

The visual pipeline currently supports:

- `SELECT` with columns, aggregates, and aliases
- `FROM`
- `INNER`, `LEFT`, `RIGHT`, `FULL`, and `CROSS JOIN` with `ON`
- `WHERE`
- `GROUP BY` (columns, ordinals, or SELECT aliases)
- `HAVING`
- `DISTINCT`
- `ORDER BY` (expressions, aliases, or ordinals; `ASC` / `DESC`)
- `LIMIT` / `OFFSET`
- `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`
- Comparisons, `LIKE`, `IN`, `BETWEEN`, `IS NULL`, and `IS NOT NULL`

### Explicitly not visualized yet

- Common table expressions (`WITH`)
- Set operations (`UNION`, `INTERSECT`, `EXCEPT`)
- Window functions
- `CASE` expressions
- Subqueries
- `COUNT(DISTINCT …)`
- Mixed nested `AND` / `OR` precedence
- Bare `OFFSET` without `LIMIT`
- GROUP BY queries that select a bare, non-grouped column

Some of these can still be executed in the **Compare Operations** lab or through the raw SQLite fallback in the SQL editor, where they are clearly labelled as not animated.

## How it works

The display follows SQL's **logical processing order**:

```
FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT
```

SQLite may choose a different physical execution plan. The studio visualizes relational semantics, not storage-engine internals. When `ORDER BY` keys tie, SQLite is allowed to place tied rows differently; the verifier explains this instead of reporting a false mismatch.

### Architecture

- `src/data` — schema, relationships, seeded dataset generation, validation
- `src/engine` — values/NULL semantics, evaluator, aggregates, joins, pipeline, reasoning, SQL generation, SQL import, SQLite execution
- `src/store` — Zustand application state and query/challenge/animation actions
- `src/components` — setup, builder, canvas, inspector, dock, timeline, modals
- `src/lib` — query spec helpers, challenge/comparison content, display helpers
- `src/types` — schema, query, and trace types

## Tech stack

React 19 · TypeScript · Vite · Tailwind CSS · Framer Motion · Zustand · Monaco Editor · sql.js · node-sql-parser · Vitest

## Run locally

```bash
npm install
npm run dev
```

Open the URL printed by Vite (usually `http://localhost:5173`).

### Scripts

```bash
npm run dev       # Start the development server
npm run build     # Type-check and build for production
npm run test      # Run the engine test suite
npm run preview   # Preview a production build
```

## Deploy

The app is a static Vite SPA with no backend, API routes, or environment variables.

### Vercel

Import the repository at [vercel.com/new](https://vercel.com/new). `vercel.json` pins the framework to Vite, the build command to `npm run build`, and the output directory to `dist`. Set the project's Node.js version to 22.x; no environment variables are needed.

The suggested repository and Vercel project name is `sql-query-visualizer`, with `sql-query-visualizer.vercel.app` as the desired deployment address if available.

### GitHub Pages

`.github/workflows/deploy-pages.yml` builds and publishes the app on every push to `main`. Enable it under **Settings → Pages → Build and deployment → Source: GitHub Actions**, then visit https://jediotw.github.io/sql-visual-studio/.

Production builds use relative asset paths, so the same output works at a domain root (Vercel) and under a repository subpath (GitHub Pages).

## Testing

The engine suite covers NULL semantics, every join type, grouping and aggregates, DISTINCT/LIMIT/OFFSET, SQL import, unsupported-syntax reporting, and SQLite result verification for every challenge reference query.

```bash
npm run test
```

The production build currently loads Monaco locally and emits a large-chunk warning. Monaco is intentionally bundled rather than loaded from a CDN.

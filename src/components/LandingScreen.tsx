import { motion } from 'framer-motion'
import { ArrowRight, Database, GitBranch, Play, ShieldCheck, Sparkles, Table2 } from 'lucide-react'
import { useStudio } from '../store/studio'
import { Badge, Button } from './ui'
import { ThemeToggle } from './ThemeToggle'

const FEATURES = [
  {
    icon: GitBranch,
    title: 'Logical order, made visible',
    body: 'FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER → LIMIT.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified, never invented',
    body: 'Every generated query is executed in SQLite WASM and compared with the visual result.',
  },
  {
    icon: Sparkles,
    title: 'Reason about every row',
    body: 'Inspect predictions, row journeys, NULL semantics, and what-if variants.',
  },
]

export default function LandingScreen() {
  const openSetup = useStudio((s) => s.openSetup)
  const startStudio = useStudio((s) => s.startStudio)

  return (
    <div className="min-h-full bg-app">
      <div className="grid-backdrop">
        <div className="border-b border-line bg-panel/80 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-action text-white shadow-sm">
                <Database size={16} strokeWidth={2.2} aria-hidden="true" />
              </div>
              <div className="leading-tight">
                <div className="text-[13px] font-semibold tracking-tight text-ink-strong">SQL Query Visualizer</div>
                <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-2">
                  Think in SQL
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <span className="hidden items-center gap-1.5 text-[11px] text-muted sm:flex">
                <ShieldCheck size={13} className="text-emerald-500" />
                SQLite-verified
              </span>
              <Button variant="primary" size="sm" onClick={openSetup} className="gap-1.5">
                Learn <ArrowRight size={13} />
              </Button>
              <Button variant="secondary" size="sm" onClick={startStudio} className="hidden gap-1.5 sm:inline-flex">
                Open studio <ArrowRight size={13} />
              </Button>
            </div>
          </div>
        </div>

        <main className="mx-auto max-w-6xl px-5 pb-16 pt-16 sm:pt-24">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-end"
          >
            <div>
              <Badge tone="blue" dot className="mb-4">
                Step 1 · Interactive SQL laboratory
              </Badge>
              <h1 className="max-w-2xl text-3xl font-semibold leading-[1.15] tracking-[-0.03em] text-ink-strong sm:text-[2.6rem]">
                See What Happens Behind Every <span className="text-accent">SQL Query</span>
              </h1>
              <p className="mt-4 text-base font-medium text-ink-strong">Stop memorizing SQL. Start understanding it.</p>
              <p className="mt-4 max-w-xl text-sm leading-6 text-muted">
                Build or paste a query, then watch real bookstore rows move through joins, filters, groups, and
                projections. Every row keeps its history — every result is checked against SQLite.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-medium text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Database size={13} className="text-accent" /> Real SQLite WASM
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Table2 size={13} className="text-accent" /> Editable sample data
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MousePointerIcon /> Row-level provenance
                </span>
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button variant="primary" size="md" onClick={startStudio} className="gap-2 px-5">
                  <Play size={14} fill="currentColor" />
                  Visualize a SQL Query
                  <ArrowRight size={14} />
                </Button>
                <Button variant="secondary" size="md" onClick={openSetup} className="gap-2 px-5">
                  Learn How SQL Works
                </Button>
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {FEATURES.map((feature) => (
                <div
                  key={feature.title}
                  className="rounded-xl border border-line bg-panel/80 p-3.5 shadow-card backdrop-blur-sm"
                >
                  <feature.icon size={15} className="text-accent" />
                  <div className="mt-2 text-[11px] font-semibold leading-4 text-ink-strong">{feature.title}</div>
                  <div className="mt-1 text-[10px] leading-4 text-muted">{feature.body}</div>
                </div>
              ))}
            </div>
          </motion.div>
        </main>
      </div>
    </div>
  )
}

function MousePointerIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-accent">
      <path d="m4 4 7.07 17 2.51-7.39L21 11.07z" />
    </svg>
  )
}

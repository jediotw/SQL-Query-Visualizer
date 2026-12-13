import { create } from 'zustand'
import type { Dataset, SqlValue } from '../types/schema'
import type { QueryMode, QuerySpec, QueryValidation } from '../types/query'
import type { QueryTrace } from '../types/trace'
import type { SqlResult } from '../engine/sqlite'
import { runPipeline } from '../engine/pipeline'
import { generateSql } from '../engine/sqlGenerator'
import { runSqlOnDataset, validateQuery } from '../engine/sqlite'
import { parseSqlToSpec, type ImportSuccess } from '../engine/sqlImport'
import { generateDataset, makeBlankRow, validateDataset, type DatasetIssue } from '../data/generator'
import {
  cloneDataset,
  diagnoseSpec,
  emptySpec,
  opForStage,
  selectAllFromSpec,
  specForTable,
  specWithoutOp,
  stageForOp,
  stageIndexForOp,
  safeParseCell,
  uid,
} from '../lib/specs'
import { CHALLENGES, type Challenge } from '../lib/challenges'
import { getTableSchema } from '../data/schema'

export type AppStage = 'landing' | 'setup' | 'studio'
export type InspectorTab = 'reason' | 'row' | 'practice' | 'compare'
export type BuilderTab = 'build' | 'schema'
export type DockTab = 'sql' | 'result' | 'verify'
export type MobilePanel = 'build' | 'canvas' | 'explain'
export type Theme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'sql-studio-theme'

export interface EditorMeta {
  ok: boolean
  dirty: boolean
  error: string | null
  unsupported: string[]
  notes: string[]
  lineRanges?: ImportSuccess['lineRanges']
}

export interface ChallengeResult {
  pass: boolean
  message: string
  expected?: SqlResult
  actual?: SqlResult
  error?: string
}

export interface EditorRawResult {
  loading: boolean
  result: SqlResult | null
  error: string | null
}

interface StudioState {
  appStage: AppStage
  theme: Theme
  setup: {
    tableCount: number
    seedText: string
    dataset: Dataset
  }
  dataset: Dataset | null
  mode: QueryMode
  spec: QuerySpec
  editorSql: string
  editorMeta: EditorMeta
  editorRaw: EditorRawResult
  trace: QueryTrace | null
  traceError: string | null
  validation: QueryValidation

  activeStageIndex: number
  selectedOp: string
  selectedRow: { stageId: string; rowId: string } | null
  builderTab: BuilderTab
  inspectorTab: InspectorTab
  dockTab: DockTab
  mobilePanel: MobilePanel

  isPlaying: boolean
  playbackSpeed: number

  predictionMode: boolean
  revealedStages: string[]
  disabledOps: string[]
  whatIfTrace: QueryTrace | null
  whatIfError: string | null

  challengeId: string | null
  challengeResult: ChallengeResult | null
  challengeModalOpen: boolean

  dataModalOpen: boolean
  dataDraft: Dataset | null
  dataDraftTable: string
  dataDraftIssues: DatasetIssue[]

  toast: string | null
  setToast: (message: string | null) => void
  showToast: (message: string) => void

  setTheme: (theme: Theme) => void
  toggleTheme: () => void

  setSetupTableCount: (count: number) => void
  setSetupSeedText: (text: string) => void
  regenerateSetup: (seed?: number) => void
  openSetup: () => void
  startStudio: () => void
  backToSetup: () => void
  backToLanding: () => void
  regenerateStudioData: () => void

  chooseStartTable: (table: string) => void
  updateSpec: (updater: (spec: QuerySpec) => QuerySpec, focusOp?: string) => void
  resetQuery: () => void

  setMode: (mode: QueryMode) => void
  setEditorSql: (sql: string) => void
  runEditor: () => Promise<void>

  setSelectedOp: (op: string) => void
  setActiveStageIndex: (index: number) => void
  nextStage: () => void
  previousStage: () => void
  resetTimeline: () => void
  setPlaying: (playing: boolean) => void
  setPlaybackSpeed: (speed: number) => void

  selectRow: (stageId: string, rowId: string) => void
  focusRow: (stageId: string, rowId: string) => void
  clearSelectedRow: () => void
  setBuilderTab: (tab: BuilderTab) => void
  setInspectorTab: (tab: InspectorTab) => void
  setDockTab: (tab: DockTab) => void
  setMobilePanel: (panel: MobilePanel) => void

  setPredictionMode: (enabled: boolean) => void
  revealStage: (stageId: string) => void
  toggleDisabledOp: (op: string) => void
  clearWhatIf: () => void

  openChallengeModal: () => void
  closeChallengeModal: () => void
  startChallenge: (challenge: Challenge) => void
  clearChallenge: () => void
  validateChallenge: () => Promise<void>

  openDataEditor: (table?: string) => void
  closeDataEditor: () => void
  setDataDraftTable: (table: string) => void
  updateDraftCell: (table: string, rowIndex: number, column: string, raw: string) => void
  addDraftRow: (table: string) => void
  deleteDraftRow: (table: string, rowIndex: number) => void
  applyDraft: () => void
}

const initialSeed = 400000 + Math.floor(Math.random() * 99_999)
const initialTableCount = 3
const initialDataset = generateDataset({ tableCount: initialTableCount, seed: initialSeed })

function resolveInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light'
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // localStorage can be unavailable in private browsing; fall back to system.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const emptyEditorMeta: EditorMeta = {
  ok: true,
  dirty: false,
  error: null,
  unsupported: [],
  notes: [],
}

const emptyValidation: QueryValidation = { status: 'skipped', message: 'Run the query to verify it against SQLite.' }

let traceToken = 0
let validationToken = 0

type SetState = (partial: Partial<StudioState> | ((state: StudioState) => Partial<StudioState>)) => void
type GetState = () => StudioState

function editorOptions(meta: EditorMeta) {
  if (!meta.ok || !meta.lineRanges) return {}
  return {
    lineRangesOverride: {
      select: meta.lineRanges.select,
      distinct: meta.lineRanges.distinct,
      from: meta.lineRanges.from,
      where: meta.lineRanges.where,
      group: meta.lineRanges.group,
      having: meta.lineRanges.having,
      order: meta.lineRanges.order,
      limit: meta.lineRanges.limit,
    },
    joinLineRangesOverride: meta.lineRanges.joins,
  }
}

function applyTrace(
  set: SetState,
  get: GetState,
  args: {
    dataset: Dataset
    spec: QuerySpec
    sqlOverride?: string
    editorMeta?: EditorMeta
    focusOp?: string
    preserveStageId?: string
    resetStage?: boolean
    clearChallengeResult?: boolean
  },
) {
  const token = ++traceToken
  const state = get()
  const previousTrace = state.trace
  const previousStageId = previousTrace?.stages[state.activeStageIndex]?.id
  const generated = generateSql(args.spec)
  const sql = args.sqlOverride ?? generated.sql
  let trace: QueryTrace | null = null
  let error: string | null = null

  const specIssue = diagnoseSpec(args.dataset, args.spec)
  if (specIssue) {
    error = specIssue
  } else {
    try {
      trace = runPipeline(
        args.dataset,
        args.spec,
        args.sqlOverride
          ? { sqlOverride: args.sqlOverride, ...(args.editorMeta ? editorOptions(args.editorMeta) : {}) }
          : {},
      )
    } catch (pipelineError) {
      error = pipelineError instanceof Error ? pipelineError.message : 'The query could not be evaluated.'
    }
  }

  if (token !== traceToken) return

  let activeStageIndex = 0
  let selectedOp = state.selectedOp
  if (trace && trace.stages.length > 0) {
    if (args.focusOp) {
      activeStageIndex = stageIndexForOp(trace, args.focusOp)
      selectedOp = args.focusOp
    } else if (args.preserveStageId) {
      const found = trace.stages.findIndex((stage) => stage.id === args.preserveStageId)
      activeStageIndex = found >= 0 ? found : 0
    } else if (previousStageId && previousTrace) {
      const found = trace.stages.findIndex((stage) => stage.id === previousStageId)
      if (found >= 0) activeStageIndex = found
      else activeStageIndex = Math.min(state.activeStageIndex, trace.stages.length - 1)
    } else {
      activeStageIndex = args.resetStage ? 0 : Math.min(state.activeStageIndex, trace.stages.length - 1)
    }
    if (activeStageIndex < 0) activeStageIndex = 0
    const stage = trace.stages[activeStageIndex]
    if (stage && (!args.focusOp || stageIndexForOp(trace, args.focusOp) !== activeStageIndex)) {
      selectedOp = opForStage(stage, args.spec)
    }
  } else {
    selectedOp = args.focusOp ?? state.selectedOp
  }

  set({
    spec: args.spec,
    trace,
    traceError: error,
    validation: trace ? { status: 'pending', message: 'Verifying against SQLite…' } : emptyValidation,
    activeStageIndex,
    selectedOp,
    selectedRow: null,
    revealedStages: [],
    disabledOps: [],
    whatIfTrace: null,
    whatIfError: null,
    challengeResult: args.clearChallengeResult === false ? state.challengeResult : null,
    editorMeta: args.editorMeta ?? state.editorMeta,
  })

  if (trace && sql.trim() && !sql.trim().startsWith('--')) {
    const validationId = ++validationToken
    validateQuery(args.dataset, sql, trace)
      .then((validation) => {
        if (validationId === validationToken) set({ validation })
      })
      .catch((validationError) => {
        if (validationId === validationToken) {
          set({
            validation: {
              status: 'error',
              message: validationError instanceof Error ? validationError.message : 'SQLite validation failed.',
            },
          })
        }
      })
  }
}

function withDataset(
  set: SetState,
  get: GetState,
  dataset: Dataset,
  mode: QueryMode,
  spec: QuerySpec,
  editorSql: string,
  editorMeta: EditorMeta,
) {
  set({
    dataset,
    setup: {
      tableCount: dataset.tableOrder.length,
      seedText: String(dataset.seed),
      dataset,
    },
  })
  if (mode === 'editor') {
    const parsed = parseSqlToSpec(editorSql, dataset)
    if (!parsed.ok) {
      set({
        editorMeta: {
          ok: false,
          dirty: false,
          error: parsed.error,
          unsupported: parsed.unsupported,
          notes: [],
        },
        trace: null,
        traceError: null,
        validation: emptyValidation,
        activeStageIndex: 0,
        selectedRow: null,
        spec,
        challengeResult: null,
      })
      void runSqlOnDataset(dataset, editorSql)
        .then((result) => set({ editorRaw: { loading: false, result, error: null } }))
        .catch((error) =>
          set({
            editorRaw: {
              loading: false,
              result: null,
              error: error instanceof Error ? error.message : 'SQLite could not execute this query.',
            },
          }),
        )
      return
    }
    const nextMeta: EditorMeta = {
      ok: true,
      dirty: false,
      error: null,
      unsupported: [],
      notes: parsed.notes,
      lineRanges: parsed.lineRanges,
    }
    applyTrace(set, get, {
      dataset,
      spec: parsed.spec,
      sqlOverride: parsed.sql,
      editorMeta: nextMeta,
    })
    return
  }
  applyTrace(set, get, { dataset, spec })
}

export const useStudio = create<StudioState>()((set, get) => ({
  appStage: 'landing',
  theme: resolveInitialTheme(),
  setup: {
    tableCount: initialTableCount,
    seedText: String(initialSeed),
    dataset: initialDataset,
  },
  dataset: null,
  mode: 'builder',
  spec: emptySpec(),
  editorSql: '',
  editorMeta: emptyEditorMeta,
  editorRaw: { loading: false, result: null, error: null },
  trace: null,
  traceError: null,
  validation: emptyValidation,

  activeStageIndex: 0,
  selectedOp: 'from',
  selectedRow: null,
  builderTab: 'build',
  inspectorTab: 'reason',
  dockTab: 'sql',
  mobilePanel: 'canvas',

  isPlaying: false,
  playbackSpeed: 1,

  predictionMode: false,
  revealedStages: [],
  disabledOps: [],
  whatIfTrace: null,
  whatIfError: null,

  challengeId: null,
  challengeResult: null,
  challengeModalOpen: false,

  dataModalOpen: false,
  dataDraft: null,
  dataDraftTable: 'authors',
  dataDraftIssues: [],

  toast: null,

  setToast: (message) => set({ toast: message }),
  showToast: (message) => {
    set({ toast: message })
    const expected = message
    window.setTimeout(() => {
      if (get().toast === expected) set({ toast: null })
    }, 3200)
  },

  setTheme: (theme) => {
    set({ theme })
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Persisting the preference is best-effort.
    }
  },

  toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),

  setSetupTableCount: (count) => {
    const state = get()
    const seed = Number(state.setup.seedText) || Math.floor(Math.random() * 1_000_000)
    const dataset = generateDataset({ tableCount: count, seed })
    set({
      setup: { tableCount: count, seedText: String(seed), dataset },
    })
  },

  setSetupSeedText: (text) => {
    set((state) => ({ setup: { ...state.setup, seedText: text } }))
  },

  regenerateSetup: (seed) => {
    const state = get()
    const resolvedSeed = seed ?? Math.floor(Math.random() * 1_000_000)
    const dataset = generateDataset({ tableCount: state.setup.tableCount, seed: resolvedSeed })
    set({ setup: { ...state.setup, seedText: String(resolvedSeed), dataset } })
  },

  openSetup: () => set({ appStage: 'setup' }),

  startStudio: () => {
    const state = get()
    set({
      appStage: 'studio',
      dataset: state.setup.dataset,
      spec: emptySpec(),
      trace: null,
      traceError: null,
      validation: emptyValidation,
      activeStageIndex: 0,
      selectedOp: 'from',
      selectedRow: null,
      mode: 'builder',
      editorSql: '',
      editorMeta: emptyEditorMeta,
      editorRaw: { loading: false, result: null, error: null },
      isPlaying: false,
      challengeId: null,
      challengeResult: null,
      predictionMode: false,
      revealedStages: [],
      disabledOps: [],
      whatIfTrace: null,
      whatIfError: null,
      dataModalOpen: false,
      dockTab: 'sql',
      inspectorTab: 'reason',
      mobilePanel: 'canvas',
    })
  },

  backToSetup: () => {
    const state = get()
    const dataset = state.dataset ?? state.setup.dataset
    set({
      appStage: 'setup',
      setup: {
        tableCount: dataset.tableOrder.length,
        seedText: String(dataset.seed),
        dataset,
      },
      isPlaying: false,
    })
  },

  backToLanding: () => set({ appStage: 'landing', isPlaying: false }),

  regenerateStudioData: () => {
    const state = get()
    if (!state.dataset) return
    const seed = Math.floor(Math.random() * 1_000_000)
    const dataset = generateDataset({ tableCount: state.dataset.tableOrder.length, seed })
    withDataset(set, get, dataset, state.mode, state.spec, state.editorSql, state.editorMeta)
    get().showToast('Generated a fresh dataset with the same schema.')
  },

  chooseStartTable: (table) => {
    const state = get()
    const spec = specForTable(table)
    applyTrace(set, get, {
      dataset: state.dataset!,
      spec,
      focusOp: 'from',
    })
  },

  updateSpec: (updater, focusOp) => {
    const state = get()
    if (!state.dataset) return
    const nextSpec = updater(state.spec)
    applyTrace(set, get, {
      dataset: state.dataset,
      spec: nextSpec,
      focusOp,
      editorMeta: { ...emptyEditorMeta },
    })
  },

  resetQuery: () => {
    const state = get()
    if (!state.dataset) return
    set({
      spec: emptySpec(),
      trace: null,
      traceError: null,
      validation: emptyValidation,
      activeStageIndex: 0,
      selectedOp: 'from',
      selectedRow: null,
      isPlaying: false,
      challengeId: null,
      challengeResult: null,
      disabledOps: [],
      whatIfTrace: null,
      whatIfError: null,
    })
  },

  setMode: (mode) => {
    const state = get()
    if (mode === state.mode) return
    if (mode === 'editor') {
      const sql = state.trace?.sql || generateSql(state.spec).sql
      set({
        mode,
        editorSql: sql,
        editorMeta: { ...emptyEditorMeta, notes: ['Loaded from the visual builder. Edit and press Run to re-visualize.'] },
        editorRaw: { loading: false, result: null, error: null },
        dockTab: 'sql',
      })
      return
    }
    set({ mode, dockTab: 'sql' })
    if (state.dataset) {
      applyTrace(set, get, {
        dataset: state.dataset,
        spec: state.spec,
        focusOp: state.selectedOp,
      })
    }
  },

  setEditorSql: (sql) => {
    set((state) => ({
      editorSql: sql,
      editorMeta: { ...state.editorMeta, dirty: true },
    }))
  },

  runEditor: async () => {
    const state = get()
    if (!state.dataset) return
    const parsed = parseSqlToSpec(state.editorSql, state.dataset)
    if (!parsed.ok) {
      set({
        editorMeta: {
          ok: false,
          dirty: false,
          error: parsed.error,
          unsupported: parsed.unsupported,
          notes: [],
        },
        trace: null,
        traceError: null,
        validation: emptyValidation,
        activeStageIndex: 0,
        selectedRow: null,
        editorRaw: { loading: true, result: null, error: null },
      })
      try {
        const result = await runSqlOnDataset(state.dataset, state.editorSql)
        set({ editorRaw: { loading: false, result, error: null }, dockTab: 'result' })
      } catch (error) {
        set({
          editorRaw: {
            loading: false,
            result: null,
            error: error instanceof Error ? error.message : 'SQLite could not execute this query.',
          },
          dockTab: 'result',
        })
      }
      return
    }

    const meta: EditorMeta = {
      ok: true,
      dirty: false,
      error: null,
      unsupported: [],
      notes: parsed.notes,
      lineRanges: parsed.lineRanges,
    }
    set({ editorMeta: meta, editorRaw: { loading: false, result: null, error: null } })
    applyTrace(set, get, {
      dataset: state.dataset,
      spec: parsed.spec,
      sqlOverride: parsed.sql,
      editorMeta: meta,
      resetStage: true,
    })

    // The importer can accept SQL that the visualizer later rejects (for
    // example, a column that does not exist). Always give SQLite a chance to
    // execute the raw statement so the editor reports the real error instead
    // of a visualization-only message.
    if (!get().trace) {
      set({ editorRaw: { loading: true, result: null, error: null }, dockTab: 'result' })
      try {
        const result = await runSqlOnDataset(state.dataset, state.editorSql)
        set({ editorRaw: { loading: false, result, error: null } })
      } catch (error) {
        set({
          editorRaw: {
            loading: false,
            result: null,
            error: error instanceof Error ? error.message : 'SQLite could not execute this query.',
          },
        })
      }
    }
  },

  setSelectedOp: (op) => {
    const state = get()
    const stage = stageForOp(state.trace, op)
    if (stage && state.trace) {
      const index = state.trace.stages.findIndex((item) => item.id === stage.id)
      set({ selectedOp: op, activeStageIndex: index >= 0 ? index : state.activeStageIndex, selectedRow: null })
    } else {
      set({ selectedOp: op })
    }
  },

  setActiveStageIndex: (index) => {
    const state = get()
    if (!state.trace || state.trace.stages.length === 0) return
    const bounded = Math.max(0, Math.min(index, state.trace.stages.length - 1))
    const stage = state.trace.stages[bounded]
    set({
      activeStageIndex: bounded,
      selectedOp: opForStage(stage, state.spec),
      selectedRow: null,
    })
  },

  nextStage: () => {
    const state = get()
    if (!state.trace) return
    if (state.activeStageIndex < state.trace.stages.length - 1) {
      get().setActiveStageIndex(state.activeStageIndex + 1)
    } else {
      set({ isPlaying: false })
    }
  },

  previousStage: () => {
    const state = get()
    if (!state.trace) return
    get().setActiveStageIndex(Math.max(0, state.activeStageIndex - 1))
  },

  resetTimeline: () => {
    set({ isPlaying: false })
    get().setActiveStageIndex(0)
  },

  setPlaying: (playing) => set({ isPlaying: playing }),
  setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),

  selectRow: (stageId, rowId) => {
    set({ selectedRow: { stageId, rowId }, inspectorTab: 'row' })
  },
  focusRow: (stageId, rowId) => set({ selectedRow: { stageId, rowId } }),
  clearSelectedRow: () => set({ selectedRow: null }),
  setBuilderTab: (tab) => set({ builderTab: tab }),
  setInspectorTab: (tab) => set({ inspectorTab: tab }),
  setDockTab: (tab) => set({ dockTab: tab }),
  setMobilePanel: (panel) => set({ mobilePanel: panel }),

  setPredictionMode: (enabled) => set({ predictionMode: enabled, revealedStages: [] }),
  revealStage: (stageId) =>
    set((state) => ({
      revealedStages: state.revealedStages.includes(stageId)
        ? state.revealedStages
        : [...state.revealedStages, stageId],
    })),

  toggleDisabledOp: (op) => {
    const state = get()
    if (!state.dataset) return
    const exists = state.disabledOps.includes(op)
    const disabledOps = exists ? state.disabledOps.filter((item) => item !== op) : [...state.disabledOps, op]
    if (disabledOps.length === 0) {
      set({ disabledOps, whatIfTrace: null, whatIfError: null })
      return
    }
    const variant = disabledOps.reduce((spec, item) => specWithoutOp(spec, item), state.spec)
    try {
      const trace = runPipeline(state.dataset, variant)
      set({ disabledOps, whatIfTrace: trace, whatIfError: null })
    } catch (error) {
      set({
        disabledOps,
        whatIfTrace: null,
        whatIfError: error instanceof Error ? error.message : 'The alternate query could not be evaluated.',
      })
    }
  },

  clearWhatIf: () => set({ disabledOps: [], whatIfTrace: null, whatIfError: null }),

  openChallengeModal: () => set({ challengeModalOpen: true }),
  closeChallengeModal: () => set({ challengeModalOpen: false }),

  startChallenge: (challenge) => {
    const state = get()
    if (!state.dataset) return
    const spec = specForTable(challenge.starterTable)
    set({
      challengeId: challenge.id,
      challengeResult: null,
      challengeModalOpen: false,
      mode: 'builder',
      inspectorTab: 'reason',
      mobilePanel: 'build',
    })
    applyTrace(set, get, { dataset: state.dataset, spec, resetStage: true, focusOp: 'from' })
    get().showToast(`Challenge started: ${challenge.title}`)
  },

  clearChallenge: () => set({ challengeId: null, challengeResult: null }),

  validateChallenge: async () => {
    const state = get()
    const challenge = CHALLENGES.find((item) => item.id === state.challengeId)
    if (!challenge || !state.dataset) return
    if (state.traceError || !state.trace) {
      set({
        challengeResult: {
          pass: false,
          message: state.traceError ?? 'Build a valid query before checking.',
        },
      })
      return
    }
    try {
      const userSql = state.trace.sql
      const [expected, actual] = await Promise.all([
        runSqlOnDataset(state.dataset, challenge.sql),
        runSqlOnDataset(state.dataset, userSql),
      ])
      const columnCountMatches = expected.columns.length === actual.columns.length
      const rowCountMatches = expected.rows.length === actual.rows.length
      if (!columnCountMatches) {
        set({
          challengeResult: {
            pass: false,
            message: `Your result has ${actual.columns.length} column${actual.columns.length === 1 ? '' : 's'}; this challenge needs ${expected.columns.length}.`,
            expected,
            actual,
          },
        })
        return
      }
      if (!rowCountMatches) {
        set({
          challengeResult: {
            pass: false,
            message: `Your result has ${actual.rows.length} row${actual.rows.length === 1 ? '' : 's'}; expected ${expected.rows.length}.`,
            expected,
            actual,
          },
        })
        return
      }
      const equal =
        expected.rows.length === 0 ||
        JSON.stringify(
          normalizeRows(expected.rows),
        ) === JSON.stringify(normalizeRows(actual.rows))
      set({
        challengeResult: {
          pass: equal,
          message: equal
            ? 'Solved. Your rows and values match the reference result. Order is not checked here.'
            : 'The values are not the expected rows. Compare your result with the expected table below.',
          expected,
          actual,
        },
      })
    } catch (error) {
      set({
        challengeResult: {
          pass: false,
          message: error instanceof Error ? error.message : 'The comparison could not run.',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
      })
    }
  },

  openDataEditor: (table) => {
    const state = get()
    const dataset = state.dataset ?? state.setup.dataset
    const selected = table ?? state.dataDraftTable ?? dataset.tableOrder[0]
    set({
      dataModalOpen: true,
      dataDraft: cloneDataset(dataset),
      dataDraftTable: dataset.tables[selected] ? selected : dataset.tableOrder[0],
      dataDraftIssues: [],
    })
  },

  closeDataEditor: () => set({ dataModalOpen: false, dataDraft: null, dataDraftIssues: [] }),

  setDataDraftTable: (table) => set({ dataDraftTable: table, dataDraftIssues: [] }),

  updateDraftCell: (table, rowIndex, column, raw) => {
    const state = get()
    if (!state.dataDraft) return
    const schema = getTableSchema(table)
    const columnDef = schema?.columns.find((item) => item.name === column)
    if (!columnDef) return
    const next = cloneDataset(state.dataDraft)
    const rows = next.tables[table]?.rows
    if (!rows || !rows[rowIndex]) return
    rows[rowIndex] = { ...rows[rowIndex], [column]: safeParseCell(raw, columnDef.type, Boolean(columnDef.nullable)) }
    set({ dataDraft: next })
  },

  addDraftRow: (table) => {
    const state = get()
    if (!state.dataDraft) return
    const next = cloneDataset(state.dataDraft)
    const data = next.tables[table]
    if (!data) return
    data.rows = [...data.rows, makeBlankRow(next, table)]
    set({ dataDraft: next, dataDraftIssues: [] })
  },

  deleteDraftRow: (table, rowIndex) => {
    const state = get()
    if (!state.dataDraft) return
    const next = cloneDataset(state.dataDraft)
    const data = next.tables[table]
    if (!data) return
    data.rows = data.rows.filter((_, index) => index !== rowIndex)
    set({ dataDraft: next, dataDraftIssues: [] })
  },

  applyDraft: () => {
    const state = get()
    if (!state.dataDraft) return
    const issues = validateDataset(state.dataDraft)
    if (issues.length > 0) {
      set({ dataDraftIssues: issues })
      return
    }
    set({
      dataset: state.dataDraft,
      setup: {
        tableCount: state.dataDraft.tableOrder.length,
        seedText: String(state.dataDraft.seed),
        dataset: state.dataDraft,
      },
      dataModalOpen: false,
      dataDraft: null,
      dataDraftIssues: [],
    })
    withDataset(set, get, state.dataDraft, state.mode, state.spec, state.editorSql, state.editorMeta)
    get().showToast('Table data updated. The query was re-evaluated.')
  },
}))

function normalizeRows(rows: SqlValue[][]): Array<Array<string | number | null>> {
  return rows
    .map((row) =>
      row.map((value) => {
        if (value === null) return null
        if (typeof value === 'number') return Math.round(value * 1e6) / 1e6
        return value
      }),
    )
    .map((row) => JSON.stringify(row))
    .sort()
    .map((row) => JSON.parse(row))
}

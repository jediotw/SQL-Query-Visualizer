import type { Dataset, SqlType, SqlValue } from '../types/schema'
import type {
  AggregateExpr,
  ColumnExpr,
  JoinSpec,
  PredicateGroup,
  QuerySpec,
  SelectItem,
  ValueExpr,
} from '../types/query'
import type {
  EvaluationSummary,
  FinalColumn,
  GroupTrace,
  LineageEntry,
  QueryTrace,
  StageCell,
  StageColumn,
  StageRow,
  TraceStage,
} from '../types/trace'
import { getTableSchema, primaryKeyOf } from '../data/schema'
import { EngineError, fieldKey, type FieldMeta, type GroupContext, type WorkingRow } from './model'
import {
  evaluatePredicateGroup,
  evaluateValue,
  predicateResultSummary,
  resolveField,
  type EvalEnv,
} from './evaluator'
import { computeAggregate } from './aggregates'
import {
  compareForSort,
  formatCellValue,
  formatLiteral,
  rowValuesKey,
  truthFromValue,
  type Truth,
} from './values'
import {
  generateSql,
  renderColumnRef,
  renderPredicateGroup,
  renderValueExpr,
  selectItemLabel,
} from './sqlGenerator'
import {
  explainDistinct,
  explainFrom,
  explainGroup,
  explainHaving,
  explainJoin,
  explainLimit,
  explainOrder,
  explainSelect,
  explainWhere,
} from './reasoning'

export interface PipelineOptions {
  sqlOverride?: string
  lineRangesOverride?: Partial<Record<'from' | 'where' | 'group' | 'having' | 'select' | 'distinct' | 'order' | 'limit', { start: number; end: number }>>
  joinLineRangesOverride?: Array<{ start: number; end: number }>
}

interface ProjectedRow {
  base: WorkingRow
  values: SqlValue[]
  byLabel: Map<string, SqlValue>
  cells: StageCell[]
  display: StageRow
}

function cloneHistory(row: WorkingRow): StageRow['history'] {
  return row.history.map((event) => ({ ...event }))
}

function makeEvent(
  stageId: string,
  stageKind: StageRow['history'][number]['stageKind'],
  title: string,
  outcome: StageRow['history'][number]['outcome'],
  detail: string,
) {
  return { stageId, stageKind, title, outcome, detail }
}

function appendHistory(row: WorkingRow, event: ReturnType<typeof makeEvent>) {
  row.history = [...row.history, event]
}

function fieldsToStageColumns(fields: FieldMeta[]): StageColumn[] {
  return fields.map((field) => ({
    key: field.key,
    label: field.column.name,
    table: field.alias,
    type: field.column.type,
    primaryKey: field.column.primaryKey,
    foreignKey: Boolean(field.column.references),
    expression: `${field.alias}.${field.column.name}`,
  }))
}

function rowToCells(row: WorkingRow, fields: FieldMeta[]): StageCell[] {
  return fields.map((field) => ({
    key: field.key,
    label: field.column.name,
    value: row.values[field.key] ?? null,
    table: field.alias,
    type: field.column.type,
    primaryKey: field.column.primaryKey,
    foreignKey: Boolean(field.column.references),
    expression: `${field.alias}.${field.column.name}`,
  }))
}

function makeLineage(dataset: Dataset, table: string, alias: string, row: Record<string, SqlValue>, index: number): LineageEntry {
  const pk = primaryKeyOf(table)
  return {
    table,
    alias,
    primaryKey: row[pk] ?? index,
    row: { ...row },
  }
}

function describeSample(cells: StageCell[]): string {
  const preferred = ['name', 'title', 'reviewer', 'channel', 'genre', 'comment']
  const chosen = cells.find((cell) => preferred.includes(cell.label) && cell.value !== null) ?? cells.find((cell) => cell.value !== null)
  if (!chosen) return ''
  return `${chosen.label} = ${formatCellValue(chosen.value)}`
}

function mergeLineage(rows: WorkingRow[]): LineageEntry[] {
  const result: LineageEntry[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    for (const entry of row.lineage) {
      const key = `${entry.table}:${entry.alias}:${String(entry.primaryKey)}`
      if (!seen.has(key)) {
        seen.add(key)
        result.push(entry)
      }
    }
  }
  return result
}

function expressionIsAggregate(expr: ValueExpr): expr is AggregateExpr {
  return expr.kind === 'aggregate'
}

function collectAggregates(spec: QuerySpec): AggregateExpr[] {
  const found: AggregateExpr[] = []
  for (const item of spec.select) {
    if (expressionIsAggregate(item.expr)) found.push(item.expr)
  }
  if (spec.having) {
    for (const predicate of spec.having.items) {
      if (expressionIsAggregate(predicate.left)) found.push(predicate.left)
      if (predicate.right && expressionIsAggregate(predicate.right)) found.push(predicate.right)
      if (predicate.betweenHigh && expressionIsAggregate(predicate.betweenHigh)) found.push(predicate.betweenHigh)
    }
  }
  return found
}

function selectExprType(expr: ValueExpr, fields: FieldMeta[]): SqlType | undefined {
  if (expr.kind === 'column') {
    try {
      return resolveField(expr, fields).column.type
    } catch {
      return undefined
    }
  }
  if (expr.kind === 'literal') {
    return expr.value === null ? undefined : typeof expr.value === 'number' ? 'REAL' : 'TEXT'
  }
  if (expr.fn === 'COUNT') return 'INTEGER'
  if (expr.fn === 'AVG' || expr.fn === 'SUM') return 'REAL'
  if (expr.column !== '*') {
    try {
      return resolveField({ kind: 'column', table: expr.table ?? '', column: expr.column }, fields).column.type
    } catch {
      return undefined
    }
  }
  return undefined
}

function stageColumnForSelect(item: SelectItem, index: number, fields: FieldMeta[]): StageColumn {
  return {
    key: `out:${item.id}`,
    label: selectItemLabel(item),
    type: selectExprType(item.expr, fields),
    expression: renderValueExpr(item.expr),
  }
}

function makeProjectedCells(values: SqlValue[], columns: StageColumn[]): StageCell[] {
  return columns.map((column, index) => ({
    key: column.key,
    label: column.label,
    value: values[index] ?? null,
    type: column.type,
    expression: column.expression,
  }))
}

function evaluationSummaryFromGroup(
  result: ReturnType<typeof evaluatePredicateGroup>,
): EvaluationSummary {
  const summary = predicateResultSummary(result)
  return {
    expression: summary.expression,
    actualExpression: summary.actualExpression,
    result: summary.result,
    truth: summary.truth,
    details: summary.details,
  }
}

function chooseRange(
  generated: ReturnType<typeof generateSql>,
  kind: 'from' | 'join' | 'where' | 'group' | 'having' | 'select' | 'distinct' | 'order' | 'limit',
  options?: PipelineOptions,
  joinIndex?: number,
): { start: number; end: number } {
  if (kind === 'join') {
    const joinOverride = options?.joinLineRangesOverride?.[joinIndex ?? 0]
    if (joinOverride) return joinOverride
    return generated.ranges.joins[joinIndex ?? 0] ?? { start: 1, end: 1 }
  }
  const override = options?.lineRangesOverride?.[kind]
  if (override) return override
  const generatedRange = generated.ranges[kind as Exclude<typeof kind, 'join'>]
  if (generatedRange && !Array.isArray(generatedRange)) return generatedRange
  return { start: 1, end: 1 }
}

function buildStageBase(args: {
  id: string
  kind: TraceStage['kind']
  opLabel: string
  title: string
  question: string
  sqlFragment: string
  range: { start: number; end: number }
  columns: StageColumn[]
  rows: StageRow[]
  summary: TraceStage['summary']
  explanation: TraceStage['explanation']
  groups?: GroupTrace[]
  meta?: TraceStage['meta']
  warnings?: string[]
}): TraceStage {
  return {
    id: args.id,
    kind: args.kind,
    opLabel: args.opLabel,
    title: args.title,
    question: args.question,
    sqlFragment: args.sqlFragment,
    sqlLineStart: args.range.start,
    sqlLineEnd: args.range.end,
    columns: args.columns,
    rows: args.rows,
    groups: args.groups,
    summary: args.summary,
    explanation: args.explanation,
    meta: args.meta,
    warnings: args.warnings,
  }
}

/* -------------------------------------------------------------------------- */
/* Main pipeline                                                              */
/* -------------------------------------------------------------------------- */

export function runPipeline(dataset: Dataset, spec: QuerySpec, options: PipelineOptions = {}): QueryTrace {
  const generated = generateSql(spec)
  const sql = options.sqlOverride ?? generated.sql
  const sqlLines = sql.split('\n')
  const stages: TraceStage[] = []
  const warnings: string[] = []
  const engineNotes: string[] = [
    'Displayed sequence is SQL’s logical processing order: FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT.',
    'SQLite may choose a different physical execution plan. This tool visualizes relational semantics, not storage-engine internals.',
  ]

  if (!spec.from) {
    return {
      spec,
      sql,
      sqlLines,
      stages: [],
      finalColumns: [],
      finalRows: [],
      finalStageRows: [],
      warnings,
      engineNotes,
    }
  }

  const fromTable = dataset.tables[spec.from.table]
  const fromSchema = getTableSchema(spec.from.table)
  if (!fromTable || !fromSchema) {
    throw new EngineError(`Table "${spec.from.table}" is not loaded in this dataset.`)
  }

  // Fields and source rows ---------------------------------------------------
  let fields: FieldMeta[] = fromSchema.columns.map((column) => ({
    key: fieldKey(spec.from!.alias, column.name),
    table: spec.from!.table,
    alias: spec.from!.alias,
    column,
  }))

  let rows: WorkingRow[] = fromTable.rows.map((sourceRow, index) => ({
    id: `${spec.from!.alias}#${index}`,
    values: Object.fromEntries(fields.map((field) => [field.key, sourceRow[field.column.name] ?? null])),
    lineage: [makeLineage(dataset, spec.from!.table, spec.from!.alias, sourceRow, index)],
    history: [],
  }))

  const primaryKey = primaryKeyOf(spec.from.table)
  stages.push(
    buildStageBase({
      id: 'from',
      kind: 'from',
      opLabel: 'FROM',
      title: `FROM ${spec.from.table}`,
      question: 'Where should we get the data from?',
      sqlFragment: `FROM ${spec.from.table}${spec.from.alias !== spec.from.table ? ` AS ${spec.from.alias}` : ''}`,
      range: chooseRange(generated, 'from', options),
      columns: fieldsToStageColumns(fields),
      rows: rows.map((row) =>
        ({
          id: `from:${row.id}`,
          cells: rowToCells(row, fields),
          status: 'kept',
          lineage: row.lineage,
          history: [],
        }) satisfies StageRow,
      ),
      summary: { input: rows.length, output: rows.length, removed: 0, detail: `${rows.length} source rows` },
      explanation: explainFrom({
        table: spec.from.table,
        rowCount: rows.length,
        columnCount: fromSchema.columns.length,
        pk: primaryKey,
        hasFk: fromSchema.columns.some((c) => c.references),
      }),
      meta: {},
    }),
  )

  // JOINs -------------------------------------------------------------------
  spec.joins.forEach((join, joinIndex) => {
    const rightTable = dataset.tables[join.table]
    const rightSchema = getTableSchema(join.table)
    if (!rightTable || !rightSchema) {
      throw new EngineError(`Table "${join.table}" is not loaded in this dataset.`)
    }
    if (fields.some((field) => field.alias === join.alias)) {
      throw new EngineError(`The alias "${join.alias}" is already in use. Give the joined table a unique alias.`)
    }

    const newFields: FieldMeta[] = rightSchema.columns.map((column) => ({
      key: fieldKey(join.alias, column.name),
      table: join.table,
      alias: join.alias,
      column,
    }))
    const combinedFields = [...fields, ...newFields]
    const leftRowCount = rows.length
    const rightRowCount = rightTable.rows.length
    const matchedRight = new Set<number>()
    const resultRows: WorkingRow[] = []
    let pairsTested = 0
    let matchedPairs = 0

    const leftTableLabel = spec.from!.alias

    const nullExtendRight = (left: WorkingRow): Record<string, SqlValue> => {
      const values = { ...left.values }
      for (const field of newFields) values[field.key] = null
      return values
    }

    const nullExtendLeft = (rightRow: Record<string, SqlValue>): Record<string, SqlValue> => {
      const values: Record<string, SqlValue> = {}
      for (const field of fields) values[field.key] = null
      for (const field of newFields) values[field.key] = rightRow[field.column.name] ?? null
      return values
    }

    for (let leftIndex = 0; leftIndex < rows.length; leftIndex++) {
      const left = rows[leftIndex]
      const rightMatches: Array<{ right: WorkingRow; rightIndex: number }> = []

      for (let rightIndex = 0; rightIndex < rightTable.rows.length; rightIndex++) {
        pairsTested++
        const rightSource = rightTable.rows[rightIndex]
        const candidateValues = { ...left.values }
        for (const field of newFields) candidateValues[field.key] = rightSource[field.column.name] ?? null
        const candidate: WorkingRow = {
          id: `${left.id}+${join.alias}#${rightIndex}`,
          values: candidateValues,
          lineage: [],
          history: [],
        }

        let matches = true
        if (join.type !== 'CROSS' && join.on) {
          const env: EvalEnv = { fields: combinedFields, row: candidate }
          const evaluation = evaluatePredicateGroup(join.on, env)
          matches = evaluation.truth === true
        }

        if (matches) {
          matchedRight.add(rightIndex)
          matchedPairs++
          const rightLineage = makeLineage(dataset, join.table, join.alias, rightSource, rightIndex)
          rightMatches.push({
            right: {
              id: candidate.id,
              values: candidateValues,
              lineage: [...left.lineage, rightLineage],
              history: [],
            },
            rightIndex,
          })
        }
      }

      if (rightMatches.length > 0) {
        for (const match of rightMatches) {
          const history = [
            ...cloneHistory(left),
            makeEvent(
              `join-${join.id}`,
              'join',
              `${join.type} JOIN ${join.table}`,
              'matched',
              `Matched ${join.alias} row ${match.rightIndex + 1} using ON ${renderPredicateGroup(join.on) || 'TRUE'}`,
            ),
          ]
          resultRows.push({
            ...match.right,
            history,
          })
        }
      } else if (join.type === 'LEFT' || join.type === 'FULL') {
        const values = nullExtendRight(left)
        const history = [
          ...cloneHistory(left),
          makeEvent(
            `join-${join.id}`,
            'join',
            `${join.type} JOIN ${join.table}`,
            'padded',
            `No TRUE match in ${join.table}; right-side columns padded with NULL`,
          ),
        ]
        resultRows.push({
          id: `${left.id}+${join.alias}#null`,
          values,
          lineage: [...left.lineage],
          history,
        })
      }
    }

    if (join.type === 'RIGHT' || join.type === 'FULL') {
      rightTable.rows.forEach((rightSource, rightIndex) => {
        if (matchedRight.has(rightIndex)) return
        const values = nullExtendLeft(rightSource)
        const history = [
          makeEvent(
            `join-${join.id}`,
            'join',
            `${join.type} JOIN ${join.table}`,
            'padded',
            `No TRUE match in ${leftTableLabel}; left-side columns padded with NULL`,
          ),
        ]
        resultRows.push({
          id: `${leftTableLabel}#null+${join.alias}#${rightIndex}`,
          values,
          lineage: [makeLineage(dataset, join.table, join.alias, rightSource, rightIndex)],
          history,
        })
      })
    }

    const joinStageRows: StageRow[] = resultRows.map((row, index) => {
      const isPadded = row.history[row.history.length - 1]?.outcome === 'padded'
      let evaluation: EvaluationSummary | undefined
      if (!isPadded && join.on && join.type !== 'CROSS') {
        const env: EvalEnv = { fields: combinedFields, row }
        const result = evaluatePredicateGroup(join.on, env)
        evaluation = evaluationSummaryFromGroup(result)
      }
      return {
        id: `join:${joinIndex}:${index}`,
        cells: rowToCells(row, combinedFields),
        status: isPadded ? 'null-extended' : join.type === 'INNER' ? 'kept' : 'matched',
        note: isPadded
          ? 'No matching row — NULLs were generated by the outer join.'
          : join.type === 'CROSS'
            ? 'Cartesian pair: every left row combined with every right row.'
            : 'ON evaluated to TRUE for this pair.',
        evaluation,
        lineage: row.lineage,
        history: row.history.map((event) => ({ ...event })),
      }
    })

    const nullExtended = joinStageRows.filter((row) => row.status === 'null-extended').length
    const onExpression = renderPredicateGroup(join.on) || 'TRUE'
    stages.push(
      buildStageBase({
        id: `join-${join.id}`,
        kind: 'join',
        opLabel: 'JOIN',
        title: `${join.type === 'CROSS' ? 'CROSS' : join.type} JOIN ${join.table}`,
        question: 'How should these tables be connected?',
        sqlFragment:
          join.type === 'CROSS'
            ? `CROSS JOIN ${join.table}`
            : `${join.type === 'FULL' ? 'FULL OUTER' : join.type} JOIN ${join.table} ON ${onExpression}`,
        range: chooseRange(generated, 'join', options, joinIndex),
        columns: fieldsToStageColumns(combinedFields),
        rows: joinStageRows,
        summary: {
          input: leftRowCount,
          output: resultRows.length,
          removed: 0,
          detail: `${pairsTested} candidate pairs tested`,
        },
        explanation: explainJoin({
          type: join.type,
          leftTable: spec.from!.table,
          rightTable: join.table,
          leftRows: leftRowCount,
          rightRows: rightRowCount,
          pairsTested,
          matchedPairs,
          outputRows: resultRows.length,
          nullExtended,
          onExpression,
          sampleMatch: matchedPairs > 0 ? 'The first matching pair is highlighted in the canvas.' : undefined,
          sampleUnmatched: nullExtended > 0 ? 'Unmatched rows are shown with NULL-extended fields.' : undefined,
        }),
        meta: {
          joinType: join.type,
          joinTable: join.table,
          joinAlias: join.alias,
          pairsTested,
          matchedPairs,
          nullExtended,
        },
      }),
    )

    fields = combinedFields
    rows = resultRows
  })

  // WHERE -------------------------------------------------------------------
  if (spec.where && spec.where.items.length > 0) {
    const stageId = 'where'
    const inputRows = rows
    const whereRows: StageRow[] = []
    const survivors: WorkingRow[] = []
    let trueCount = 0
    let falseCount = 0
    let unknownCount = 0
    let sampleRejected = ''

    for (const row of inputRows) {
      const env: EvalEnv = { fields, row }
      const result = evaluatePredicateGroup(spec.where, env)
      const summary = evaluationSummaryFromGroup(result)
      const isKept = result.truth === true
      if (isKept) trueCount++
      else if (result.truth === false) falseCount++
      else unknownCount++

      const cells = rowToCells(row, fields)
      const history = [
        ...cloneHistory(row),
        makeEvent(
          stageId,
          'where',
          'WHERE',
          isKept ? 'kept' : 'rejected',
          `${summary.expression} → ${summary.result}${result.truth === null ? ' (NULL makes the comparison UNKNOWN)' : ''}`,
        ),
      ]
      const stageRow: StageRow = {
        id: `where:${row.id}`,
        cells,
        status: isKept ? 'kept' : 'rejected',
        note:
          result.truth === true
            ? 'Condition is TRUE: row continues.'
            : result.truth === false
              ? 'Condition is FALSE: row is removed.'
              : 'Condition is UNKNOWN because it involves NULL: WHERE removes this row too.',
        evaluation: summary,
        lineage: row.lineage,
        history,
      }
      whereRows.push(stageRow)

      if (isKept) {
        const survivor: WorkingRow = {
          ...row,
          history: [
            ...cloneHistory(row),
            makeEvent(stageId, 'where', 'WHERE', 'kept', `${summary.actualExpression} → TRUE`),
          ],
        }
        survivors.push(survivor)
      } else if (!sampleRejected) {
        sampleRejected = `${describeSample(cells)} evaluated ${summary.actualExpression} → ${summary.result}`
      }
    }

    stages.push(
      buildStageBase({
        id: stageId,
        kind: 'where',
        opLabel: 'WHERE',
        title: 'Filter individual rows',
        question: 'Which individual rows do we want?',
        sqlFragment: `WHERE ${renderPredicateGroup(spec.where)}`,
        range: chooseRange(generated, 'where', options),
        columns: fieldsToStageColumns(fields),
        rows: whereRows,
        summary: {
          input: inputRows.length,
          output: survivors.length,
          removed: inputRows.length - survivors.length,
          detail: `${trueCount} TRUE · ${falseCount} FALSE · ${unknownCount} UNKNOWN`,
        },
        explanation: explainWhere({
          expression: renderPredicateGroup(spec.where),
          inputRows: inputRows.length,
          kept: survivors.length,
          rejected: falseCount,
          unknown: unknownCount,
          sampleRejected,
        }),
        meta: {},
      }),
    )

    rows = survivors
  }

  // GROUP BY ----------------------------------------------------------------
  const aggregates = collectAggregates(spec)
  const groupByColumns: ColumnExpr[] = spec.groupBy
  const needsGrouping = groupByColumns.length > 0 || aggregates.length > 0
  let isGrouped = false

  if (needsGrouping) {
    isGrouped = true
    const implicit = groupByColumns.length === 0
    const resolvedGroupFields = groupByColumns.map((column) => resolveField(column, fields))
    const groupsMap = new Map<string, { keyValues: SqlValue[]; members: WorkingRow[] }>()
    let groupIndex = 0

    if (!implicit) {
      for (const row of rows) {
        const keyValues = resolvedGroupFields.map((field) => row.values[field.key] ?? null)
        const key = rowValuesKey(keyValues)
        let group = groupsMap.get(key)
        if (!group) {
          group = { keyValues, members: [] }
          groupsMap.set(key, group)
        }
        group.members.push(row)
      }
    } else if (rows.length > 0) {
      groupsMap.set('all', { keyValues: [], members: rows })
    } else {
      // Aggregates over an empty relation still produce one implicit group row.
      groupsMap.set('all', { keyValues: [], members: [] })
    }

    const groups: GroupContext[] = []
    for (const [, value] of groupsMap) {
      groups.push({
        id: `g${groups.length}`,
        keyValues: value.keyValues,
        members: value.members,
      })
    }

    const groupById = new Map<string, GroupTrace>()
    const groupedRows: WorkingRow[] = []
    const groupStageRows: StageRow[] = []
    const groupSamples: Array<{ key: string; count: number }> = []

    const keyLabel = (ctx: GroupContext): string => {
      if (implicit) return 'all rows'
      return resolvedGroupFields
        .map((field, index) => `${field.column.name} = ${formatCellValue(ctx.keyValues[index] ?? null)}`)
        .join(', ')
    }

    groups.forEach((ctx) => {
      const display = keyLabel(ctx)
      const representative =
        ctx.members[0] ??
        ({
          id: `group:${ctx.id}:empty`,
          values: Object.fromEntries(fields.map((field) => [field.key, null])),
          lineage: [],
          history: [],
        } satisfies WorkingRow)

      const mergedLineage = mergeLineage(ctx.members)
      const memberRows: StageRow[] = ctx.members.map((member, memberIndex) => ({
        id: `group-member:${ctx.id}:${memberIndex}`,
        cells: rowToCells(member, fields),
        status: 'kept',
        note: memberIndex === 0 ? `Belongs to group ${display}.` : `Shares the same grouping key as the first row in this group.`,
        lineage: member.lineage,
        history: cloneHistory(member),
        groupId: ctx.id,
      }))

      const groupWorking: WorkingRow = {
        id: `group:${ctx.id}`,
        values: { ...representative.values },
        lineage: mergedLineage,
        history: [],
        group: ctx,
      }

      const why =
        ctx.members.length === 0
          ? 'Empty implicit group created because an aggregate over zero rows still returns one row.'
          : implicit
            ? `No GROUP BY was supplied, so all ${ctx.members.length} rows are one group.`
            : `All ${ctx.members.length} row${ctx.members.length === 1 ? '' : 's'} share the grouping key ${display}.`

      appendHistory(
        groupWorking,
        makeEvent(
          'group',
          'group',
          'GROUP BY',
          'grouped',
          implicit ? `All ${ctx.members.length} rows collapsed into one implicit group` : `Assigned to group ${display} (${ctx.members.length} rows)`,
        ),
      )

      groupById.set(ctx.id, {
        id: ctx.id,
        keyValues: ctx.keyValues,
        keyDisplay: display,
        rows: memberRows,
        count: ctx.members.length,
        status: 'kept',
        note: why,
      })

      groupSamples.push({ key: display, count: ctx.members.length })
      groupStageRows.push(
        ...memberRows.map((row) => ({ ...row, id: `${row.id}` })),
      )
      groupedRows.push(groupWorking)
      groupIndex++
    })

    const groupColumns = fieldsToStageColumns(resolvedGroupFields)
    const aggregateLabels = aggregates.map((a) => `${a.fn}(${a.column === '*' ? '*' : a.column})`)
    stages.push(
      buildStageBase({
        id: 'group',
        kind: 'group',
        opLabel: 'GROUP BY',
        title: implicit ? 'Implicit group (no GROUP BY)' : `GROUP BY ${groupByColumns.map(renderColumnRef).join(', ')}`,
        question: 'Based on which column should we create groups?',
        sqlFragment: implicit ? '-- implicit group: aggregates over all rows' : `GROUP BY ${groupByColumns.map(renderColumnRef).join(', ')}`,
        range: chooseRange(generated, 'group', options),
        columns: groupColumns,
        rows: groupStageRows,
        groups: Array.from(groupById.values()),
        summary: {
          input: rows.length,
          output: groups.length,
          removed: Math.max(0, rows.length - groups.length),
          detail: implicit ? '1 implicit group' : `${groups.length} groups from ${rows.length} rows`,
        },
        explanation: explainGroup({
          groupBy: groupByColumns.map((column) => renderColumnRef(column)),
          implicit,
          inputRows: rows.length,
          groupCount: groups.length,
          aggregateLabels,
          groupSamples,
        }),
        meta: {
          implicitGroup: implicit,
          groupColumns: groupByColumns.map((column) => renderColumnRef(column)),
          aggregateLabels,
        },
        warnings:
          implicit && rows.length === 0
            ? ['The source is empty. COUNT returns 0, while SUM, AVG, MIN, and MAX return NULL.']
            : undefined,
      }),
    )

    rows = groupedRows
  }

  // Validate grouped projection semantics -----------------------------------
  if (isGrouped) {
    const groupFieldKeys = new Set(
      groupByColumns.map((column) => resolveField(column, fields).key),
    )
    for (const item of spec.select) {
      if (item.expr.kind === 'column') {
        const field = resolveField(item.expr, fields)
        if (!groupFieldKeys.has(field.key)) {
          throw new EngineError(
            `"${field.column.name}" is selected but is neither grouped nor aggregated. Add it to GROUP BY, wrap it in an aggregate, or remove it from SELECT.`,
          )
        }
      }
    }
    if (groupByColumns.length === 0) {
      for (const item of spec.select) {
        if (item.expr.kind === 'column') {
          throw new EngineError(
            'When a query uses aggregates without GROUP BY, every selected column must be an aggregate (or a constant). Add GROUP BY or aggregate the column.',
          )
        }
      }
    }
  }

  // HAVING ------------------------------------------------------------------
  if (spec.having && spec.having.items.length > 0) {
    if (!isGrouped) {
      throw new EngineError('HAVING filters groups, but this query has no grouping. Use WHERE for row filters or add GROUP BY.')
    }
    const havingGroups = rows
    const keptGroups: WorkingRow[] = []
    const havingRows: StageRow[] = []
    const newGroups: GroupTrace[] = []
    const aggregateLabels = collectAggregates(spec).map((a) => `${a.fn}(${a.column === '*' ? '*' : a.column})`)
    let rejected = 0
    let sampleRejected = ''

    for (const row of havingGroups) {
      const ctx = row.group
      const env: EvalEnv = { fields, row }
      const result = evaluatePredicateGroup(spec.having, env)
      const summary = evaluationSummaryFromGroup(result)
      const kept = result.truth === true
      if (!kept) rejected++

      const groupTrace = Array.from(new Set((row.lineage ?? []).map((l) => `${l.table}:${l.primaryKey}`)))
      const displayKey = ctx
        ? groupByColumns.length === 0
          ? 'all rows'
          : groupByColumns
              .map((column, index) => `${renderColumnRef(column)} = ${formatCellValue(ctx.keyValues[index] ?? null)}`)
              .join(', ')
        : 'group'

      const history = [
        ...cloneHistory(row),
        makeEvent(
          'having',
          'having',
          'HAVING',
          kept ? 'kept' : 'rejected',
          `${summary.actualExpression} → ${summary.result}`,
        ),
      ]

      const existing = ctx ? stages[stages.length - 1]?.groups?.find((group) => group.id === ctx.id) : undefined
      if (ctx) {
        newGroups.push({
          id: ctx.id,
          keyValues: ctx.keyValues,
          keyDisplay: displayKey,
          rows: existing?.rows ?? [],
          count: ctx.members.length,
          status: kept ? 'kept' : 'rejected',
          evaluation: summary,
          note: kept
            ? `Group survives: ${summary.actualExpression} → TRUE.`
            : `Group removed: ${summary.actualExpression} → ${summary.result}.`,
        })
      }

      havingRows.push({
        id: `having:${row.id}`,
        cells: rowToCells(row, fields),
        status: kept ? 'kept' : 'rejected',
        note: kept ? 'Group-level condition is TRUE.' : 'Group-level condition is not TRUE; the whole group is removed.',
        evaluation: summary,
        lineage: row.lineage,
        history,
      })

      if (kept) {
        const survivor: WorkingRow = {
          ...row,
          history: [
            ...cloneHistory(row),
            makeEvent('having', 'having', 'HAVING', 'kept', `${summary.actualExpression} → TRUE`),
          ],
        }
        keptGroups.push(survivor)
      } else if (!sampleRejected) {
        sampleRejected = `${displayKey} evaluated ${summary.actualExpression} → ${summary.result}`
      }

      void groupTrace
    }

    const havingColumns = groupByColumns.length > 0 ? fieldsToStageColumns(groupByColumns.map((column) => resolveField(column, fields))) : fieldsToStageColumns(fields)
    stages.push(
      buildStageBase({
        id: 'having',
        kind: 'having',
        opLabel: 'HAVING',
        title: 'Filter groups',
        question: 'Which groups should remain?',
        sqlFragment: `HAVING ${renderPredicateGroup(spec.having)}`,
        range: chooseRange(generated, 'having', options),
        columns: havingColumns,
        rows: havingRows,
        groups: newGroups,
        summary: {
          input: havingGroups.length,
          output: keptGroups.length,
          removed: rejected,
          detail: `${rejected} group${rejected === 1 ? '' : 's'} removed`,
        },
        explanation: explainHaving({
          expression: renderPredicateGroup(spec.having),
          inputGroups: havingGroups.length,
          kept: keptGroups.length,
          rejected,
          sampleRejected,
        }),
        meta: { aggregateLabels },
      }),
    )

    rows = keptGroups
  }

  if (spec.select.length === 0) {
    throw new EngineError('Choose at least one column or aggregate in SELECT before running the query.')
  }

  // SELECT ------------------------------------------------------------------
  const selectColumns = spec.select.map((item, index) => stageColumnForSelect(item, index, fields))
  const aggregateLabels = spec.select
    .filter((item) => item.expr.kind === 'aggregate')
    .map((item) => renderValueExpr(item.expr))
  const selectExpressions = spec.select.map((item) => ({
    label: selectItemLabel(item),
    expression: renderValueExpr(item.expr),
    aggregate: item.expr.kind === 'aggregate',
  }))

  const projectedRows: ProjectedRow[] = []
  const selectStageRows: StageRow[] = []

  rows.forEach((row, rowIndex) => {
    const env: EvalEnv = { fields, row }
    const values = spec.select.map((item) => evaluateValue(item.expr, env).value)
    const byLabel = new Map<string, SqlValue>()
    selectColumns.forEach((column, index) => {
      if (!byLabel.has(column.label)) byLabel.set(column.label, values[index])
    })
    const cells = makeProjectedCells(values, selectColumns)
    const preview = cells
      .slice(0, 3)
      .map((cell) => `${cell.label} = ${formatCellValue(cell.value)}`)
      .join('; ')
    const projectedEvent = makeEvent(
      'select',
      'select',
      'SELECT',
      'projected',
      `Evaluated ${spec.select.length} output expression${spec.select.length === 1 ? '' : 's'}: ${preview}${cells.length > 3 ? '…' : ''}`,
    )
    const base: WorkingRow = {
      ...row,
      history: [...cloneHistory(row), projectedEvent],
    }
    const display: StageRow = {
      id: `select:${row.id}:${rowIndex}`,
      cells,
      status: 'kept',
      note: aggregateLabels.length > 0 && row.group ? `Projected aggregates for a group of ${row.group.members.length} rows.` : 'Projected output row.',
      lineage: row.lineage,
      history: base.history.map((event) => ({ ...event })),
      groupId: row.group?.id,
    }
    selectStageRows.push(display)
    projectedRows.push({ base, values, byLabel, cells, display })
  })

  const groupedSelect = isGrouped
  stages.push(
    buildStageBase({
      id: 'select',
      kind: 'select',
      opLabel: 'SELECT',
      title: 'Project final columns',
      question: 'Which columns should appear in the final result?',
      sqlFragment: `SELECT ${spec.select
        .map((item) => `${renderValueExpr(item.expr)} AS ${selectItemLabel(item)}`)
        .join(', ')}`,
      range: chooseRange(generated, 'select', options),
      columns: selectColumns,
      rows: selectStageRows,
      summary: {
        input: rows.length,
        output: projectedRows.length,
        removed: 0,
        detail: `${selectColumns.length} output columns`,
      },
      explanation: explainSelect({
        inputRows: rows.length,
        outputRows: projectedRows.length,
        labels: selectColumns.map((column) => column.label),
        aggregateLabels,
        grouped: groupedSelect,
      }),
      meta: { aggregateLabels, selectExpressions },
    }),
  )

  // DISTINCT ----------------------------------------------------------------
  let afterDistinct = projectedRows
  if (spec.distinct) {
    const seen = new Map<string, ProjectedRow>()
    let removed = 0
    const duplicateGroups = new Map<string, number>()
    for (const projected of projectedRows) {
      const key = rowValuesKey(projected.values)
      duplicateGroups.set(key, (duplicateGroups.get(key) ?? 0) + 1)
    }
    const duplicateGroupCount = Array.from(duplicateGroups.values()).filter((count) => count > 1).length

    const distinctRows: StageRow[] = []
    const survivors: ProjectedRow[] = []

    projectedRows.forEach((projected, index) => {
      const key = rowValuesKey(projected.values)
      const first = seen.get(key)
      const cells = projected.cells
      if (!first) {
        seen.set(key, projected)
        survivors.push(projected)
        const history = [
          ...cloneHistory(projected.base),
          makeEvent('distinct', 'distinct', 'DISTINCT', 'kept', 'First occurrence of this projected value combination'),
        ]
        const display: StageRow = {
          id: `distinct:${index}`,
          cells,
          status: 'kept',
          note: 'First occurrence of this output combination.',
          lineage: projected.base.lineage,
          history: history.map((event) => ({ ...event })),
          groupId: projected.base.group?.id,
        }
        projected.display = display
        projected.base.history = history
        distinctRows.push(display)
      } else {
        removed++
        const duplicateIndex = projectedRows.indexOf(first)
        const history = [
          ...cloneHistory(projected.base),
          makeEvent(
            'distinct',
            'distinct',
            'DISTINCT',
            'rejected',
            `Duplicate of output row ${duplicateIndex + 1}: every projected value matches`,
          ),
        ]
        distinctRows.push({
          id: `distinct:${index}`,
          cells,
          status: 'duplicate',
          note: `Duplicate of output row ${duplicateIndex + 1}; DISTINCT removes this copy.`,
          lineage: projected.base.lineage,
          history: history.map((event) => ({ ...event })),
          groupId: projected.base.group?.id,
        })
      }
    })

    const sampleDup = distinctRows.find((row) => row.status === 'duplicate')
    stages.push(
      buildStageBase({
        id: 'distinct',
        kind: 'distinct',
        opLabel: 'DISTINCT',
        title: 'Remove duplicate output rows',
        question: 'Should duplicate result rows be removed?',
        sqlFragment: 'DISTINCT',
        range: chooseRange(generated, 'distinct', options),
        columns: selectColumns,
        rows: distinctRows,
        summary: {
          input: projectedRows.length,
          output: survivors.length,
          removed,
          detail: `${duplicateGroupCount} duplicated combination${duplicateGroupCount === 1 ? '' : 's'}`,
        },
        explanation: explainDistinct({
          inputRows: projectedRows.length,
          outputRows: survivors.length,
          removed,
          duplicateGroups: duplicateGroupCount,
          distinct: true,
          sampleDuplicate: sampleDup ? describeSample(sampleDup.cells) : undefined,
        }),
        meta: { distinctRemoved: removed },
      }),
    )
    afterDistinct = survivors
  }

  // ORDER BY ----------------------------------------------------------------
  let afterOrder = afterDistinct
  if (spec.orderBy.length > 0) {
    const decorated = afterDistinct.map((projected, index) => {
      const keys = spec.orderBy.map((item) => {
        if (item.expr.kind === 'alias') {
          if (!projected.byLabel.has(item.expr.name)) {
            throw new EngineError(
              `ORDER BY references "${item.expr.name}", but that alias is not in SELECT. Choose an output column or add it to SELECT.`,
            )
          }
          return projected.byLabel.get(item.expr.name) ?? null
        }
        const env: EvalEnv = { fields, row: projected.base, outputs: Object.fromEntries(projected.byLabel) }
        return evaluateValue(item.expr, env).value
      })
      return { projected, keys, index }
    })

    decorated.sort((a, b) => {
      for (let i = 0; i < spec.orderBy.length; i++) {
        const cmp = compareForSort(a.keys[i] ?? null, b.keys[i] ?? null, spec.orderBy[i].direction)
        if (cmp !== 0) return cmp
      }
      return a.index - b.index
    })

    const sortLabels = spec.orderBy.map((item, index) => {
      if (item.expr.kind === 'alias') return `${item.expr.name} ${item.direction}`
      return `${renderValueExpr(item.expr)} ${item.direction}`
    })

    const orderRows: StageRow[] = decorated.map((entry, rank) => {
      const history = [
        ...cloneHistory(entry.projected.base),
        makeEvent(
          'order',
          'order',
          'ORDER BY',
          'sorted',
          `Position ${rank + 1} by ${sortLabels.join(', ')}; keys = [${entry.keys.map(formatCellValue).join(', ')}]`,
        ),
      ]
      const display: StageRow = {
        id: `order:${entry.projected.base.id}`,
        cells: entry.projected.cells,
        status: 'kept',
        note: `Sorted position ${rank + 1}. Sort keys: ${entry.keys.map((key) => formatCellValue(key)).join(', ')}`,
        lineage: entry.projected.base.lineage,
        history,
        sortRank: rank + 1,
        originalIndex: entry.index,
        groupId: entry.projected.base.group?.id,
      }
      entry.projected.display = display
      entry.projected.base.history = history
      return display
    })

    stages.push(
      buildStageBase({
        id: 'order',
        kind: 'order',
        opLabel: 'ORDER BY',
        title: 'Arrange the result',
        question: 'How should we arrange the results?',
        sqlFragment: `ORDER BY ${sortLabels.join(', ')}`,
        range: chooseRange(generated, 'order', options),
        columns: selectColumns,
        rows: orderRows,
        summary: {
          input: afterDistinct.length,
          output: afterDistinct.length,
          removed: 0,
          detail: 'Ordering changes position, not membership',
        },
        explanation: explainOrder({
          expressions: sortLabels,
          rowCount: afterDistinct.length,
          sampleFirst: orderRows[0],
          sampleLast: orderRows[orderRows.length - 1],
        }),
        meta: {
          sortKeys: decorated.map((entry) => ({
            rowId: `order:${entry.projected.base.id}`,
            keys: entry.keys,
          })),
          sortLabels,
        },
      }),
    )
    afterOrder = decorated.map((entry) => entry.projected)
  }

  // LIMIT / OFFSET ----------------------------------------------------------
  let afterLimit = afterOrder
  if (spec.limit !== null || spec.offset !== null) {
    const offset = spec.offset ?? 0
    const limit = spec.limit
    const skipped = Math.min(offset, afterOrder.length)
    let limitRejected = 0
    const limitRows: StageRow[] = []
    const survivors: ProjectedRow[] = []

    afterOrder.forEach((projected, index) => {
      let status: StageRow['status'] = 'kept'
      let note = 'Row is returned.'
      let outcome: 'kept' | 'rejected' = 'kept'
      if (index < offset) {
        status = 'rejected'
        note = `Skipped by OFFSET ${offset} (position ${index + 1}).`
        outcome = 'rejected'
      } else if (limit !== null && index >= offset + limit) {
        status = 'rejected'
        note = `Beyond LIMIT ${limit}; this row is discarded.`
        outcome = 'rejected'
        limitRejected++
      } else {
        survivors.push(projected)
      }

      const history = [
        ...cloneHistory(projected.base),
        makeEvent('limit', 'limit', 'LIMIT / OFFSET', outcome, note),
      ]
      const display: StageRow = {
        id: `limit:${projected.base.id}`,
        cells: projected.cells,
        status,
        note,
        lineage: projected.base.lineage,
        history,
        originalIndex: index,
        groupId: projected.base.group?.id,
      }
      if (status === 'kept') {
        projected.display = display
        projected.base.history = history
      }
      limitRows.push(display)
    })

    stages.push(
      buildStageBase({
        id: 'limit',
        kind: 'limit',
        opLabel: 'LIMIT / OFFSET',
        title: 'Return a slice',
        question: 'How many rows should we return, and how many should we skip?',
        sqlFragment:
          spec.limit !== null
            ? `LIMIT ${spec.limit}${spec.offset ? ` OFFSET ${spec.offset}` : ''}`
            : `LIMIT -1 OFFSET ${spec.offset}`,
        range: chooseRange(generated, 'limit', options),
        columns: selectColumns,
        rows: limitRows,
        summary: {
          input: afterOrder.length,
          output: survivors.length,
          removed: afterOrder.length - survivors.length,
          detail: `${skipped} skipped · ${limitRejected} cut by limit`,
        },
        explanation: explainLimit({
          limit: spec.limit,
          offset: spec.offset,
          inputRows: afterOrder.length,
          skipped,
          kept: survivors.length,
          limitRejected,
        }),
        meta: { limit: spec.limit, offset: spec.offset },
      }),
    )
    afterLimit = survivors
  }

  if ((spec.limit !== null || spec.offset !== null) && spec.orderBy.length === 0) {
    warnings.push(
      'LIMIT/OFFSET without ORDER BY is order-dependent and ambiguous. Add ORDER BY for a deterministic slice.',
    )
  }

  const finalColumns: FinalColumn[] = selectColumns.map((column) => ({
    key: column.key,
    label: column.label,
    type: column.type,
    expression: column.expression,
  }))
  const finalRows = afterLimit.map((projected) => projected.values)
  const finalStageRows = afterLimit.map((projected) => projected.display)

  return {
    spec,
    sql,
    sqlLines,
    stages,
    finalColumns,
    finalRows,
    finalStageRows,
    warnings,
    engineNotes,
  }
}

import { Plus, Trash2 } from 'lucide-react'
import type { Predicate, PredicateGroup, ValueExpr } from '../../types/query'
import type { SqlType } from '../../types/schema'
import type { FieldOption } from '../../lib/specs'
import { Button, Input, Select, cn } from '../ui'
import {
  AGGREGATES,
  aggregateKey,
  autoAlias,
  exprLabel,
  fieldKey,
  findFieldOption,
  literalToInput,
  parseAggregateKey,
  parseLiteralInput,
  selectFieldGroups,
} from '../../lib/builder'

const FILTER_OPS = [
  '=',
  '!=',
  '>',
  '>=',
  '<',
  '<=',
  'LIKE',
  'NOT LIKE',
  'IN',
  'NOT IN',
  'BETWEEN',
  'NOT BETWEEN',
  'IS NULL',
  'IS NOT NULL',
] as const

function exprType(expr: ValueExpr, fields: FieldOption[]): SqlType {
  if (expr.kind === 'column') {
    return findFieldOption(fields, `${expr.table}.${expr.column}`)?.column.type ?? 'TEXT'
  }
  if (expr.kind === 'literal') {
    return typeof expr.value === 'number' ? 'REAL' : 'TEXT'
  }
  if (expr.fn === 'COUNT') return 'INTEGER'
  if (expr.fn === 'SUM' || expr.fn === 'AVG') return 'REAL'
  if (expr.column !== '*') {
    return findFieldOption(fields, `${expr.table ?? ''}.${expr.column}`)?.column.type ?? 'REAL'
  }
  return 'REAL'
}

function parseInList(raw: string, type: SqlType) {
  return raw
    .split(',')
    .map((part) => part.trim().replace(/^['"]|['"]$/g, ''))
    .filter((part, index, array) => part.length > 0 || array.length === 1)
    .map((part) => parseLiteralInput(part, type))
}

export function PredicateGroupEditor({
  group,
  fields,
  onChange,
  variant = 'filter',
  allowAggregates,
  makeItem,
  compact,
}: {
  group: PredicateGroup | null
  fields: FieldOption[]
  onChange: (next: PredicateGroup | null) => void
  variant?: 'filter' | 'join'
  allowAggregates?: boolean
  makeItem: () => Predicate
  compact?: boolean
}) {
  if (!group || group.items.length === 0) {
    return (
      <button
        type="button"
        onClick={() => onChange({ id: `group-${Date.now()}`, combinator: 'AND', items: [makeItem()] })}
        className="focus-ring flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-200 bg-slate-50/40 px-3 py-2.5 text-[11px] font-medium text-slate-500 transition-colors hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-600"
      >
        <Plus size={12} /> Add condition
      </button>
    )
  }

  const fieldGroups = selectFieldGroups(fields)
  const aggregateGroups = allowAggregates
    ? AGGREGATES.map((fn) => ({
        fn,
        options: [
          ...(fn === 'COUNT' ? [{ key: aggregateKey({ fn: 'COUNT', column: '*' }), label: 'COUNT(*)' }] : []),
          ...fields.map((field) => ({
            key: aggregateKey({ fn, table: field.alias, column: field.column.name }),
            label: `${fn}(${field.alias}.${field.column.name})`,
          })),
        ],
      }))
    : []

  const update = (predicate: Predicate) => {
    onChange({ ...group, items: group.items.map((item) => (item.id === predicate.id ? predicate : item)) })
  }

  return (
    <div className={cn('space-y-1.5', compact && 'space-y-1')}>
      {group.items.map((predicate, index) => {
        const leftType = exprType(predicate.left, fields)
        const isNullOp = predicate.op === 'IS NULL' || predicate.op === 'IS NOT NULL'
        const isListOp = predicate.op === 'IN' || predicate.op === 'NOT IN'
        const isBetween = predicate.op === 'BETWEEN' || predicate.op === 'NOT BETWEEN'
        const fieldSelectValue =
          predicate.left.kind === 'column'
            ? fieldKey(findFieldOption(fields, `${predicate.left.table}.${predicate.left.column}`) ?? fields[0])
            : predicate.left.kind === 'aggregate'
              ? aggregateKey(predicate.left)
              : ''

        return (
          <div
            key={predicate.id}
            className={cn(
              'relative rounded-lg border border-slate-200 bg-white p-1.5 shadow-sm',
              compact && 'p-1',
            )}
          >
            {index > 0 && (
              <div className="mb-1 flex items-center gap-1.5 pl-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...group, combinator: group.combinator === 'AND' ? 'OR' : 'AND' })
                  }
                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-500 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600"
                  title="Toggle AND / OR for this group"
                >
                  {group.combinator}
                </button>
                <div className="h-px flex-1 bg-slate-100" />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1">
              <Select
                className="max-w-[calc(100%-4.5rem)] flex-1 font-mono text-[11px]"
                value={fieldSelectValue}
                onChange={(event) => {
                  const value = event.target.value
                  const aggregate = parseAggregateKey(value)
                  const nextExpr: ValueExpr = aggregate
                    ? { kind: 'aggregate', ...aggregate }
                    : {
                        kind: 'column',
                        table: findFieldOption(fields, value)?.alias ?? '',
                        column: findFieldOption(fields, value)?.column.name ?? '',
                      }
                  update({ ...predicate, left: nextExpr })
                }}
              >
                {fieldGroups.map((groupOption) => (
                  <optgroup key={groupOption.alias} label={groupOption.alias}>
                    {groupOption.options.map((option) => (
                      <option key={fieldKey(option)} value={fieldKey(option)}>
                        {fieldKey(option)}
                      </option>
                    ))}
                  </optgroup>
                ))}
                {aggregateGroups.map((groupOption) => (
                  <optgroup key={groupOption.fn} label={`${groupOption.fn}(…)`}>
                    {groupOption.options.map((option) => (
                      <option key={option.key} value={option.key}>
                        {option.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
              <Select
                className="w-[5.6rem] shrink-0 text-[10px]"
                value={predicate.op}
                onChange={(event) => {
                  const op = event.target.value as Predicate['op']
                  const isNull = op === 'IS NULL' || op === 'IS NOT NULL'
                  const listOp = op === 'IN' || op === 'NOT IN'
                  const betweenOp = op === 'BETWEEN' || op === 'NOT BETWEEN'
                  const right = predicate.right
                  const next: Predicate = { ...predicate, op }
                  if (isNull) {
                    delete next.right
                    delete next.values
                    delete next.betweenHigh
                  } else if (listOp) {
                    const sample = right && right.kind === 'literal' ? right.value : 0
                    next.values = predicate.values ?? [sample]
                    delete next.right
                    delete next.betweenHigh
                  } else if (betweenOp) {
                    const low = right && right.kind === 'literal' ? right.value : 0
                    const high =
                      predicate.betweenHigh && predicate.betweenHigh.kind === 'literal'
                        ? predicate.betweenHigh.value
                        : 10
                    next.right = { kind: 'literal', value: low }
                    next.betweenHigh = { kind: 'literal', value: high }
                    delete next.values
                  } else {
                    if (!next.right) next.right = { kind: 'literal', value: leftType === 'TEXT' ? '' : 0 }
                    delete next.values
                    delete next.betweenHigh
                  }
                  update(next)
                }}
              >
                {(variant === 'join' ? (['=', '!='] as const) : FILTER_OPS).map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </Select>
              <div className="flex min-w-[3.5rem] flex-1 items-center justify-end gap-1">
                {!isNullOp && variant === 'join' && predicate.right?.kind === 'column' && (
                  <Select
                    className="w-full font-mono text-[10px]"
                    value={`${predicate.right.table}.${predicate.right.column}`}
                    onChange={(event) => {
                      const option = findFieldOption(fields, event.target.value)
                      if (!option) return
                      update({
                        ...predicate,
                        right: { kind: 'column', table: option.alias, column: option.column.name },
                      })
                    }}
                  >
                    {fieldGroups.map((fieldGroup) => (
                      <optgroup key={fieldGroup.alias} label={fieldGroup.alias}>
                        {fieldGroup.options.map((option) => (
                          <option key={fieldKey(option)} value={fieldKey(option)}>
                            {fieldKey(option)}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </Select>
                )}
                {!isNullOp && variant !== 'join' && predicate.right?.kind === 'literal' && !isListOp && !isBetween && (
                  <Input
                    className="w-full font-mono text-[11px]"
                    value={literalToInput(predicate.right.value)}
                    placeholder={predicate.op.includes('LIKE') ? '%text%' : 'value'}
                    onChange={(event) =>
                      update({
                        ...predicate,
                        right: { kind: 'literal', value: parseLiteralInput(event.target.value, leftType, true) },
                      })
                    }
                  />
                )}
                {!isNullOp && variant !== 'join' && isListOp && (
                  <Input
                    className="w-full font-mono text-[11px]"
                    value={(predicate.values ?? []).map(literalToInput).join(', ')}
                    placeholder="A, B, C"
                    onChange={(event) =>
                      update({ ...predicate, values: parseInList(event.target.value, leftType) })
                    }
                  />
                )}
                {!isNullOp && variant !== 'join' && isBetween && predicate.right?.kind === 'literal' && (
                  <div className="flex w-full items-center gap-1">
                    <Input
                      className="w-full font-mono text-[11px]"
                      value={literalToInput(predicate.right.value)}
                      onChange={(event) =>
                        update({
                          ...predicate,
                          right: { kind: 'literal', value: parseLiteralInput(event.target.value, leftType, true) },
                        })
                      }
                    />
                    <span className="text-[9px] text-slate-400">and</span>
                    <Input
                      className="w-full font-mono text-[11px]"
                      value={
                        predicate.betweenHigh?.kind === 'literal'
                          ? literalToInput(predicate.betweenHigh.value)
                          : ''
                      }
                      onChange={(event) =>
                        update({
                          ...predicate,
                          betweenHigh: {
                            kind: 'literal',
                            value: parseLiteralInput(event.target.value, leftType, true),
                          },
                        })
                      }
                    />
                  </div>
                )}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0 text-slate-300 hover:text-rose-500"
                  onClick={() => {
                    const items = group.items.filter((item) => item.id !== predicate.id)
                    onChange(items.length > 0 ? { ...group, items } : null)
                  }}
                  title="Remove condition"
                >
                  <Trash2 size={12} />
                </Button>
              </div>
            </div>
            {!compact && (
              <div className="mt-0.5 px-0.5 font-mono text-[9px] text-slate-400">
                {exprLabel(predicate.left)} {predicate.op.toLowerCase()}
                {predicate.right ? ` ${exprLabel(predicate.right)}` : ''}
                {predicate.values ? ` (${predicate.values.map((value) => (value === null ? 'NULL' : String(value))).join(', ')})` : ''}
                {predicate.betweenHigh ? ` … ${exprLabel(predicate.betweenHigh)}` : ''}
              </div>
            )}
          </div>
        )
      })}
      <div className="flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="xs"
          className="text-blue-600 hover:bg-blue-50"
          onClick={() => onChange({ ...group, items: [...group.items, makeItem()] })}
        >
          <Plus size={11} /> Condition
        </Button>
        <Button
          variant="ghost"
          size="xs"
          className="text-slate-400 hover:text-rose-600"
          onClick={() => onChange(null)}
        >
          Clear all
        </Button>
      </div>
    </div>
  )
}

export function makeJoinPredicate(
  leftFields: FieldOption[],
  rightFields: FieldOption[],
): Predicate {
  const left = leftFields[0]
  const right = rightFields[0]
  if (!left && !right) {
    return { id: `pred-${Date.now()}`, left: { kind: 'literal', value: 1 }, op: '=', right: { kind: 'literal', value: 1 } }
  }
  return {
    id: `pred-${Date.now()}`,
    left: { kind: 'column', table: left.alias, column: left.column.name },
    op: '=',
    right: { kind: 'column', table: right.alias, column: right.column.name },
  }
}

export function defaultHavingPredicate(fields: FieldOption[]): Predicate {
  void fields
  return {
    id: `pred-${Date.now()}`,
    left: { kind: 'aggregate', fn: 'COUNT', column: '*' },
    op: '>',
    right: { kind: 'literal', value: 1 },
  }
}

export function defaultFilterPredicate(fields: FieldOption[]): Predicate {
  const field = fields[0]
  if (!field) {
    return { id: `pred-${Date.now()}`, left: { kind: 'literal', value: 1 }, op: '=', right: { kind: 'literal', value: 1 } }
  }
  return {
    id: `pred-${Date.now()}`,
    left: { kind: 'column', table: field.alias, column: field.column.name },
    op: field.column.type === 'TEXT' ? '=' : '>',
    right: { kind: 'literal', value: field.column.type === 'TEXT' ? '' : 0 },
  }
}

export { autoAlias }

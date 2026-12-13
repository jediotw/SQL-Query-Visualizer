import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { AggFn, SelectItem, ValueExpr } from '../../types/query'
import type { FieldOption } from '../../lib/specs'
import { Button, Input, Select, Tooltip } from '../ui'
import { AGGREGATES, autoAlias, exprLabel, fieldKey, makeSelectFromAggregate, makeSelectFromColumn, selectFieldGroups } from '../../lib/builder'

function ExpressionPicker({
  expr,
  fields,
  onChange,
}: {
  expr: ValueExpr
  fields: FieldOption[]
  onChange: (expr: ValueExpr) => void
}) {
  const groups = selectFieldGroups(fields)
  const mode = expr.kind

  const setMode = (next: string) => {
    if (next === 'column') {
      const first = fields[0]
      onChange(first ? { kind: 'column', table: first.alias, column: first.column.name } : { kind: 'literal', value: 0 })
    } else if (next === 'aggregate') {
      onChange({ kind: 'aggregate', fn: 'COUNT', column: '*' })
    } else {
      onChange({ kind: 'literal', value: 0 })
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-wrap gap-1">
      <Select className="w-[4.6rem] shrink-0 text-[10px]" value={mode} onChange={(event) => setMode(event.target.value)}>
        <option value="column">Column</option>
        <option value="aggregate">Aggregate</option>
        <option value="literal">Value</option>
      </Select>

      {expr.kind === 'column' && (
        <Select
          className="min-w-[6rem] flex-1 font-mono text-[10px]"
          value={`${expr.table}.${expr.column}`}
          onChange={(event) => {
            const option = fields.find((field) => fieldKey(field) === event.target.value)
            if (!option) return
            onChange({ kind: 'column', table: option.alias, column: option.column.name })
          }}
        >
          {groups.map((group) => (
            <optgroup key={group.alias} label={group.alias}>
              {group.options.map((option) => (
                <option key={fieldKey(option)} value={fieldKey(option)}>
                  {fieldKey(option)}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      )}

      {expr.kind === 'aggregate' && (
        <>
          <Select
            className="w-[4.8rem] shrink-0 text-[10px]"
            value={expr.fn}
            onChange={(event) => onChange({ ...expr, fn: event.target.value as AggFn })}
          >
            {AGGREGATES.map((fn) => (
              <option key={fn} value={fn}>
                {fn}
              </option>
            ))}
          </Select>
          <Select
            className="min-w-[5.5rem] flex-1 font-mono text-[10px]"
            value={expr.column === '*' ? '*' : `${expr.table ?? ''}.${expr.column}`}
            onChange={(event) => {
              const value = event.target.value
              if (value === '*') {
                onChange({ ...expr, table: undefined, column: '*' })
                return
              }
              const option = fields.find((field) => fieldKey(field) === value)
              if (!option) return
              onChange({ ...expr, table: option.alias, column: option.column.name })
            }}
          >
            {expr.fn === 'COUNT' && <option value="*">*</option>}
            {groups.map((group) => (
              <optgroup key={group.alias} label={group.alias}>
                {group.options.map((option) => (
                  <option key={fieldKey(option)} value={fieldKey(option)}>
                    {fieldKey(option)}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </>
      )}

      {expr.kind === 'literal' && (
        <Input
          className="min-w-[5rem] flex-1 font-mono text-[10px]"
          value={expr.value === null ? 'NULL' : String(expr.value)}
          onChange={(event) => {
            const raw = event.target.value
            const value = raw.trim().toUpperCase() === 'NULL' ? null : Number.isFinite(Number(raw)) && raw.trim() !== '' ? Number(raw) : raw
            onChange({ kind: 'literal', value })
          }}
        />
      )}
    </div>
  )
}

export function SelectEditor({
  items,
  fields,
  onChange,
}: {
  items: SelectItem[]
  fields: FieldOption[]
  onChange: (items: SelectItem[]) => void
}) {
  const selectedKeys = new Set(
    items
      .filter((item) => item.expr.kind === 'column')
      .map((item) => (item.expr.kind === 'column' ? `${item.expr.table}.${item.expr.column}` : '')),
  )

  const addColumn = () => {
    const option = fields.find((field) => !selectedKeys.has(fieldKey(field))) ?? fields[0]
    if (!option) return
    onChange([...items, makeSelectFromColumn(option)])
  }

  const updateItem = (id: string, next: SelectItem) => {
    onChange(items.map((item) => (item.id === id ? next : item)))
  }

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= items.length) return
    const next = [...items]
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }

  return (
    <div className="space-y-1.5">
      {items.length === 0 && (
        <div className="rounded-lg border border-dashed border-slate-200 bg-white/60 px-3 py-3 text-center text-[11px] text-slate-400">
          Choose at least one output column or aggregate.
        </div>
      )}
      {items.map((item, index) => (
        <div key={item.id} className="rounded-lg border border-slate-200 bg-white p-1.5 shadow-sm">
          <div className="flex items-start gap-1">
            <span className="mt-1.5 w-3 shrink-0 text-center font-mono text-[9px] text-slate-300">{index + 1}</span>
            <div className="min-w-0 flex-1">
              <ExpressionPicker
                expr={item.expr}
                fields={fields}
                onChange={(expr) => updateItem(item.id, { ...item, expr, alias: autoAlias(expr) })}
              />
              <div className="mt-1 flex items-center gap-1">
                <span className="shrink-0 font-mono text-[9px] text-slate-400">AS</span>
                <Input
                  className="h-6 flex-1 font-mono text-[10px]"
                  value={item.alias ?? ''}
                  placeholder={autoAlias(item.expr)}
                  onChange={(event) => updateItem(item.id, { ...item, alias: event.target.value })}
                />
                <div className="flex shrink-0 items-center">
                  <Tooltip label="Move up">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="h-6 w-5 text-slate-300"
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp size={10} />
                    </Button>
                  </Tooltip>
                  <Tooltip label="Move down">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="h-6 w-5 text-slate-300"
                      disabled={index === items.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown size={10} />
                    </Button>
                  </Tooltip>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="h-6 w-5 text-slate-300 hover:text-rose-500"
                    onClick={() => onChange(items.filter((entry) => entry.id !== item.id))}
                  >
                    <Trash2 size={11} />
                  </Button>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-0.5 truncate pl-4 font-mono text-[9px] text-slate-400">{exprLabel(item.expr)}</div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" size="xs" className="text-blue-600 hover:bg-blue-50" onClick={addColumn}>
          <Plus size={11} /> Column
        </Button>
        <Button
          variant="ghost"
          size="xs"
          className="text-blue-600 hover:bg-blue-50"
          onClick={() => onChange([...items, makeSelectFromAggregate('COUNT', '*')])}
        >
          <Plus size={11} /> COUNT(*)
        </Button>
        {items.length > 0 && (
          <Button variant="ghost" size="xs" className="ml-auto text-slate-400 hover:text-rose-600" onClick={() => onChange([])}>
            Clear
          </Button>
        )}
      </div>
    </div>
  )
}

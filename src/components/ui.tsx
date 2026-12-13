import { clsx as cn } from 'clsx'
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'

export { cn }

/* -------------------------------------------------------------------------- */
/* Buttons                                                                    */
/* -------------------------------------------------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle'
type ButtonSize = 'xs' | 'sm' | 'md' | 'icon' | 'icon-sm'

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-action text-white shadow-sm shadow-action/20 hover:bg-action-hover disabled:bg-action/40 disabled:shadow-none',
  secondary:
    'border border-line bg-panel text-ink shadow-card hover:border-line-strong hover:bg-panel-2 disabled:text-muted-2',
  ghost: 'text-muted hover:bg-panel-2 hover:text-ink-strong disabled:text-muted-2',
  danger: 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-50',
  subtle: 'bg-panel-2 text-ink hover:bg-panel-3 disabled:opacity-50',
}

const buttonSizes: Record<ButtonSize, string> = {
  xs: 'h-6 gap-1 rounded-md px-2 text-[11px] font-medium',
  sm: 'h-[30px] gap-1.5 rounded-lg px-2.5 text-xs font-medium',
  md: 'h-9 gap-2 rounded-lg px-3.5 text-sm font-medium',
  icon: 'h-9 w-9 rounded-lg',
  'icon-sm': 'h-7 w-7 rounded-md',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
}) {
  return (
    <button
      type="button"
      className={cn(
        'focus-ring inline-flex select-none items-center justify-center whitespace-nowrap transition-colors disabled:cursor-not-allowed',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

/* -------------------------------------------------------------------------- */
/* Form controls                                                              */
/* -------------------------------------------------------------------------- */

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'ui-select focus-ring h-8 min-w-0 rounded-lg border border-line bg-panel py-1 pl-2.5 pr-7 text-[12px] text-ink shadow-sm transition-colors hover:border-line-strong disabled:cursor-not-allowed disabled:bg-panel-2 disabled:text-muted-2',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  )
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'focus-ring h-8 min-w-0 rounded-lg border border-line bg-panel px-2.5 text-[12px] text-ink shadow-sm transition-colors placeholder:text-muted-2 hover:border-line-strong disabled:cursor-not-allowed disabled:bg-panel-2 disabled:text-muted-2',
        className,
      )}
      {...props}
    />
  )
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'focus-ring min-w-0 rounded-lg border border-line bg-panel px-2.5 py-2 text-[12px] text-ink shadow-sm transition-colors placeholder:text-muted-2',
        className,
      )}
      {...props}
    />
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  description?: string
  disabled?: boolean
}) {
  return (
    <div className={cn('flex items-start justify-between gap-3', disabled && 'opacity-50')}>
      <div className="min-w-0">
        <div className="text-[12px] font-medium text-ink">{label}</div>
        {description && <div className="mt-0.5 text-[11px] leading-4 text-muted">{description}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'focus-ring relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors',
          checked ? 'bg-action' : 'bg-line-strong',
          disabled && 'cursor-not-allowed',
        )}
      >
        <span
          className={cn(
            'knob absolute top-0.5 h-4 w-4 rounded-full shadow-sm transition-transform',
            checked ? 'translate-x-[18px]' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  )
}

export function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-3.5 w-3.5 rounded border-line-strong accent-indigo-600"
      />
      {label}
    </label>
  )
}

/* -------------------------------------------------------------------------- */
/* Badges & pills                                                             */
/* -------------------------------------------------------------------------- */

export type Tone = 'slate' | 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'teal'

const toneClasses: Record<Tone, string> = {
  slate: 'bg-panel-2 text-muted ring-line',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200/80',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200/80',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200/80',
  red: 'bg-rose-50 text-rose-700 ring-rose-200/80',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200/80',
  teal: 'bg-teal-50 text-teal-700 ring-teal-200/80',
}

const toneDot: Record<Tone, string> = {
  slate: 'bg-slate-400',
  blue: 'bg-blue-500',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-rose-500',
  violet: 'bg-violet-500',
  teal: 'bg-teal-500',
}

export function Badge({
  children,
  tone = 'slate',
  dot,
  className,
}: {
  children: ReactNode
  tone?: Tone
  dot?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset',
        toneClasses[tone],
        className,
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', toneDot[tone])} />}
      {children}
    </span>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-line bg-panel-2 px-1 py-0.5 font-mono text-[10px] font-medium text-muted">
      {children}
    </kbd>
  )
}

/* -------------------------------------------------------------------------- */
/* Layout                                                                     */
/* -------------------------------------------------------------------------- */

export function SectionLabel({
  children,
  right,
  className,
}: {
  children: ReactNode
  right?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex items-center justify-between gap-2', className)}>
      <div className="eyebrow">{children}</div>
      {right}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  compact,
}: {
  icon?: ReactNode
  title: string
  body?: string
  action?: ReactNode
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-panel-2/50 text-center',
        compact ? 'gap-1.5 px-4 py-6' : 'gap-2 px-6 py-10',
      )}
    >
      {icon && <div className="mb-1 text-muted-2">{icon}</div>}
      <div className="text-[13px] font-medium text-ink">{title}</div>
      {body && <div className="max-w-sm text-[11px] leading-5 text-muted-2">{body}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Tabs                                                                       */
/* -------------------------------------------------------------------------- */

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  full,
}: {
  value: T
  options: Array<{ value: T; label: ReactNode; badge?: ReactNode }>
  onChange: (next: T) => void
  size?: 'sm' | 'md'
  full?: boolean
}) {
  return (
    <div
      className={cn(
        'inline-flex items-center rounded-lg bg-panel-2 p-0.5',
        full ? 'flex w-full' : '',
      )}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className={cn(
              'focus-ring relative inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] font-medium transition-all',
              size === 'sm' ? 'h-6 px-2 text-[11px]' : 'h-7 px-3 text-xs',
              active
                ? 'bg-panel text-ink-strong shadow-sm ring-1 ring-line'
                : 'text-muted hover:text-ink-strong',
            )}
          >
            {option.label}
            {option.badge}
          </button>
        )
      })}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Modal                                                                      */
/* -------------------------------------------------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  width = 'max-w-3xl',
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: ReactNode
  width?: string
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={cn(
              'relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-float',
              width,
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold tracking-tight text-ink-strong">{title}</h2>
                {subtitle && <p className="mt-0.5 text-[12px] text-muted">{subtitle}</p>}
              </div>
              <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close">
                <X size={15} />
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
            {footer && <div className="border-t border-line bg-panel-2/60 px-5 py-3">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

/* -------------------------------------------------------------------------- */
/* Misc                                                                       */
/* -------------------------------------------------------------------------- */

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-line-strong border-t-action',
        className,
      )}
    />
  )
}

export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const wrapperRef = useRef<HTMLSpanElement>(null)
  const [alignment, setAlignment] = useState<'center' | 'start' | 'end'>('center')
  const [side, setSide] = useState<'top' | 'bottom'>('top')

  const updatePosition = () => {
    const wrapper = wrapperRef.current
    const content = wrapper?.querySelector<HTMLElement>('[data-tooltip-content]')
    if (!wrapper || !content) return

    const trigger = wrapper.getBoundingClientRect()
    const tooltip = content.getBoundingClientRect()
    const viewportWidth = document.documentElement.clientWidth
    const viewportHeight = document.documentElement.clientHeight
    const centeredLeft = trigger.left + (trigger.width - tooltip.width) / 2
    const margin = 8

    setAlignment(
      centeredLeft < margin ? 'start' : centeredLeft + tooltip.width > viewportWidth - margin ? 'end' : 'center',
    )

    const topSpace = trigger.top
    const bottomSpace = viewportHeight - trigger.bottom
    const fitsTop = topSpace >= tooltip.height + margin
    const fitsBottom = bottomSpace >= tooltip.height + margin
    setSide(fitsTop || (!fitsBottom && topSpace >= bottomSpace) ? 'top' : 'bottom')
  }

  const horizontalPosition =
    alignment === 'start'
      ? 'left-0 translate-x-0'
      : alignment === 'end'
        ? 'right-0 left-auto translate-x-0'
        : 'left-1/2 -translate-x-1/2'

  return (
    <span
      ref={wrapperRef}
      className="group relative inline-flex"
      onPointerEnter={updatePosition}
      onFocusCapture={updatePosition}
    >
      {children}
      <span
        data-tooltip-content
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute z-30 w-max rounded-md bg-ink-strong px-2 py-1 text-center text-[10px] font-medium text-panel opacity-0 shadow-lg invisible transition-opacity duration-100 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100',
          horizontalPosition,
          side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
        )}
        style={{ maxWidth: 'min(18rem, calc(100vw - 1rem))' }}
      >
        {label}
      </span>
    </span>
  )
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px bg-line', className)} />
}

import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  X,
  type LucideIcon,
} from 'lucide-react'
import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
} from 'react'

import { cn } from '../lib/cn'

/* ----------------------------------------------------------------------------
 * Buttons
 * ------------------------------------------------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle'
type ButtonSize = 'sm' | 'md' | 'lg'

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-v2-action text-v2-on-action shadow-v2-sm hover:brightness-110',
  secondary:
    'border border-v2-line bg-v2-card text-v2-ink hover:bg-v2-muted',
  ghost: 'text-v2-ink-2 hover:bg-v2-muted hover:text-v2-ink',
  danger: 'bg-v2-danger text-white hover:brightness-110',
  subtle: 'bg-v2-green-soft text-v2-green hover:brightness-95',
}

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3 text-xs',
  md: 'min-h-[44px] px-4 text-sm',
  lg: 'min-h-[48px] px-5 text-sm',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  fullWidth?: boolean
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold leading-none transition duration-150 ease-out active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-v2-action/40 focus-visible:ring-offset-2 focus-visible:ring-offset-v2-page disabled:pointer-events-none disabled:opacity-50',
        buttonVariants[variant],
        buttonSizes[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  )
}

/* ----------------------------------------------------------------------------
 * Surfaces
 * ------------------------------------------------------------------------- */

export function Card({
  className,
  interactive = false,
  ...props
}: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        'rounded-xl border border-v2-line bg-v2-card shadow-v2-sm',
        interactive &&
          'transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-v2-md',
        className,
      )}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex items-start justify-between gap-3 p-4 pb-0', className)} {...props} />
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('text-sm font-semibold text-v2-ink', className)} {...props} />
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('mt-1 text-xs text-v2-ink-2', className)} {...props} />
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex items-center gap-2 border-t border-v2-line p-4', className)} {...props} />
}

/* ----------------------------------------------------------------------------
 * Forms
 * ------------------------------------------------------------------------- */

export function Field({
  label,
  hint,
  error,
  htmlFor,
  className,
  children,
}: {
  label: string
  hint?: string
  error?: string | null
  htmlFor?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block space-y-1.5">
        <span className="block text-xs font-semibold text-v2-ink-2">{label}</span>
        {children}
      </label>
      {error ? (
        <span className="block text-xs font-medium text-v2-danger">{error}</span>
      ) : hint ? (
        <span className="block text-xs text-v2-ink-3">{hint}</span>
      ) : null}
    </div>
  )
}

export function Input({
  className,
  invalid = false,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <input
      className={cn(
        'h-11 w-full rounded-[10px] border border-v2-line bg-v2-card px-3 text-sm text-v2-ink placeholder:text-v2-ink-3 transition duration-150 focus:outline-none focus:ring-2',
        invalid
          ? 'border-v2-danger focus:border-v2-danger focus:ring-v2-danger/20'
          : 'focus:border-v2-action focus:ring-v2-action/20',
        className,
      )}
      {...props}
    />
  )
}

/* ----------------------------------------------------------------------------
 * Status
 * ------------------------------------------------------------------------- */

type BadgeTone = 'neutral' | 'navy' | 'success' | 'warning' | 'danger' | 'brass'

const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-v2-muted text-v2-ink-2',
  navy: 'bg-v2-action/10 text-v2-action',
  success: 'bg-v2-green-soft text-v2-green',
  warning: 'bg-v2-warning/10 text-v2-warning',
  danger: 'bg-v2-danger/10 text-v2-danger',
  brass: 'bg-v2-brass/10 text-v2-brass',
}

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold',
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

type StatusTone = 'ok' | 'warn' | 'error' | 'idle' | 'info'

const statusDots: Record<StatusTone, string> = {
  ok: 'bg-v2-green',
  warn: 'bg-v2-warning',
  error: 'bg-v2-danger',
  idle: 'bg-v2-ink-3',
  info: 'bg-v2-action',
}

export function StatusDot({
  tone = 'ok',
  className,
  children,
}: {
  tone?: StatusTone
  className?: string
  children: ReactNode
}) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium text-v2-ink-2', className)}>
      <span className={cn('h-2 w-2 rounded-full', statusDots[tone])} aria-hidden="true" />
      {children}
    </span>
  )
}

const avatarTones = [
  'bg-v2-navy text-v2-on-navy',
  'bg-v2-green text-white',
  'bg-v2-brass text-white',
  'bg-[#3E5C76] text-white',
  'bg-[#6B4F3B] text-white',
]

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '؟'
  const first = parts[0]?.charAt(0) ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1]?.charAt(0) ?? '' : ''
  return `${first}${last}`.toUpperCase()
}

export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const dimensions = {
    sm: 'h-8 w-8 text-[11px]',
    md: 'h-10 w-10 text-sm',
    lg: 'h-12 w-12 text-base',
  }[size]
  const tone = avatarTones[
    Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % avatarTones.length
  ]
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-serif font-bold',
        dimensions,
        tone,
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}

/* ----------------------------------------------------------------------------
 * Data display
 * ------------------------------------------------------------------------- */

export function Sparkline({
  values,
  className,
}: {
  values: number[]
  className?: string
}) {
  if (values.length < 2) return null
  const max = Math.max(...values)
  const min = Math.min(...values)
  const range = max - min || 1
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 100
      const y = 30 - ((value - min) / range) * 26
      return `${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')

  return (
    <svg
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn('text-v2-green', className)}
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={100}
        strokeDasharray={100}
        className="animate-v2-draw"
      />
    </svg>
  )
}

export function KpiCard({
  label,
  value,
  delta,
  deltaTone = 'up',
  icon: Icon,
  spark,
  className,
}: {
  label: string
  value: string
  delta?: string
  deltaTone?: 'up' | 'down' | 'flat'
  icon?: LucideIcon
  spark?: number[]
  className?: string
}) {
  return (
    <Card className={cn('p-4', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-v2-ink-3">{label}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-v2-ink">{value}</p>
        </div>
        {Icon ? (
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-v2-muted text-v2-action">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      {delta || spark ? (
        <div className="mt-3 flex items-end justify-between gap-3">
          {delta ? (
            <span
              className={cn(
                'text-xs font-semibold',
                deltaTone === 'down'
                  ? 'text-v2-danger'
                  : deltaTone === 'flat'
                    ? 'text-v2-ink-3'
                    : 'text-v2-green',
              )}
            >
              {delta}
            </span>
          ) : (
            <span />
          )}
          {spark ? <Sparkline values={spark} className="h-8 w-24" /> : null}
        </div>
      ) : null}
    </Card>
  )
}

export interface Column<T> {
  key: string
  header: string
  className?: string
  align?: 'start' | 'end'
  render: (row: T) => ReactNode
}

export function DataTable<T>({
  columns,
  rows,
  getKey,
  onRowClick,
  empty = 'لا توجد بيانات.',
  className,
}: {
  columns: Column<T>[]
  rows: T[]
  getKey: (row: T) => string
  onRowClick?: (row: T) => void
  empty?: string
  className?: string
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-v2-line bg-v2-card p-8 text-center text-sm text-v2-ink-2">
        {empty}
      </div>
    )
  }

  return (
    <div className={cn('max-w-full overflow-x-auto rounded-xl border border-v2-line bg-v2-card', className)}>
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-v2-card/95 backdrop-blur">
          <tr className="border-b border-v2-line">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  'px-4 py-2.5 text-start text-[11px] font-semibold text-v2-ink-3',
                  column.align === 'end' && 'text-end',
                  column.className,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={getKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn(
                'border-b border-v2-line/70 last:border-0',
                onRowClick && 'cursor-pointer transition duration-150 hover:bg-v2-muted/60',
              )}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(
                    'px-4 py-3 text-v2-ink-2',
                    column.align === 'end' && 'text-end',
                    column.className,
                  )}
                >
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ----------------------------------------------------------------------------
 * Feedback
 * ------------------------------------------------------------------------- */

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-v2-shimmer rounded-md bg-gradient-to-r from-v2-muted via-v2-card to-v2-muted bg-[length:200%_100%]',
        className,
      )}
    />
  )
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-v2-muted', className)}>
      <div
        className="h-full rounded-full bg-v2-green transition-[width] duration-200 ease-out"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  )
}

type ToastTone = 'success' | 'error' | 'info' | 'warning'

const toastTones: Record<ToastTone, { icon: LucideIcon; text: string; ring: string }> = {
  success: { icon: CheckCircle2, text: 'text-v2-green', ring: 'ring-v2-green/20' },
  error: { icon: AlertTriangle, text: 'text-v2-danger', ring: 'ring-v2-danger/20' },
  info: { icon: Info, text: 'text-v2-action', ring: 'ring-v2-action/20' },
  warning: { icon: AlertTriangle, text: 'text-v2-warning', ring: 'ring-v2-warning/20' },
}

export function Toast({
  tone = 'success',
  title,
  description,
  onClose,
  className,
}: {
  tone?: ToastTone
  title: string
  description?: string
  onClose?: () => void
  className?: string
}) {
  const config = toastTones[tone]
  const Icon = config.icon
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex w-full max-w-sm items-start gap-3 rounded-xl border border-v2-line bg-v2-card p-3 shadow-v2-md ring-1',
        config.ring,
        'animate-v2-toast-in',
        className,
      )}
    >
      <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', config.text)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-v2-ink">{title}</p>
        {description ? <p className="mt-0.5 text-xs text-v2-ink-2">{description}</p> : null}
      </div>
      {onClose ? (
        <button
          type="button"
          aria-label="إغلاق"
          onClick={onClose}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-v2-ink-3 transition hover:bg-v2-muted hover:text-v2-ink"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-xl border border-dashed border-v2-line bg-v2-card px-6 py-10 text-center',
        className,
      )}
    >
      {Icon ? (
        <span className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-v2-muted text-v2-action">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      ) : null}
      <p className="font-serif text-lg font-bold text-v2-ink">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-v2-ink-2">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

/* ----------------------------------------------------------------------------
 * Layout helpers
 * ------------------------------------------------------------------------- */

export function PageHeader({
  title,
  description,
  actions,
  overline,
  size = 'md',
  className,
}: {
  title: string
  description?: string
  actions?: ReactNode
  overline?: string
  size?: 'md' | 'lg'
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        {overline ? <p className="text-[10px] font-bold text-v2-brass">{overline}</p> : null}
        <h1
          className={cn(
            'font-serif font-bold leading-tight text-v2-ink',
            overline && 'mt-1',
            size === 'lg' ? 'text-3xl' : 'text-2xl',
          )}
        >
          {title}
        </h1>
        {description ? <p className="mt-1 text-sm text-v2-ink-2">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  options: { value: T; label: string; icon?: LucideIcon }[]
  value: T
  onChange: (value: T) => void
  ariaLabel: string
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn('inline-flex rounded-[10px] border border-v2-line bg-v2-muted p-1', className)}
    >
      {options.map((option) => {
        const Icon = option.icon
        const active = value === option.value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition duration-150',
              active
                ? 'bg-v2-card text-v2-ink shadow-v2-sm'
                : 'text-v2-ink-2 hover:text-v2-ink',
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

import { useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { ExternalLink, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/format'
import { Skeleton } from '@/components/ui/misc'

const TABS = [
  { to: '/core/superadmin/', label: 'Platform', end: true },
  { to: '/core/superadmin/srt/', label: 'SRT economy' },
  { to: '/srt/staff/pending-purchases/', label: 'Token purchases' },
  { to: '/funding/withdrawals/staff/', label: 'Founder payouts' },
]

export function StaffHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="border-b border-ink-100 bg-white">
      <div className="container-page pt-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-brand-600"><ShieldCheck className="size-4" /> Staff</p>
            <h1 className="mt-1 text-2xl font-extrabold text-ink-950 sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-ink-600">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            {action}
            <a href="/admin/" className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-ink-600 ring-1 ring-ink-200 hover:bg-ink-50">
              Django admin <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>
        <nav className="mt-6 flex gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="Staff pages">
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.end}
              className={({ isActive }) => cn('whitespace-nowrap border-b-2 px-3 pb-3 text-sm font-semibold transition',
                isActive ? 'border-brand-600 text-ink-950' : 'border-transparent text-ink-500 hover:text-ink-900')}>
              {t.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}

const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
export const fmt = (n: number | string | null | undefined) => num.format(Number(n || 0))
export const usd = (n: number | string | null | undefined) => `$${num.format(Number(n || 0))}`
export const ngnFmt = (n: number | string | null | undefined) => `₦${num.format(Number(n || 0))}`
export const tokens = (n: number | string | null | undefined) => `${num.format(Number(n || 0))} SRT`

export function Tile({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'attention' }) {
  return (
    <div className={cn('rounded-2xl bg-white p-5 ring-1', tone === 'attention' ? 'ring-amber-300' : 'ring-ink-100')}>
      <p className="text-xs font-medium text-ink-500">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink-950">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
    </div>
  )
}

export function Panel({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-2xl bg-white p-5 ring-1 ring-ink-100', className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-ink-950">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export const Loading = () => (
  <div className="container-page grid gap-4 py-8 sm:grid-cols-4">
    {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
    <Skeleton className="h-72 rounded-2xl sm:col-span-4" />
  </div>
)

type Point = { label: string; value: number }

/**
 * Vertical bars for one series over time. One hue, recessive grid, rounded bar tops on a
 * shared baseline, a tooltip per bar, and a table view for screen readers and exact values.
 */
export function BarSeries({ data, format = fmt, name, empty = 'Nothing in this period.' }: {
  data: Point[]; format?: (n: number) => string; name: string; empty?: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  if (!data.some((d) => d.value)) return <p className="grid h-48 place-items-center rounded-xl bg-ink-50 text-sm text-ink-500">{empty}</p>
  const W = 600, H = 200, padL = 40, padR = 16, padB = 22, padT = 8
  const max = Math.max(...data.map((d) => d.value), 0) || 1
  const step = (W - padL - padR) / data.length
  const bw = Math.max(2, Math.min(28, step - 2))
  const y = (v: number) => H - padB - (v / max) * (H - padB - padT)
  const whole = data.every((d) => Number.isInteger(d.value))
  const ticks = whole ? [...new Set([0, Math.round(max / 2), max])] : [0, max / 2, max]
  const labelEvery = Math.ceil(data.length / 6)
  const h = hover !== null ? data[hover] : null
  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${name}, ${data.length} points`} onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="var(--color-ink-100)" />
              <text x={padL - 6} y={y(t) + 3} textAnchor="end" className="fill-ink-400 text-[10px]">{compact.format(t)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = padL + i * step + (step - bw) / 2
            const top = y(d.value), bh = H - padB - top
            return (
              <g key={d.label} onMouseEnter={() => setHover(i)}>
                <rect x={padL + i * step} y={padT} width={step} height={H - padB - padT} fill="transparent" />
                {bh > 0 && <path d={roundedTop(x, top, bw, bh)} fill={hover === null || hover === i ? 'var(--color-brand-600)' : 'var(--color-brand-300, #7fd3b9)'} />}
                {i % labelEvery === 0 && <text x={x + bw / 2} y={H - 6} textAnchor="middle" className="fill-ink-400 text-[10px]">{short(d.label)}</text>}
              </g>
            )
          })}
        </svg>
        {h && hover !== null && (
          <div className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink-950 px-2.5 py-1.5 text-xs text-white shadow-lg"
            style={{ left: `${((padL + hover * step + step / 2) / W) * 100}%` }}>
            <p className="text-ink-300">{long(h.label)}</p>
            <p className="font-semibold tabular-nums">{format(h.value)}</p>
          </div>
        )}
      </div>
      <DataTable rows={data.map((d) => [d.label, format(d.value)])} head={['Period', name]} />
    </div>
  )
}

/** Daily series with the empty days filled in, so gaps read as zero rather than disappearing. */
export function daily<T>(rows: T[], date: (r: T) => string, value: (r: T) => number, from?: string, to?: string): Point[] {
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  const end = to ? new Date(`${to}T00:00:00Z`) : new Date(`${iso(new Date())}T00:00:00Z`)
  const start = from ? new Date(`${from}T00:00:00Z`) : new Date(end.getTime() - 29 * 864e5)
  if (!(start <= end) || (end.getTime() - start.getTime()) / 864e5 > 400) return rows.map((r) => ({ label: date(r), value: value(r) }))
  const byDay = new Map(rows.map((r) => [date(r), value(r)]))
  const out: Point[] = []
  for (let t = start.getTime(); t <= end.getTime(); t += 864e5) {
    const day = iso(new Date(t))
    out.push({ label: day, value: byDay.get(day) ?? 0 })
  }
  return out
}

function roundedTop(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

const long = (label: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(label) ? new Date(`${label}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }) : label
const short = (label: string) => (/^\d{4}-\d{2}-\d{2}$/.test(label) ? label.slice(5).replace('-', '/') : label)

/** Ranked horizontal bars (one hue): shares of a whole or a top list. */
export function RankBars({ data, format = fmt, name }: { data: Point[]; format?: (n: number) => string; name: string }) {
  const max = Math.max(...data.map((d) => d.value), 0) || 1
  if (!data.length) return <p className="text-sm text-ink-500">No data yet.</p>
  return (
    <div>
      <ul className="space-y-3">
        {data.map((d) => (
          <li key={d.label} title={`${d.label}: ${format(d.value)}`}>
            <div className="flex justify-between text-sm"><span className="text-ink-700">{d.label}</span><span className="font-semibold tabular-nums text-ink-950">{format(d.value)}</span></div>
            <div className="mt-1 h-2 rounded-full bg-ink-100"><div className="h-2 rounded-full bg-brand-600" style={{ width: `${Math.max(1, (d.value / max) * 100)}%` }} /></div>
          </li>
        ))}
      </ul>
      <DataTable rows={data.map((d) => [d.label, format(d.value)])} head={['', name]} />
    </div>
  )
}

function DataTable({ rows, head }: { rows: string[][]; head: string[] }) {
  return (
    <details className="mt-3 text-xs text-ink-500">
      <summary className="cursor-pointer select-none hover:text-ink-800">Show as table</summary>
      <table className="mt-2 w-full">
        <thead><tr>{head.map((h) => <th key={h} className="py-1 text-left font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-ink-100">{r.map((c, i) => <td key={i} className={cn('py-1', i > 0 && 'tabular-nums')}>{c}</td>)}</tr>)}</tbody>
      </table>
    </details>
  )
}

/** Plain staff table: header row, zebra-free, compact. */
export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <thead><tr className="border-b border-ink-100 text-left text-xs text-ink-500">{head.map((h, i) => <th key={i} className="px-5 pb-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-ink-100">{children}</tbody>
      </table>
      {empty && <p className="px-5 py-6 text-center text-sm text-ink-500">Nothing here yet.</p>}
    </div>
  )
}

export const Td = ({ children, className }: { children: ReactNode; className?: string }) => <td className={cn('px-5 py-2.5 align-top', className)}>{children}</td>

const STATUS_TONE: Record<string, 'brand' | 'amber' | 'red' | 'neutral'> = {
  approved: 'brand', active: 'brand', completed: 'brand', successful: 'brand', matured: 'brand',
  pending: 'amber', pending_approval: 'amber', processing: 'amber', waitlisted: 'amber',
  rejected: 'red', failed: 'red', cancelled: 'red',
}
export const toneFor = (status: string) => STATUS_TONE[status] ?? 'neutral'

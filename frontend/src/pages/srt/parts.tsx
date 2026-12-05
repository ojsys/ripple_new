import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { Coins } from 'lucide-react'
import { cn } from '@/lib/format'
import { Badge } from '@/components/ui/misc'

export type Account = {
  balance: number; locked: number; available: number; spendable: number; reserved: number
  purchased: number; invested: number; earned: number; available_ngn: number
}
export type SrtInvestment = {
  reference: string; status: string; status_label: string; tokens: number; expected_return: number
  actual_return: number | null; interest: number; invested_at: string; maturity_date: string | null; days_to_maturity: number | null
  target: { title: string; slug: string | null; id: number | null; image: string | null; company_name: string | null; annual_rate: number | null; duration_months: number | null }
}
export type SrtTx = { reference: string; type: string; type_label: string; amount: number; balance_after: number; description: string; target: string | null; created_at: string }
export type Paged = { page: number; pages: number; count: number }

const tokenFmt = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 2, minimumFractionDigits: 0 })
export const srt = (n: number | string | null | undefined) => `${tokenFmt.format(Number(n || 0))} SRT`
export const ngn = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 })

const TABS = [
  { to: '/srt/', label: 'Overview', end: true },
  { to: '/srt/invest/', label: 'Invest' },
  { to: '/srt/investments/', label: 'My investments' },
  { to: '/srt/buy-tokens/', label: 'Buy tokens' },
  { to: '/srt/withdraw/', label: 'Cash out' },
  { to: '/srt/transactions/', label: 'Transactions' },
  { to: '/srt/profile/', label: 'Profile' },
]

/** Dark partner-portal header: title, available balance and section tabs. */
export function SrtHeader({ title, subtitle, account, action }: { title: string; subtitle?: string; account?: Account; action?: ReactNode }) {
  return (
    <div className="relative overflow-hidden bg-ink-950">
      <div className="absolute -right-32 -top-32 size-[28rem] rounded-full bg-amber-400/15 blur-3xl" />
      <div className="absolute -bottom-40 left-1/3 size-96 rounded-full bg-brand-500/15 blur-3xl" />
      <div className="container-page relative pt-10">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-amber-300"><Coins className="size-4" /> SRT partner</p>
            <h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">{title}</h1>
            {subtitle && <p className="mt-2 text-ink-300">{subtitle}</p>}
          </div>
          <div className="flex items-end gap-4">
            {account && (
              <div className="rounded-2xl bg-white/5 px-5 py-3 ring-1 ring-white/10 backdrop-blur">
                <p className="text-xs text-ink-400">Available</p>
                <p className="font-display text-2xl font-bold text-white">{srt(account.spendable)}</p>
                <p className="text-xs text-ink-400">≈ {ngn.format(Number(account.spendable) * 2000)}</p>
              </div>
            )}
            {action}
          </div>
        </div>
        <nav className="mt-8 flex gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="Partner portal">
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.end}
              className={({ isActive }) => cn('whitespace-nowrap rounded-t-xl px-4 py-3 text-sm font-semibold transition',
                isActive ? 'bg-ink-50 text-ink-950' : 'text-ink-300 hover:bg-white/5 hover:text-white')}>
              {t.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}

const STATUS_TONE: Record<string, 'brand' | 'amber' | 'red' | 'neutral' | 'venture'> = {
  active: 'brand', pending: 'amber', matured: 'venture', withdrawn: 'neutral', cancelled: 'neutral',
  approved: 'venture', processing: 'venture', completed: 'brand', rejected: 'red',
}
export function StatusBadge({ status, label }: { status: string; label: string }) {
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{label}</Badge>
}

export function Pager({ page, pages, onPage }: Paged & { onPage: (p: number) => void }) {
  if (pages <= 1) return null
  return (
    <div className="flex items-center justify-center gap-2 pt-2">
      <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-full px-4 py-2 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-white disabled:opacity-40">Previous</button>
      <span className="text-sm text-ink-500">Page {page} of {pages}</span>
      <button disabled={page >= pages} onClick={() => onPage(page + 1)} className="rounded-full px-4 py-2 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-white disabled:opacity-40">Next</button>
    </div>
  )
}

export function Filters({ value, options, onChange }: { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {[{ value: '', label: 'All' }, ...options].map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)}
          className={cn('rounded-full px-3 py-1 text-xs font-semibold ring-1 transition',
            value === o.value ? 'bg-ink-950 text-white ring-ink-950' : 'bg-white text-ink-600 ring-ink-200 hover:ring-ink-300')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

import { Link } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Receipt } from 'lucide-react'
import { cn, formatDate } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import { EmptyState } from '@/components/ui/misc'
import { StatusBadge, srt, type SrtInvestment, type SrtTx } from './parts'

export function InvestmentRow({ inv }: { inv: SrtInvestment }) {
  const t = inv.target
  return (
    <li>
      <Link to={`/srt/investments/${inv.reference}/`} className="flex items-center gap-4 px-5 py-4 transition hover:bg-ink-50/60">
        <img loading="lazy" decoding="async" src={t.image || fallbackFor(t.id ?? 0)} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink-950">{t.title}</p>
          <p className="text-xs text-ink-500">
            {inv.status === 'active' && inv.maturity_date
              ? `Matures ${formatDate(inv.maturity_date)}${inv.days_to_maturity != null ? ` · ${inv.days_to_maturity} days` : ''}`
              : `Invested ${formatDate(inv.invested_at)}`}
          </p>
        </div>
        <StatusBadge status={inv.status} label={inv.status_label} />
        <div className="hidden w-32 text-right sm:block">
          <p className="font-display font-bold text-ink-950">{srt(inv.tokens)}</p>
          <p className="text-xs text-brand-700">+{srt(inv.interest)}</p>
        </div>
        <ChevronRight className="size-4 text-ink-400" />
      </Link>
    </li>
  )
}

const OUTGOING = new Set(['investment', 'withdrawal'])

export function TxList({ rows, compact }: { rows: SrtTx[]; compact?: boolean }) {
  if (rows.length === 0) {
    return <EmptyState icon={<Receipt className="size-6" />} title="No transactions yet">Token purchases, investments and returns will show here.</EmptyState>
  }
  return (
    <ul className="divide-y divide-ink-100 overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
      {rows.map((t) => {
        const out = OUTGOING.has(t.type)
        return (
          <li key={t.reference} className="flex items-center gap-4 px-5 py-4">
            <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', out ? 'bg-ink-100 text-ink-600' : 'bg-brand-50 text-brand-700')}>
              {out ? <ArrowUpRight className="size-4" /> : <ArrowDownLeft className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink-950">{t.type_label}{t.target ? ` · ${t.target}` : ''}</p>
              <p className="truncate text-xs text-ink-500">{formatDate(t.created_at)}{!compact && t.description ? ` · ${t.description}` : ''}</p>
            </div>
            <div className="text-right">
              <p className={cn('font-display text-sm font-bold', out ? 'text-ink-950' : 'text-brand-700')}>{out ? '−' : '+'}{srt(Math.abs(Number(t.amount)))}</p>
              {!compact && <p className="text-xs text-ink-400">Balance {srt(t.balance_after)}</p>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

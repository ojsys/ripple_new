import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw, TrendingUp } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, formatDate, formatUSD, titleCase } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Badge, EmptyState, Progress, Skeleton } from '@/components/ui/misc'
import { readErrors } from '@/components/ui/form'
import { toast } from '@/components/ui/toast'
import { PageHeader, StatCard } from '@/components/PageParts'

type Investment = {
  id: number; amount: number; equity_percentage: number; created_at: string
  status: string; status_label: string; can_refund: boolean
  project: { title: string; slug: string; image: string | null; company_name: string | null; financing_type: string | null; percent_funded: number }
}
type Data = {
  results: Investment[]
  summary: { total_invested_usd: number; count: number; active: number; pending: number; escrow_balance_usd: number }
}

const STATUS_TONE: Record<string, 'brand' | 'venture' | 'amber' | 'red' | 'neutral'> = {
  pending_approval: 'amber', approved: 'brand', active: 'brand', completed: 'venture',
  rejected: 'red', refund_requested: 'neutral', refunded: 'neutral',
}

export default function MyInvestments() {
  const { data } = useQuery({ queryKey: ['my-investments'], queryFn: () => api<Data>('/me/investments/') })
  const s = data?.summary

  return (
    <>
      <PageHeader eyebrow="Your portfolio" title="My investments" subtitle="Track your positions and their approval status."
        action={<ButtonLink href="/ventures/" variant="venture">Explore ventures</ButtonLink>} />
      <div className="container-page space-y-8 py-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total invested" value={s ? formatUSD(s.total_invested_usd) : null} hint="Excludes rejected and refunded" />
          <StatCard label="Active" value={s ? String(s.active) : null} />
          <StatCard label="Awaiting founder" value={s ? String(s.pending) : null} />
          <StatCard label="Held in escrow" value={s ? formatUSD(s.escrow_balance_usd) : null} />
        </div>

        {!data && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}</div>}
        {data && data.results.length === 0 && (
          <EmptyState icon={<TrendingUp className="size-6" />} title="No investments yet">
            Investments appear here once your payment is confirmed.
            <div className="mt-5"><ButtonLink href="/ventures/" variant="venture">Browse ventures</ButtonLink></div>
          </EmptyState>
        )}
        {data && data.results.length > 0 && (
          <ul className="space-y-3">
            {data.results.map((i) => <InvestmentRow key={i.id} item={i} />)}
          </ul>
        )}
      </div>
    </>
  )
}

function InvestmentRow({ item: i }: { item: Investment }) {
  const qc = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  async function refund() {
    setBusy(true)
    try {
      const r = await api<{ detail: string }>(`/me/investments/${i.id}/refund/`, { method: 'POST' })
      toast(r.detail, 'success')
      await qc.invalidateQueries({ queryKey: ['my-investments'] })
    } catch (err) {
      toast(readErrors(err).detail, 'error')
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  return (
    <li className="rounded-3xl bg-white p-4 ring-1 ring-ink-100 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Link to={`/projects/${i.project.slug}/`} className="shrink-0">
          <img loading="lazy" decoding="async" src={i.project.image || fallbackFor(i.id)} alt="" className="h-36 w-full rounded-2xl object-cover sm:size-20" />
        </Link>
        <div className="min-w-0 flex-1">
          {i.project.company_name && <p className="truncate text-xs font-semibold uppercase tracking-wider text-indigo-600">{i.project.company_name}</p>}
          <Link to={`/projects/${i.project.slug}/`} className="block truncate font-bold text-ink-950 hover:text-indigo-700">{i.project.title}</Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-500">
            <Badge tone={STATUS_TONE[i.status] ?? 'neutral'}>{i.status_label}</Badge>
            {i.project.financing_type && <span>{titleCase(i.project.financing_type)}</span>}
            <span>· {formatDate(i.created_at)}</span>
          </div>
        </div>
        <div className="sm:w-48 sm:text-right">
          <p className="font-display text-xl font-bold text-ink-950">{formatUSD(i.amount)}</p>
          {Number(i.equity_percentage) > 0 && <p className="text-xs text-ink-500">{Number(i.equity_percentage).toFixed(2)}% equity</p>}
          <Progress value={i.project.percent_funded} tone="venture" className="mt-2 h-1.5" />
          <p className="mt-1 text-xs text-ink-500">Venture {Math.round(i.project.percent_funded)}% funded</p>
        </div>
      </div>

      {i.can_refund && (
        <div className={cn('mt-4 flex flex-col gap-3 rounded-2xl p-4 text-sm sm:flex-row sm:items-center sm:justify-between',
          confirming ? 'bg-red-50 ring-1 ring-red-200' : 'bg-ink-50')}>
          <p className="text-ink-700">
            {confirming
              ? <>Refund <strong>{formatUSD(i.amount)}</strong> to your original payment method? Refunds take 5–10 business days.</>
              : 'The founder declined this investment. You can get your money back.'}
          </p>
          <div className="flex shrink-0 gap-2">
            {confirming ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>Cancel</Button>
                <Button size="sm" onClick={refund} disabled={busy} className="bg-red-600 hover:bg-red-700">
                  {busy ? 'Requesting…' : 'Yes, refund me'}
                </Button>
              </>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => setConfirming(true)}><RotateCcw className="size-4" /> Request refund</Button>
            )}
          </div>
        </div>
      )}
    </li>
  )
}

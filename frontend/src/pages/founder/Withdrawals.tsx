import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Banknote, ChevronRight } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, formatDate, formatUSD } from '@/lib/format'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { PageHeader, StatCard } from '@/components/PageParts'
import { ngn, WithdrawalStatus, type WithdrawalRow } from './withdrawalParts'

type Data = {
  stats: { withdrawn_usd: number; in_progress: number; completed: number }
  ventures: { id: number; title: string; slug: string; raised_usd: number; available_usd: number; awaiting_approval_usd: number }[]
  status_choices: { value: string; label: string }[]
  results: WithdrawalRow[]
}

export default function Withdrawals() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const { data } = useQuery({
    queryKey: ['withdrawals', status],
    queryFn: () => api<Data>(`/founder/withdrawals/${status ? `?status=${status}` : ''}`),
    placeholderData: (prev) => prev,
  })

  return (
    <>
      <PageHeader eyebrow="Founder" title="Withdrawals" subtitle="Move money raised by your ventures to your bank account." />
      <div className="container-page space-y-10 py-10">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Withdrawn" value={data ? formatUSD(data.stats.withdrawn_usd) : null} />
          <StatCard label="In progress" value={data ? String(data.stats.in_progress) : null} />
          <StatCard label="Completed" value={data ? String(data.stats.completed) : null} />
        </div>

        <section>
          <h2 className="mb-4 text-xl font-bold text-ink-950">Withdraw from a venture</h2>
          {data && data.ventures.length === 0 && (
            <p className="rounded-3xl border border-dashed border-ink-300 p-8 text-center text-sm text-ink-500">
              Withdrawals are available for approved ventures once investors have paid in.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data?.ventures.map((v) => {
              const can = Number(v.available_usd) >= 10
              const body = (
                <>
                  <p className="truncate font-bold text-ink-950">{v.title}</p>
                  <p className="mt-3 text-xs text-ink-500">Available</p>
                  <p className="font-display text-2xl font-bold text-ink-950">{formatUSD(v.available_usd)}</p>
                  <p className="text-xs text-ink-500">of {formatUSD(v.raised_usd)} raised from approved investments</p>
                  {Number(v.awaiting_approval_usd) > 0 && <p className="mt-1 text-xs text-amber-700">+{formatUSD(v.awaiting_approval_usd)} awaiting your approval</p>}
                  <span className={cn('mt-4 inline-flex items-center gap-1 text-sm font-semibold', can ? 'text-indigo-700' : 'text-ink-400')}>
                    {can ? <>Request withdrawal <ArrowRight className="size-4" /></> : 'Nothing to withdraw yet'}
                  </span>
                </>
              )
              return can ? (
                <Link key={v.id} to={`/funding/withdraw/${v.id}/`} className="rounded-3xl bg-white p-5 ring-1 ring-ink-100 transition hover:shadow-card hover:ring-indigo-200">{body}</Link>
              ) : <div key={v.id} className="rounded-3xl bg-white p-5 ring-1 ring-ink-100">{body}</div>
            })}
          </div>
        </section>

        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-ink-950">History</h2>
            <div className="flex flex-wrap gap-1.5">
              {[{ value: '', label: 'All' }, ...(data?.status_choices ?? [])].map((c) => (
                <button key={c.value} onClick={() => setParams(c.value ? { status: c.value } : {})}
                  className={cn('rounded-full px-3 py-1 text-xs font-semibold ring-1 transition',
                    status === c.value ? 'bg-ink-950 text-white ring-ink-950' : 'bg-white text-ink-600 ring-ink-200 hover:ring-ink-300')}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          {!data && <Skeleton className="h-48 rounded-3xl" />}
          {data && data.results.length === 0 && (
            <EmptyState icon={<Banknote className="size-6" />} title={status ? 'No withdrawals with this status' : 'No withdrawals yet'}>
              Your withdrawal requests will be listed here.
            </EmptyState>
          )}
          {data && data.results.length > 0 && (
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
              {data.results.map((w) => (
                <li key={w.reference}>
                  <Link to={`/funding/withdrawals/${w.reference}/`} className="flex items-center gap-4 px-5 py-4 transition hover:bg-ink-50/60">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink-950">{w.project.title}</p>
                      <p className="text-xs text-ink-500">{w.reference} · {formatDate(w.created_at)}</p>
                    </div>
                    <WithdrawalStatus status={w.status} label={w.status_label} />
                    <div className="hidden w-36 text-right sm:block">
                      <p className="font-display font-bold text-ink-950">{formatUSD(w.amount_usd)}</p>
                      <p className="text-xs text-ink-500">{ngn.format(w.amount_ngn)} payout</p>
                    </div>
                    <ChevronRight className="size-4 text-ink-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}

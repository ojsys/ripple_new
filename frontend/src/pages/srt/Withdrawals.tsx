import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Banknote, ChevronRight, Download } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { StatCard } from '@/components/PageParts'
import { Filters, Pager, SrtHeader, StatusBadge, ngn, srt, type Paged } from './parts'

type Row = { reference: string; status: string; status_label: string; tokens: number; fee_ngn: number; amount_ngn: number; created_at: string }
type Data = Paged & {
  stats: { withdrawn: number; pending: number; completed: number }
  statuses: { value: string; label: string }[]; results: Row[]; exports: { csv: string; excel: string }
}

export default function Withdrawals() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const page = params.get('page') ?? '1'
  const { data } = useQuery({
    queryKey: ['srt', 'withdrawals', status, page],
    queryFn: () => api<Data>(`/srt/withdrawals/?status=${status}&page=${page}`),
    placeholderData: (p) => p,
  })
  return (
    <>
      <SrtHeader title="Token withdrawals" subtitle="Your cash-out requests." action={<ButtonLink href="/srt/withdraw/" size="sm" className="bg-amber-400 text-ink-950 hover:bg-amber-300">Cash out</ButtonLink>} />
      <div className="container-page space-y-8 py-10">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Cashed out" value={data ? srt(data.stats.withdrawn) : null} />
          <StatCard label="In progress" value={data ? String(data.stats.pending) : null} />
          <StatCard label="Completed" value={data ? String(data.stats.completed) : null} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Filters value={status} options={data?.statuses ?? []} onChange={(v) => setParams(v ? { status: v } : {})} />
          {data && (
            <div className="flex gap-2">
              <a href={data.exports.csv} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-white"><Download className="size-3.5" /> CSV</a>
              <a href={data.exports.excel} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-white"><Download className="size-3.5" /> Excel</a>
            </div>
          )}
        </div>
        {!data && <Skeleton className="h-48 rounded-3xl" />}
        {data && data.results.length === 0 && (
          <EmptyState icon={<Banknote className="size-6" />} title={status ? 'Nothing with this status' : 'No withdrawals yet'}>Requests to cash out tokens will appear here.</EmptyState>
        )}
        {data && data.results.length > 0 && (
          <ul className="divide-y divide-ink-100 overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
            {data.results.map((w) => (
              <li key={w.reference}>
                <Link to={`/srt/withdrawal/${w.reference}/`} className="flex items-center gap-4 px-5 py-4 transition hover:bg-ink-50/60">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink-950">{srt(w.tokens)}</p>
                    <p className="text-xs text-ink-500">{w.reference} · {formatDate(w.created_at)}</p>
                  </div>
                  <StatusBadge status={w.status} label={w.status_label} />
                  <p className="hidden w-32 text-right font-display font-bold text-ink-950 sm:block">{ngn.format(w.amount_ngn)}</p>
                  <ChevronRight className="size-4 text-ink-400" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {data && <Pager {...data} onPage={(p) => setParams({ ...(status ? { status } : {}), page: String(p) })} />}
      </div>
    </>
  )
}

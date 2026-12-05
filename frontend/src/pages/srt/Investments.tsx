import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Coins } from 'lucide-react'
import { api } from '@/lib/api'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { StatCard } from '@/components/PageParts'
import { Filters, Pager, SrtHeader, srt, type Paged, type SrtInvestment } from './parts'
import { InvestmentRow } from './rows'

type Data = Paged & {
  stats: { invested: number; expected: number; active: number; matured: number }
  statuses: { value: string; label: string }[]
  results: SrtInvestment[]
}

export default function Investments() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const page = params.get('page') ?? '1'
  const { data } = useQuery({
    queryKey: ['srt', 'investments', status, page],
    queryFn: () => api<Data>(`/srt/investments/?status=${status}&page=${page}`),
    placeholderData: (p) => p,
  })
  return (
    <>
      <SrtHeader title="My investments" subtitle="Tokens you have put into ventures." />
      <div className="container-page space-y-8 py-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Invested now" value={data ? srt(data.stats.invested) : null} />
          <StatCard label="Expected back" value={data ? srt(data.stats.expected) : null} />
          <StatCard label="Active" value={data ? String(data.stats.active) : null} />
          <StatCard label="Matured" value={data ? String(data.stats.matured) : null} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Filters value={status} options={data?.statuses ?? []} onChange={(v) => setParams(v ? { status: v } : {})} />
          <ButtonLink href="/srt/invest/" size="sm">Find a venture</ButtonLink>
        </div>
        {!data && <Skeleton className="h-64 rounded-3xl" />}
        {data && data.results.length === 0 && (
          <EmptyState icon={<Coins className="size-6" />} title={status ? 'Nothing with this status' : 'No investments yet'}>
            Pick a venture and invest tokens to see it here.
          </EmptyState>
        )}
        {data && data.results.length > 0 && (
          <ul className="divide-y divide-ink-100 overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
            {data.results.map((i) => <InvestmentRow key={i.reference} inv={i} />)}
          </ul>
        )}
        {data && <Pager {...data} onPage={(p) => setParams({ ...(status ? { status } : {}), page: String(p) })} />}
      </div>
    </>
  )
}

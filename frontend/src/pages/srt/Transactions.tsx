import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { api } from '@/lib/api'
import { Skeleton } from '@/components/ui/misc'
import { Filters, Pager, SrtHeader, type Paged, type SrtTx } from './parts'
import { TxList } from './rows'

type Data = Paged & { results: SrtTx[]; types: { value: string; label: string }[]; exports: { csv: string; excel: string } }

export default function Transactions() {
  const [params, setParams] = useSearchParams()
  const type = params.get('type') ?? ''
  const page = params.get('page') ?? '1'
  const { data } = useQuery({
    queryKey: ['srt', 'transactions', type, page],
    queryFn: () => api<Data>(`/srt/transactions/?type=${type}&page=${page}`),
    placeholderData: (p) => p,
  })
  return (
    <>
      <SrtHeader title="Transactions" subtitle="Every token movement on your account." />
      <div className="container-page space-y-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Filters value={type} options={data?.types ?? []} onChange={(v) => setParams(v ? { type: v } : {})} />
          {data && (
            <div className="flex gap-2">
              {/* Exports are file downloads served by Django. */}
              <a href={data.exports.csv} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-white"><Download className="size-3.5" /> CSV</a>
              <a href={data.exports.excel} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-white"><Download className="size-3.5" /> Excel</a>
            </div>
          )}
        </div>
        {data ? <TxList rows={data.results} /> : <Skeleton className="h-96 rounded-3xl" />}
        {data && <Pager {...data} onPage={(p) => setParams({ ...(type ? { type } : {}), page: String(p) })} />}
      </div>
    </>
  )
}

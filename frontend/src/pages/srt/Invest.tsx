import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Check, Clock, Search, TrendingUp } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, titleCase } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import type { ProjectCard } from '@/lib/types'
import { control } from '@/components/ui/form'
import { Badge, EmptyState, Progress, Skeleton } from '@/components/ui/misc'
import { Pager, SrtHeader, srt, type Account, type Paged } from './parts'

export type SrtTerms = {
  annual_rate: number; duration_months: number; minimum: number; maximum: number | null
  goal: number; raised: number; remaining: number | null; investors: number; percent: number
}
type Card = ProjectCard & { srt: SrtTerms; invested: boolean }
type Opt = { value: string; label: string }
type Data = Paged & {
  results: Card[]; account: Account
  filters: { categories: { id: number; name: string }[]; stages: Opt[]; risk_levels: Opt[] }
}

const RISK_TONE: Record<string, 'brand' | 'amber' | 'red'> = { low: 'brand', moderate: 'amber', high: 'red' }

export default function Invest() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const qs = params.toString()
  const { data } = useQuery({ queryKey: ['srt', 'ventures', qs], queryFn: () => api<Data>(`/srt/ventures/?${qs}`), placeholderData: (p) => p })

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('q') ?? '') !== q) set('q', q)
    }, 350)
    return () => clearTimeout(t)
  }, [q])

  function set(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    next.delete('page')
    setParams(next, { replace: key === 'q' })
  }

  return (
    <>
      <SrtHeader title="Invest with SRT" subtitle="Approved ventures that accept token investment." account={data?.account} />
      <div className="container-page py-10">
        <div className="flex flex-col gap-3 rounded-3xl bg-white p-4 ring-1 ring-ink-100 lg:flex-row lg:items-center">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
            <span className="sr-only">Search ventures</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ventures or companies" className={cn(control, 'h-11 pl-10')} />
          </label>
          {[
            { key: 'category', label: 'All categories', opts: data?.filters.categories.map((c) => ({ value: String(c.id), label: c.name })) ?? [] },
            { key: 'stage', label: 'Any stage', opts: data?.filters.stages ?? [] },
            { key: 'risk_level', label: 'Any risk', opts: data?.filters.risk_levels ?? [] },
          ].map((f) => (
            <select key={f.key} aria-label={f.label} value={params.get(f.key) ?? ''} onChange={(e) => set(f.key, e.target.value)} className={cn(control, 'h-11 lg:w-44')}>
              <option value="">{f.label}</option>
              {f.opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ))}
        </div>

        <p className="mt-6 text-sm text-ink-500">{data ? `${data.count} venture${data.count === 1 ? '' : 's'}` : ' '}</p>
        {!data && <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-96 rounded-3xl" />)}</div>}
        {data && data.results.length === 0 && (
          <div className="mt-4"><EmptyState icon={<TrendingUp className="size-6" />} title="No ventures match">Try clearing a filter.</EmptyState></div>
        )}
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {data?.results.map((v) => <VentureCard key={v.id} v={v} />)}
        </div>
        {data && <div className="mt-8"><Pager {...data} onPage={(p) => { const n = new URLSearchParams(params); n.set('page', String(p)); setParams(n) }} /></div>}
      </div>
    </>
  )
}

function VentureCard({ v }: { v: Card }) {
  const t = v.srt
  return (
    <Link to={`/srt/projects/${v.id}/invest/`} className="group flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-card">
      <div className="relative aspect-[16/9] overflow-hidden">
        <img src={v.image || fallbackFor(v.id)} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {v.category && <Badge tone="dark">{v.category}</Badge>}
          {v.invested && <Badge tone="brand" className="bg-white/95"><Check className="size-3" /> Invested</Badge>}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        {v.company_name && <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">{v.company_name}</p>}
        <h3 className="mt-1 line-clamp-1 text-lg font-bold text-ink-950">{v.title}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-ink-600">{v.short_description}</p>
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-ink-50 p-3 text-center">
          <div><p className="font-display text-lg font-bold text-brand-700">{t.annual_rate}%</p><p className="text-[11px] text-ink-500">a year</p></div>
          <div><p className="font-display text-lg font-bold text-ink-950">{t.duration_months}</p><p className="text-[11px] text-ink-500">months</p></div>
          <div><p className="font-display text-lg font-bold text-ink-950">{Number(t.minimum)}</p><p className="text-[11px] text-ink-500">SRT min</p></div>
        </div>
        <div className="mt-auto pt-4">
          {Number(t.goal) > 0 ? (
            <>
              <Progress value={t.percent} tone="venture" />
              <p className="mt-1.5 text-xs text-ink-500">{srt(t.raised)} of {srt(t.goal)} · {t.investors} investor{t.investors === 1 ? '' : 's'}</p>
            </>
          ) : <p className="text-xs text-ink-500">{srt(t.raised)} invested · {t.investors} investor{t.investors === 1 ? '' : 's'}</p>}
          <div className="mt-3 flex items-center gap-2 text-xs text-ink-500">
            {v.risk_level && <Badge tone={RISK_TONE[v.risk_level] ?? 'amber'}>{titleCase(v.risk_level)} risk</Badge>}
            {v.stage && <span>{titleCase(v.stage)} stage</span>}
            {v.days_remaining != null && <span className="ml-auto inline-flex items-center gap-1"><Clock className="size-3" />{v.days_remaining}d left</span>}
          </div>
        </div>
      </div>
    </Link>
  )
}

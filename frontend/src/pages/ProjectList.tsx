import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Search, SearchX, X } from 'lucide-react'
import { api } from '@/lib/api'
import type { ListingType, ProjectListResponse } from '@/lib/types'
import { session } from '@/lib/session'
import { cn } from '@/lib/format'
import { stock } from '@/lib/stock'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/misc'
import { ProjectCard, ProjectCardSkeleton } from '@/components/ProjectCard'

const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'most_funded', label: 'Most funded' },
  { value: 'ending_soon', label: 'Ending soon' },
  { value: 'oldest', label: 'Oldest' },
]

const COPY: Record<ListingType, { eyebrow: string; title: string; subtitle: string; image: string }> = {
  project: {
    eyebrow: 'Donate',
    title: 'Projects changing communities',
    subtitle: 'Back education, health, agriculture and tech initiatives led by founders across Africa.',
    image: stock.agri,
  },
  venture: {
    eyebrow: 'Invest',
    title: 'Ventures ready to scale',
    subtitle: 'Equity and debt opportunities in vetted startups, with terms you can read before you commit.',
    image: stock.lagos,
  },
}

export default function ProjectList({ type }: { type: ListingType }) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const category = params.get('category') || ''
  const sort = params.get('sort') || 'newest'
  const financing = params.get('financing_type') || ''
  const page = Number(params.get('page') || 1)
  const [search, setSearch] = useState(q)
  useEffect(() => { setSearch(q) }, [q])

  const query = new URLSearchParams({ type, sort, page: String(page) })
  if (q) query.set('q', q)
  if (category) query.set('category', category)
  if (financing && type === 'venture') query.set('financing_type', financing)

  const { data, isFetching } = useQuery({
    queryKey: ['projects', query.toString()],
    queryFn: () => api<ProjectListResponse>(`/projects/?${query}`),
    placeholderData: keepPreviousData,
  })

  function update(next: Record<string, string>) {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) (v ? p.set(k, v) : p.delete(k))
    if (!('page' in next)) p.delete('page')
    setParams(p)
    if ('page' in next) window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const copy = COPY[type]
  const venture = type === 'venture'
  const hasFilters = q || category || financing

  return (
    <>
      <section className="relative isolate overflow-hidden bg-ink-950">
        <img fetchPriority="high" src={copy.image} alt="" className="absolute inset-0 -z-20 size-full object-cover opacity-35" />
        <div aria-hidden className={cn('absolute inset-0 -z-10 bg-gradient-to-r', venture ? 'from-indigo-950 via-indigo-950/90 to-indigo-950/40' : 'from-ink-950 via-ink-950/90 to-brand-950/40')} />
        <div className="container-page py-20 lg:py-24">
          <p className={cn('text-sm font-semibold uppercase tracking-[0.14em]', venture ? 'text-indigo-300' : 'text-brand-300')}>{copy.eyebrow}</p>
          <h1 className="mt-3 max-w-2xl text-4xl font-extrabold text-white sm:text-5xl">{copy.title}</h1>
          <p className="mt-4 max-w-xl text-lg text-ink-300">{copy.subtitle}</p>

          <form
            className="mt-10 flex max-w-xl rounded-full bg-white p-1.5 shadow-lift"
            onSubmit={(e) => { e.preventDefault(); update({ q: search.trim() }) }}
          >
            <Search className="ml-4 size-5 self-center text-ink-400" />
            <input
              value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search"
              placeholder={`Search ${venture ? 'ventures' : 'projects'}…`}
              className="min-w-0 flex-1 bg-transparent px-3 text-ink-900 outline-none placeholder:text-ink-400"
            />
            <button className={cn('rounded-full px-6 py-2.5 text-sm font-semibold text-white', venture ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-brand-600 hover:bg-brand-700')}>
              Search
            </button>
          </form>
        </div>
      </section>

      <div className="sticky top-[72px] z-30 border-b border-ink-100 bg-white/90 backdrop-blur-xl">
        <div className="container-page flex flex-wrap items-center gap-3 py-3">
          <div className="-mx-1 flex flex-1 gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
            <Chip active={!category} onClick={() => update({ category: '' })}>All</Chip>
            {data?.categories.map((c) => (
              <Chip key={c.id} active={category.toLowerCase() === c.name.toLowerCase()} onClick={() => update({ category: c.name })}>
                {c.name}
              </Chip>
            ))}
          </div>
          {venture && (
            <select
              value={financing} onChange={(e) => update({ financing_type: e.target.value })} aria-label="Financing type"
              className="h-10 rounded-full border-0 bg-ink-50 px-4 text-sm font-medium text-ink-800 ring-1 ring-ink-200"
            >
              <option value="">All financing</option>
              <option value="equity">Equity</option>
              <option value="debt">Debt</option>
            </select>
          )}
          <select
            value={sort} onChange={(e) => update({ sort: e.target.value })} aria-label="Sort"
            className="h-10 rounded-full border-0 bg-ink-50 px-4 text-sm font-medium text-ink-800 ring-1 ring-ink-200"
          >
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <section className="container-page py-12">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-600">
            {data ? <><strong className="text-ink-950">{data.count}</strong> {venture ? 'venture' : 'project'}{data.count === 1 ? '' : 's'}</> : 'Loading…'}
            {q && <> matching “<strong className="text-ink-950">{q}</strong>”</>}
          </p>
          {hasFilters && (
            <button onClick={() => setParams(new URLSearchParams())} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-600 hover:text-ink-950">
              <X className="size-4" /> Clear filters
            </button>
          )}
        </div>

        <h2 className="sr-only">Results</h2>
        <div className={cn('grid gap-6 transition-opacity sm:grid-cols-2 lg:grid-cols-3', isFetching && data && 'opacity-60')}>
          {!data && Array.from({ length: 6 }).map((_, i) => <ProjectCardSkeleton key={i} />)}
          {data?.results.map((p) => <ProjectCard key={p.id} project={p} />)}
        </div>

        {data && data.results.length === 0 && (
          <EmptyState icon={<SearchX className="size-6" />} title={hasFilters ? 'Nothing matches those filters' : `No ${venture ? 'ventures' : 'projects'} yet`}>
            {hasFilters ? 'Try another search or category.' : (
              <div className="mt-4"><ButtonLink href={session.urls.create_project}>Be the first to list one</ButtonLink></div>
            )}
          </EmptyState>
        )}

        {data && data.num_pages > 1 && (
          <nav className="mt-14 flex items-center justify-center gap-2" aria-label="Pagination">
            <PageBtn disabled={page <= 1} onClick={() => update({ page: String(page - 1) })} label="Previous"><ChevronLeft className="size-4" /></PageBtn>
            {Array.from({ length: data.num_pages }, (_, i) => i + 1)
              .filter((n) => n === 1 || n === data.num_pages || Math.abs(n - page) <= 1)
              .map((n, i, arr) => (
                <span key={n} className="flex items-center gap-2">
                  {i > 0 && n - arr[i - 1] > 1 && <span className="text-ink-400">…</span>}
                  <PageBtn active={n === page} onClick={() => update({ page: String(n) })} label={`Page ${n}`}>{n}</PageBtn>
                </span>
              ))}
            <PageBtn disabled={page >= data.num_pages} onClick={() => update({ page: String(page + 1) })} label="Next"><ChevronRight className="size-4" /></PageBtn>
          </nav>
        )}
      </section>
    </>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn('shrink-0 rounded-full px-4 py-2 text-sm font-medium transition',
        active ? 'bg-ink-950 text-white' : 'bg-ink-50 text-ink-700 ring-1 ring-ink-200 hover:bg-ink-100')}
    >
      {children}
    </button>
  )
}

function PageBtn({ active, disabled, onClick, label, children }: {
  active?: boolean; disabled?: boolean; onClick: () => void; label: string; children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick} disabled={disabled} aria-label={label} aria-current={active ? 'page' : undefined}
      className={cn('flex size-10 items-center justify-center rounded-full text-sm font-semibold transition disabled:opacity-40',
        active ? 'bg-ink-950 text-white' : 'bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50')}
    >
      {children}
    </button>
  )
}

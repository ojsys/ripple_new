import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus, Rocket } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/format'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/PageParts'
import { ListingRow, type ListingRowData } from './ListingRow'

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'project', label: 'Projects' },
  { key: 'venture', label: 'Ventures' },
] as const

export default function MyListings() {
  const { data } = useQuery({ queryKey: ['my-listings'], queryFn: () => api<{ results: ListingRowData[] }>('/founder/listings/') })
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('all')
  const rows = (data?.results ?? []).filter((l) => tab === 'all' || l.listing_type === tab)

  return (
    <>
      <PageHeader eyebrow="Founder" title="My listings" subtitle="Manage your projects and ventures."
        action={<ButtonLink href="/projects/create/"><Plus className="size-4" /> New listing</ButtonLink>} />
      <div className="container-page space-y-6 py-10">
        <h2 className="sr-only">Your listings</h2>
        <div role="tablist" className="inline-flex rounded-full bg-ink-100 p-1">
          {TABS.map((t) => {
            const count = (data?.results ?? []).filter((l) => t.key === 'all' || l.listing_type === t.key).length
            return (
              <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                className={cn('rounded-full px-4 py-1.5 text-sm font-semibold transition', tab === t.key ? 'bg-white text-ink-950 shadow-sm' : 'text-ink-600 hover:text-ink-900')}>
                {t.label} {data && <span className="text-ink-400">{count}</span>}
              </button>
            )
          })}
        </div>
        {!data && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-3xl" />)}</div>}
        {data && rows.length === 0 && (
          <EmptyState icon={<Rocket className="size-6" />} title={tab === 'all' ? 'No listings yet' : `No ${tab}s yet`}>
            Create a project for donations or a venture for investment.
            <div className="mt-5"><ButtonLink href="/projects/create/">Create a listing</ButtonLink></div>
          </EmptyState>
        )}
        {rows.length > 0 && <ul className="space-y-3">{rows.map((l) => <ListingRow key={l.id} item={l} />)}</ul>}
      </div>
    </>
  )
}

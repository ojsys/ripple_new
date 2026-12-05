import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { EyeOff, Gift, HandHeart, MessageSquare } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDate, formatUSD } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import { ButtonLink } from '@/components/ui/Button'
import { Badge, EmptyState, Progress, Skeleton } from '@/components/ui/misc'
import { PageHeader, StatCard } from '@/components/PageParts'

type Donation = {
  id: number; amount: number; created_at: string; is_anonymous: boolean; message: string | null; reward: string | null
  project: { title: string; slug: string; image: string | null; percent_funded: number }
}
type Data = { results: Donation[]; total_usd: number; projects_supported: number }

export default function MyDonations() {
  const { data } = useQuery({ queryKey: ['my-donations'], queryFn: () => api<Data>('/me/donations/') })

  return (
    <>
      <PageHeader eyebrow="Your giving" title="My donations" subtitle="Every project you've backed, and how it's doing."
        action={<ButtonLink href="/projects/">Find a project</ButtonLink>} />
      <div className="container-page space-y-8 py-10">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Total donated" value={data ? formatUSD(data.total_usd) : null} />
          <StatCard label="Projects supported" value={data ? String(data.projects_supported) : null} />
          <StatCard label="Donations" value={data ? String(data.results.length) : null} />
        </div>

        {!data && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}</div>}
        {data && data.results.length === 0 && (
          <EmptyState icon={<HandHeart className="size-6" />} title="No donations yet">
            When you back a project, it shows up here.
            <div className="mt-5"><ButtonLink href="/projects/">Browse projects</ButtonLink></div>
          </EmptyState>
        )}
        {data && data.results.length > 0 && (
          <ul className="space-y-3">
            {data.results.map((d) => (
              <li key={d.id}>
                <Link to={`/projects/${d.project.slug}/`} className="group flex flex-col gap-4 rounded-3xl bg-white p-4 ring-1 ring-ink-100 transition hover:shadow-card sm:flex-row sm:items-center sm:p-5">
                  <img loading="lazy" decoding="async" src={d.project.image || fallbackFor(d.id)} alt="" className="h-36 w-full rounded-2xl object-cover sm:size-20" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-ink-950 group-hover:text-brand-700">{d.project.title}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                      <span>{formatDate(d.created_at)}</span>
                      {d.reward && <Badge tone="brand"><Gift className="size-3" />{d.reward}</Badge>}
                      {d.is_anonymous && <Badge><EyeOff className="size-3" />Anonymous</Badge>}
                    </div>
                    {d.message && <p className="mt-2 flex items-start gap-1.5 text-sm text-ink-600"><MessageSquare className="mt-0.5 size-3.5 shrink-0" /><span className="line-clamp-1">{d.message}</span></p>}
                  </div>
                  <div className="sm:w-48 sm:text-right">
                    <p className="font-display text-xl font-bold text-ink-950">{formatUSD(d.amount)}</p>
                    <Progress value={d.project.percent_funded} className="mt-2 h-1.5" />
                    <p className="mt-1 text-xs text-ink-500">Project {Math.round(d.project.percent_funded)}% funded</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

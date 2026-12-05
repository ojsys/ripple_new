import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Clock, GraduationCap, Inbox, Plus, Sparkles } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDate, formatUSD } from '@/lib/format'
import { ButtonLink } from '@/components/ui/Button'
import { Badge, Progress, Skeleton } from '@/components/ui/misc'
import { SmartLink } from '@/components/ui/SmartLink'
import { StatCard } from '@/components/PageParts'
import { ProjectCard } from '@/components/ProjectCard'
import { ListingRow, type ListingRowData } from '@/pages/founder/ListingRow'
import type { ProjectCard as Card } from '@/lib/types'

type FounderData = {
  role: 'founder'; first_name: string; is_srt_partner: boolean
  stats: { listings: number; live: number; donations_usd: number; investment_usd: number; available_usd: number; withdrawn_usd: number; pending_investments: number; pending_review: number }
  listings: ListingRowData[]
  lms: { course: string; progress: number; url: string } | null
}
type BackerData = {
  role: 'investor' | 'donor'; first_name: string; is_srt_partner: boolean
  stats: { count: number; total_usd: number; active?: number; pending?: number; projects?: number }
  recent: { id: number; title: string; slug: string; amount: number; status: string; status_label: string; created_at: string }[]
  recommended: Card[]
}
type Data = FounderData | BackerData | { redirect: string }

export default function Dashboard() {
  const { data } = useQuery({ queryKey: ['dashboard'], queryFn: () => api<Data>('/dashboard/') })
  useEffect(() => { if (data && 'redirect' in data) window.location.replace(data.redirect) }, [data])

  if (!data || 'redirect' in data) {
    return <div className="container-page space-y-6 py-12"><Skeleton className="h-28 rounded-3xl" /><div className="grid gap-4 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}</div><Skeleton className="h-80 rounded-3xl" /></div>
  }
  return data.role === 'founder' ? <FounderDashboard data={data} /> : <BackerDashboard data={data} />
}

function Hero({ name, subtitle, action }: { name: string; subtitle: string; action: React.ReactNode }) {
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  return (
    <div className="relative overflow-hidden bg-ink-950">
      <div className="absolute -right-24 -top-24 size-96 rounded-full bg-brand-500/20 blur-3xl" />
      <div className="container-page relative flex flex-col justify-between gap-6 py-10 sm:flex-row sm:items-end lg:py-14">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-300">Dashboard</p>
          <h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">{greeting}, {name}</h1>
          <p className="mt-2 text-ink-300">{subtitle}</p>
        </div>
        {action}
      </div>
    </div>
  )
}

function SrtPromo() {
  return (
    <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-br from-brand-50 to-emerald-50 p-6 ring-1 ring-brand-100 sm:flex-row sm:items-center">
      <div className="flex gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white text-brand-700 shadow-sm"><Sparkles className="size-6" /></span>
        <div>
          <p className="font-bold text-ink-950">Become an SRT partner</p>
          <p className="text-sm text-ink-600">Invest in vetted ventures with SRT tokens and earn returns.</p>
        </div>
      </div>
      <ButtonLink href="/srt/become-partner/" variant="secondary" size="sm">Learn more</ButtonLink>
    </div>
  )
}

function FounderDashboard({ data }: { data: FounderData }) {
  const s = data.stats
  return (
    <>
      <Hero name={data.first_name} subtitle="Here's how your listings are doing."
        action={<ButtonLink href="/projects/create/" variant="white"><Plus className="size-4" /> New listing</ButtonLink>} />
      <div className="container-page space-y-8 py-10">
        {(s.pending_investments > 0 || s.pending_review > 0) && (
          <div className="grid gap-3 sm:grid-cols-2">
            {s.pending_investments > 0 && (
              <Link to="/my-ventures/pending-investments/" className="group flex items-center gap-4 rounded-2xl bg-indigo-50 p-4 ring-1 ring-indigo-100 transition hover:ring-indigo-300">
                <span className="flex size-10 items-center justify-center rounded-xl bg-indigo-600 text-white"><Inbox className="size-5" /></span>
                <span className="flex-1 text-sm"><strong className="block text-ink-950">{s.pending_investments} investment{s.pending_investments === 1 ? '' : 's'} waiting for you</strong><span className="text-ink-600">Approve or decline to release funds.</span></span>
                <ArrowRight className="size-5 text-indigo-600 transition group-hover:translate-x-0.5" />
              </Link>
            )}
            {s.pending_review > 0 && (
              <div className="flex items-center gap-4 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-100">
                <span className="flex size-10 items-center justify-center rounded-xl bg-amber-500 text-white"><Clock className="size-5" /></span>
                <span className="text-sm"><strong className="block text-ink-950">{s.pending_review} listing{s.pending_review === 1 ? '' : 's'} in review</strong><span className="text-ink-600">Our team usually reviews within 2–3 working days.</span></span>
              </div>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Live listings" value={`${s.live} of ${s.listings}`} />
          <StatCard label="Donations raised" value={formatUSD(s.donations_usd)} />
          <StatCard label="Investment raised" value={formatUSD(s.investment_usd)} hint="Direct and SRT" />
          <StatCard label="Available to withdraw" value={formatUSD(s.available_usd)} hint={`${formatUSD(s.withdrawn_usd)} withdrawn so far`} />
        </div>

        {data.lms && (
          <div className="flex flex-col gap-4 rounded-3xl bg-white p-6 ring-1 ring-ink-100 sm:flex-row sm:items-center">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-700"><GraduationCap className="size-6" /></span>
            <div className="flex-1">
              <p className="font-bold text-ink-950">{data.lms.course}</p>
              <Progress value={data.lms.progress} className="mt-2 max-w-md" />
              <p className="mt-1 text-xs text-ink-500">{Math.round(data.lms.progress)}% complete</p>
            </div>
            <ButtonLink href={data.lms.url} size="sm">{data.lms.progress === 0 ? 'Start learning' : 'Continue'}</ButtonLink>
          </div>
        )}

        <section>
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-xl font-bold text-ink-950">Your listings</h2>
            <Link to="/my-projects/" className="text-sm font-semibold text-brand-700 hover:underline">View all</Link>
          </div>
          {data.listings.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-ink-300 p-10 text-center">
              <p className="font-semibold text-ink-900">Start your first listing</p>
              <p className="mt-1 text-sm text-ink-500">Raise donations for a project or investment for your venture.</p>
              <ButtonLink href="/projects/create/" className="mt-5"><Plus className="size-4" /> Create a listing</ButtonLink>
            </div>
          ) : (
            <ul className="space-y-3">{data.listings.map((l) => <ListingRow key={l.id} item={l} />)}</ul>
          )}
        </section>

        {!data.is_srt_partner && <SrtPromo />}
      </div>
    </>
  )
}

function BackerDashboard({ data }: { data: BackerData }) {
  const investor = data.role === 'investor'
  const s = data.stats
  return (
    <>
      <Hero name={data.first_name} subtitle={investor ? 'Your portfolio at a glance.' : 'The difference you are making.'}
        action={<ButtonLink href={investor ? '/ventures/' : '/projects/'} variant="white">{investor ? 'Explore ventures' : 'Find a project'}</ButtonLink>} />
      <div className="container-page space-y-10 py-10">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label={investor ? 'Total invested' : 'Total donated'} value={formatUSD(s.total_usd)} hint={investor ? 'Excludes rejected and refunded' : undefined} />
          <StatCard label={investor ? 'Investments' : 'Donations'} value={String(s.count)} />
          {investor
            ? <StatCard label="Awaiting founder" value={String(s.pending ?? 0)} hint={`${s.active ?? 0} active`} />
            : <StatCard label="Projects supported" value={String(s.projects ?? 0)} />}
        </div>

        <section>
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-xl font-bold text-ink-950">{investor ? 'Recent investments' : 'Recent donations'}</h2>
            <SmartLink href={investor ? '/my-investments/' : '/my-donations/'} className="text-sm font-semibold text-brand-700 hover:underline">View all</SmartLink>
          </div>
          {data.recent.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-ink-300 p-8 text-center text-sm text-ink-500">
              Nothing yet. {investor ? 'Investments appear here once payment is confirmed.' : 'Back a project and it will show up here.'}
            </p>
          ) : (
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
              {data.recent.map((r) => (
                <li key={r.id}>
                  <Link to={`/projects/${r.slug}/`} className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-ink-50/60">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink-950">{r.title}</span>
                      <span className="text-xs text-ink-500">{formatDate(r.created_at)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      {investor && <Badge tone={r.status === 'rejected' ? 'red' : r.status === 'pending_approval' ? 'amber' : 'brand'}>{r.status_label}</Badge>}
                      <span className="font-display font-bold text-ink-950">{formatUSD(r.amount)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {data.recommended.length > 0 && (
          <section>
            <h2 className="mb-4 text-xl font-bold text-ink-950">{investor ? 'Ventures raising now' : 'Projects you might like'}</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{data.recommended.map((p) => <ProjectCard key={p.id} project={p} />)}</div>
          </section>
        )}

        {!data.is_srt_partner && <SrtPromo />}
      </div>
    </>
  )
}

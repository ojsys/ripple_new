import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft, Calendar, Check, Clock, Coins, Gift, Link2, MapPin, Megaphone, Pencil, PieChart,
  Plus, Share2, Target, Users,
} from 'lucide-react'
import { api, ApiError } from '@/lib/api'
import type { ProjectDetail as Detail } from '@/lib/types'
import { session } from '@/lib/session'
import { cn, formatDate, formatUSD, richText, titleCase } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import { ButtonLink } from '@/components/ui/Button'
import { SmartLink } from '@/components/ui/SmartLink'
import { Avatar, Badge, EmptyState, Progress, Skeleton } from '@/components/ui/misc'
import { ProjectCard } from '@/components/ProjectCard'
import NotFound from './NotFound'

function embedUrl(url: string | null) {
  if (!url) return null
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/)
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`
  const vimeo = url.match(/vimeo\.com\/(\d+)/)
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`
  return null
}

export default function ProjectDetail() {
  const { slug } = useParams()
  const { data: p, error, isLoading } = useQuery({
    queryKey: ['project', slug],
    queryFn: () => api<Detail>(`/projects/${slug}/`),
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  })

  if (error instanceof ApiError && error.status === 404) return <NotFound />
  if (isLoading || !p) return <DetailSkeleton />

  const venture = p.listing_type === 'venture'
  const video = embedUrl(p.video_url)

  return (
    <>
      <div className="border-b border-ink-100 bg-ink-50/60">
        <div className="container-page py-8 lg:py-10">
          <Link to={venture ? '/ventures/' : '/projects/'} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
            <ArrowLeft className="size-4" /> All {venture ? 'ventures' : 'projects'}
          </Link>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Badge tone={venture ? 'venture' : 'brand'}>{venture ? 'Venture' : 'Project'}</Badge>
            {p.category && <Badge>{p.category}</Badge>}
            {venture && p.financing_type && <Badge tone="venture">{titleCase(p.financing_type)} financing</Badge>}
            {p.status !== 'approved' && <Badge tone={p.status === 'rejected' ? 'red' : 'amber'}>{titleCase(p.status)}</Badge>}
          </div>
          {venture && p.company_name && <p className="mt-4 font-semibold text-indigo-600">{p.company_name}</p>}
          <h1 className="mt-2 max-w-4xl text-3xl font-extrabold text-ink-950 sm:text-5xl">{p.title}</h1>
          {p.short_description && <p className="mt-4 max-w-3xl text-lg text-ink-600">{p.short_description}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-ink-600">
            <span className="flex items-center gap-2">
              <Avatar src={p.creator.avatar} name={p.creator.name} className="size-7 text-[10px]" />
              by <strong className="text-ink-900">{p.creator.name}</strong>
            </span>
            {p.location && <span className="flex items-center gap-1.5"><MapPin className="size-4" />{p.location}</span>}
            <span className="flex items-center gap-1.5"><Calendar className="size-4" />Launched {formatDate(p.created_at)}</span>
          </div>
        </div>
      </div>

      <div className="container-page grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:py-12">
        <div className="min-w-0">
          <div className="overflow-hidden rounded-3xl bg-ink-100 shadow-card">
            {video ? (
              <iframe src={video} title={p.title} className="aspect-video w-full" allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen />
            ) : (
              <img fetchPriority="high" src={p.image || fallbackFor(p.id)} alt={p.title} className="aspect-[16/9] w-full object-cover" />
            )}
          </div>

          <div className="lg:hidden"><FundingCard p={p} /></div>

          <Tabs p={p} />
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-5">
            <FundingCard p={p} />
            <CreatorCard p={p} />
          </div>
        </aside>
      </div>

      {p.related.length > 0 && (
        <section className="border-t border-ink-100 bg-ink-50/60 py-16">
          <div className="container-page">
            <h2 className="text-2xl font-bold text-ink-950">More {p.category ? `in ${p.category}` : 'like this'}</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {p.related.map((r) => <ProjectCard key={r.id} project={r} />)}
            </div>
          </div>
        </section>
      )}
    </>
  )
}

function FundingCard({ p }: { p: Detail }) {
  const venture = p.listing_type === 'venture'
  const ended = p.days_remaining === 0
  const [copied, setCopied] = useState(false)

  async function share() {
    const url = window.location.href
    if (navigator.share) {
      try { await navigator.share({ title: p.title, url }) } catch { /* dismissed */ }
    } else {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="mt-6 rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100 lg:mt-0">
      <p className="font-display text-4xl font-extrabold text-ink-950">{formatUSD(p.total_raised)}</p>
      <p className="mt-1 text-sm text-ink-600">{venture ? 'raised' : 'donated'} of {formatUSD(p.funding_goal)} goal</p>
      <Progress value={p.percent_funded} tone={venture ? 'venture' : 'brand'} className="mt-5 h-2.5" />

      <dl className="mt-6 grid grid-cols-3 divide-x divide-ink-100 text-center">
        <Stat icon={Target} value={`${Math.round(p.percent_funded)}%`} label="funded" />
        <Stat icon={Users} value={String(p.backers_count)} label={venture ? 'investors' : 'backers'} />
        <Stat icon={Clock} value={ended ? 'Ended' : String(p.days_remaining)} label={ended ? formatDate(p.deadline) : 'days left'} />
      </dl>

      <div className="mt-6 space-y-2.5">
        {p.status === 'approved' && !ended && !p.is_owner && (
          venture ? (
            <>
              <ButtonLink href={p.actions.invest} variant="venture" size="lg" className="w-full">Invest in this venture</ButtonLink>
              {p.actions.srt_invest && (
                <ButtonLink href={p.actions.srt_invest} variant="secondary" size="lg" className="w-full">
                  <Coins className="size-5 text-amber-500" /> Invest with SRT tokens
                </ButtonLink>
              )}
            </>
          ) : (
            <ButtonLink href={p.actions.pledge} size="lg" className="w-full">Back this project</ButtonLink>
          )
        )}
        {p.is_owner && (
          <div className="grid grid-cols-2 gap-2">
            {p.actions.edit && <ButtonLink href={p.actions.edit} variant="secondary"><Pencil className="size-4" /> Edit</ButtonLink>}
            {p.actions.add_update && <ButtonLink href={p.actions.add_update} variant="secondary"><Plus className="size-4" /> Post update</ButtonLink>}
          </div>
        )}
        {ended && !p.is_owner && (
          <p className="rounded-2xl bg-ink-50 px-4 py-3 text-center text-sm text-ink-600">This campaign has ended.</p>
        )}
        <button onClick={share} className="flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold text-ink-700 transition hover:bg-ink-50">
          {copied ? <><Check className="size-4 text-brand-600" /> Link copied</> : <><Share2 className="size-4" /> Share</>}
        </button>
      </div>
      {!session.user && p.status === 'approved' && !ended && (
        <p className="mt-3 text-center text-xs text-ink-500">
          You'll need to <a href={`${session.urls.login}?next=${encodeURIComponent(window.location.pathname)}`} className="font-semibold text-brand-700 hover:underline">log in</a> to {venture ? 'invest' : 'back this project'}.
        </p>
      )}
    </div>
  )
}

function Stat({ icon: Icon, value, label }: { icon: typeof Target; value: string; label: string }) {
  return (
    <div className="px-2">
      <Icon className="mx-auto size-4 text-ink-400" />
      <dd className="mt-1.5 font-display text-xl font-bold text-ink-950">{value}</dd>
      <dt className="text-xs text-ink-500">{label}</dt>
    </div>
  )
}

function CreatorCard({ p }: { p: Detail }) {
  return (
    <div className="rounded-3xl bg-ink-50 p-6">
      <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Founder</p>
      <div className="mt-3 flex items-center gap-3">
        <Avatar src={p.creator.avatar} name={p.creator.name} className="size-12 text-sm" />
        <div>
          <p className="font-semibold text-ink-950">{p.creator.name}</p>
          {p.location && <p className="text-sm text-ink-500">{p.location}</p>}
        </div>
      </div>
    </div>
  )
}

function Tabs({ p }: { p: Detail }) {
  const venture = p.listing_type === 'venture'
  const tabs = [
    { id: 'story', label: venture ? 'Overview' : 'Story' },
    ...(venture ? [{ id: 'terms', label: 'Investment terms' }] : []),
    { id: 'updates', label: 'Updates', count: p.updates.length },
    ...(!venture && p.rewards.length ? [{ id: 'rewards', label: 'Rewards', count: p.rewards.length }] : []),
  ]
  const [tab, setTab] = useState(tabs[0].id)

  return (
    <div className="mt-10">
      <div className="flex gap-1 overflow-x-auto border-b border-ink-100 [scrollbar-width:none]" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={cn('-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition',
              tab === t.id ? (venture ? 'border-indigo-600 text-indigo-700' : 'border-brand-600 text-brand-700') : 'border-transparent text-ink-500 hover:text-ink-900')}
          >
            {t.label}
            {'count' in t && t.count !== undefined && <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs text-ink-600">{t.count}</span>}
          </button>
        ))}
      </div>

      <div className="pt-8">
        {tab === 'story' && <div className={richText} dangerouslySetInnerHTML={{ __html: p.description }} />}
        {tab === 'terms' && <Terms p={p} />}
        {tab === 'updates' && (
          p.updates.length ? (
            <ol className="relative space-y-8 border-l border-ink-200 pl-8">
              {p.updates.map((u) => (
                <li key={u.id} className="relative">
                  <span className="absolute -left-[41px] flex size-5 items-center justify-center rounded-full bg-white ring-4 ring-white">
                    <span className={cn('size-2.5 rounded-full', venture ? 'bg-indigo-500' : 'bg-brand-500')} />
                  </span>
                  <time className="text-sm text-ink-500">{formatDate(u.created_at)}</time>
                  <h3 className="mt-1 text-xl font-bold text-ink-950">{u.title}</h3>
                  <div className={cn(richText, 'mt-3')} dangerouslySetInnerHTML={{ __html: u.content }} />
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState icon={<Megaphone className="size-6" />} title="No updates yet">The founder hasn't posted any updates yet.</EmptyState>
          )
        )}
        {tab === 'rewards' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {p.rewards.map((r) => (
              <SmartLink key={r.id} href={`${p.actions.pledge}?reward=${r.id}`} className="group rounded-2xl p-6 ring-1 ring-ink-200 transition hover:ring-brand-400 hover:shadow-card">
                <div className="flex items-center justify-between">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Gift className="size-5" /></span>
                  <span className="font-display text-xl font-bold text-ink-950">{formatUSD(r.amount)}+</span>
                </div>
                <h3 className="mt-4 font-bold text-ink-950">{r.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{r.description}</p>
                <span className="mt-4 inline-block text-sm font-semibold text-brand-700 group-hover:underline">Select this reward</span>
              </SmartLink>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Terms({ p }: { p: Detail }) {
  const rows: [string, string | null][] = [
    ['Financing type', p.financing_type ? `${titleCase(p.financing_type)} financing` : null],
    ['Funding goal', formatUSD(p.funding_goal)],
    ...(p.financing_type === 'equity'
      ? ([['Equity offered', p.equity_offered ? `${p.equity_offered}%` : null], ['Valuation', p.valuation ? formatUSD(p.valuation) : null]] as [string, string | null][])
      : ([['Interest rate', p.interest_rate ? `${p.interest_rate}% p.a.` : null], ['Repayment period', p.repayment_period_months ? `${p.repayment_period_months} months` : null]] as [string, string | null][])),
    ['Stage', p.stage ? titleCase(p.stage) : null],
    ['Risk level', p.risk_level ? titleCase(p.risk_level) : null],
    ['Deadline', formatDate(p.deadline)],
  ]
  const srt: [string, string | null][] = p.srt_enabled ? [
    ['Expected return', p.expected_return_rate ? `${p.expected_return_rate}% p.a.` : null],
    ['Duration', p.investment_duration_months ? `${p.investment_duration_months} months` : null],
    ['Minimum', p.minimum_investment ? `${p.minimum_investment} SRT` : null],
    ['Maximum', p.maximum_investment ? `${p.maximum_investment} SRT` : null],
  ] : []

  return (
    <div className="space-y-8">
      <TermsTable title="Deal terms" icon={PieChart} rows={rows} />
      {srt.some(([, v]) => v) && <TermsTable title="SRT token investment" icon={Coins} rows={srt} />}
      {p.use_of_funds && (
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold text-ink-950"><Link2 className="size-5 text-indigo-500" /> Use of funds</h3>
          <p className="mt-3 whitespace-pre-line leading-relaxed text-ink-700">{p.use_of_funds}</p>
        </div>
      )}
      <p className="rounded-2xl bg-amber-50 p-4 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-200">
        Investing in early-stage companies is risky. You could lose some or all of your money. Read the{' '}
        <a href={session.urls.investor_terms} className="font-semibold underline">investor terms</a> before you invest.
      </p>
    </div>
  )
}

function TermsTable({ title, icon: Icon, rows }: { title: string; icon: typeof Coins; rows: [string, string | null][] }) {
  return (
    <div>
      <h3 className="flex items-center gap-2 text-lg font-bold text-ink-950"><Icon className="size-5 text-indigo-500" /> {title}</h3>
      <dl className="mt-4 grid overflow-hidden rounded-2xl ring-1 ring-ink-200 sm:grid-cols-2">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b border-ink-100 px-5 py-4 sm:odd:border-r">
            <dt className="text-sm text-ink-500">{k}</dt>
            <dd className="text-right text-sm font-semibold text-ink-950">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="container-page py-12">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="mt-6 h-12 w-2/3" />
      <Skeleton className="mt-4 h-5 w-1/2" />
      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_380px]">
        <Skeleton className="aspect-video rounded-3xl" />
        <Skeleton className="h-80 rounded-3xl" />
      </div>
    </div>
  )
}

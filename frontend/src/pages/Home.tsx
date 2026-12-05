import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Coins, HandHeart, Lightbulb, Play, Quote, Rocket,
  ShieldCheck, Sparkles, Star, TrendingUp,
} from 'lucide-react'
import { api } from '@/lib/api'
import type { HomeData, ProjectCard as Card } from '@/lib/types'
import { session } from '@/lib/session'
import { cn } from '@/lib/format'
import { stock } from '@/lib/stock'
import { ButtonLink } from '@/components/ui/Button'
import { SmartLink } from '@/components/ui/SmartLink'
import { Avatar, EmptyState, SectionHeading } from '@/components/ui/misc'
import { ProjectCard, ProjectCardSkeleton } from '@/components/ProjectCard'

export default function Home() {
  const { data } = useQuery({ queryKey: ['home'], queryFn: () => api<HomeData>('/home/') })

  return (
    <>
      <Hero data={data} />
      <Audiences />
      {(!data || data.featured.show) && <Featured data={data} />}
      {data?.how_it_works.show && <HowItWorks data={data.how_it_works} />}
      {data?.srt.show && <SrtSection data={data.srt} />}
      {data?.incubator.show && <Incubator data={data.incubator} />}
      {data?.alumni.show && data.alumni.items.length > 0 && <Alumni items={data.alumni.items} />}
      {data?.testimonials.show && data.testimonials.items.length > 0 && <Testimonials data={data.testimonials} />}
      {data?.partners.show && data.partners.items.length > 0 && <Partners data={data.partners} />}
      {data?.cta.show && <FinalCta data={data.cta} />}
    </>
  )
}

/* ---------------------------------------------------------------- Hero */

function Hero({ data }: { data?: HomeData }) {
  const hero = data?.hero
  return (
    <section className="relative isolate overflow-hidden bg-ink-950">
      <img
        fetchPriority="high" src={hero?.background || stock.heroFounders} alt=""
        className="absolute inset-0 -z-20 size-full object-cover object-[center_30%] opacity-60"
      />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-ink-950 via-ink-950/85 to-ink-950/30" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-ink-950 to-transparent" />
      <Ripples />

      <div className="container-page pb-28 pt-40 lg:pb-36 lg:pt-48">
        <div className="max-w-2xl animate-fade-up">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-medium text-brand-200 ring-1 ring-white/15 backdrop-blur">
            <Sparkles className="size-4" /> Crowdfunding, ventures and SRT tokens in one place
          </p>
          <h1 className="mt-6 text-4xl font-extrabold leading-[1.05] text-white sm:text-6xl lg:text-7xl">
            {hero ? hero.title : <span className="invisible">Empowering African Startups</span>}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-200 sm:text-xl">
            {hero?.subtitle}
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href={hero?.primary.href || '/projects/'} size="lg" variant="white">
              {hero?.primary.text || 'Explore projects'} <ArrowRight className="size-5" />
            </ButtonLink>
            <ButtonLink href={hero?.secondary.href || session.urls.create_project} size="lg" variant="outline-white">
              {hero?.secondary.text || 'Start a project'}
            </ButtonLink>
          </div>
          <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-ink-300">
            <span className="flex items-center gap-2"><ShieldCheck className="size-4 text-brand-400" /> Every listing reviewed</span>
            <span className="flex items-center gap-2"><BadgeCheck className="size-4 text-brand-400" /> Secure Paystack payments</span>
            <span className="flex items-center gap-2"><TrendingUp className="size-4 text-brand-400" /> Transparent progress</span>
          </div>
        </div>
      </div>

      {data && data.stats.length > 0 && (
        <div className="relative border-t border-white/10 bg-white/5 backdrop-blur-md">
          <dl className="container-page grid grid-cols-2 divide-white/10 lg:grid-cols-4 lg:divide-x">
            {data.stats.map((s) => (
              <div key={s.label} className="px-2 py-7 lg:px-8">
                <dt className="text-sm text-ink-300">{s.label}</dt>
                <dd className="mt-1 font-display text-3xl font-bold text-white lg:text-4xl">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  )
}

/** Concentric "ripple" rings: the brand motif. */
function Ripples({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('pointer-events-none absolute -right-40 top-1/2 -z-10 hidden -translate-y-1/2 lg:block', className)}>
      {[280, 440, 600, 760].map((s, i) => (
        <span
          key={s}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand-300"
          style={{ width: s, height: s, opacity: 0.22 - i * 0.045 }}
        />
      ))}
    </div>
  )
}

/* ---------------------------------------------------------------- Audiences */

function Audiences() {
  const { urls } = session
  const items = [
    {
      icon: HandHeart, tone: 'bg-rose-50 text-rose-600', title: 'Back a project',
      body: 'Donate to community-driven projects and follow their progress through founder updates.',
      href: '/projects/', cta: 'Browse projects',
    },
    {
      icon: TrendingUp, tone: 'bg-indigo-50 text-indigo-600', title: 'Invest in ventures',
      body: 'Take equity or debt positions in vetted African startups, with clear terms up front.',
      href: '/ventures/', cta: 'See ventures',
    },
    {
      icon: Rocket, tone: 'bg-brand-50 text-brand-700', title: 'Raise as a founder',
      body: 'List your project or venture, reach backers across the continent, and withdraw funds as you grow.',
      href: urls.create_project, cta: 'Start a listing',
    },
    {
      icon: Coins, tone: 'bg-amber-50 text-amber-700', title: 'Partner with SRT',
      body: 'Buy StartUp Ripple Tokens and spread them across a curated portfolio of ventures.',
      href: urls.become_partner, cta: 'Become a partner',
    },
  ]
  return (
    <section className="py-24">
      <div className="container-page">
        <SectionHeading eyebrow="One platform, four ways in" title="Whatever your role, there's a place for you" />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(({ icon: Icon, ...i }) => (
            <SmartLink
              key={i.title} href={i.href}
              className="group flex flex-col rounded-3xl bg-white p-7 ring-1 ring-ink-100 transition duration-300 hover:-translate-y-1 hover:shadow-lift"
            >
              <span className={cn('flex size-12 items-center justify-center rounded-2xl', i.tone)}><Icon className="size-6" /></span>
              <h3 className="mt-6 text-xl font-bold text-ink-950">{i.title}</h3>
              <p className="mt-2 flex-1 leading-relaxed text-ink-600">{i.body}</p>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-900 group-hover:text-brand-700">
                {i.cta} <ArrowRight className="size-4 transition group-hover:translate-x-1" />
              </span>
            </SmartLink>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- Featured */

function Featured({ data }: { data?: HomeData }) {
  const [tab, setTab] = useState<'projects' | 'ventures'>('projects')
  const items: Card[] | undefined = data?.featured[tab]
  return (
    <section className="bg-ink-50/70 py-24">
      <div className="container-page">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <SectionHeading
            align="left" eyebrow="Featured"
            title={data?.featured.title || 'Featured listings'}
            subtitle={data?.featured.subtitle}
          />
          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-full bg-white p-1 ring-1 ring-ink-200">
              {(['projects', 'ventures'] as const).map((t) => (
                <button
                  key={t} onClick={() => setTab(t)}
                  className={cn('rounded-full px-5 py-2 text-sm font-semibold capitalize transition',
                    tab === t ? (t === 'ventures' ? 'bg-indigo-600 text-white' : 'bg-ink-950 text-white') : 'text-ink-600 hover:text-ink-950')}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {!items && Array.from({ length: 3 }).map((_, i) => <ProjectCardSkeleton key={i} />)}
          {items?.map((p) => <ProjectCard key={p.id} project={p} />)}
        </div>
        {items && items.length === 0 && (
          <EmptyState icon={<Lightbulb className="size-6" />} title={`No ${tab} listed yet`}>
            New {tab} appear here once our team approves them.
          </EmptyState>
        )}
        <div className="mt-12 text-center">
          <ButtonLink href={tab === 'ventures' ? '/ventures/' : '/projects/'} variant="secondary">
            View all {tab} <ArrowRight className="size-4" />
          </ButtonLink>
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- How it works */

const DEFAULT_STEPS = [
  { title: 'Create your listing', description: 'Tell your story, set a goal, and choose donations or investment.' },
  { title: 'Get reviewed', description: 'Our team checks every listing before it goes live, to protect backers.' },
  { title: 'Raise funds', description: 'Backers support you through secure payments or SRT tokens.' },
  { title: 'Grow and report', description: 'Withdraw funds, post updates, and keep your community close.' },
]

function HowItWorks({ data }: { data: HomeData['how_it_works'] }) {
  const steps = data.steps.length ? data.steps : DEFAULT_STEPS
  return (
    <section className="py-24">
      <div className="container-page grid items-center gap-16 lg:grid-cols-2">
        <div className="relative">
          <div className="overflow-hidden rounded-[2rem] shadow-lift">
            <img src={stock.founderLaptop} alt="Founder working on a laptop" className="aspect-[4/5] w-full object-cover sm:aspect-[4/3] lg:aspect-[4/5]" loading="lazy" />
          </div>
          <div className="absolute -bottom-6 -right-4 hidden max-w-xs rounded-2xl bg-white p-5 shadow-lift ring-1 ring-ink-100 sm:block lg:-right-10">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-brand-100 text-brand-700"><BadgeCheck className="size-5" /></span>
              <div>
                <p className="text-sm font-semibold text-ink-900">Listing approved</p>
                <p className="text-xs text-ink-500">Now visible to backers</p>
              </div>
            </div>
          </div>
        </div>
        <div>
          <SectionHeading align="left" eyebrow="How it works" title={data.title} subtitle={data.subtitle} />
          <ol className="mt-10 space-y-2">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-5 rounded-2xl p-4 transition hover:bg-ink-50">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink-950 font-display font-bold text-white">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-lg font-bold text-ink-950">{s.title}</h3>
                  <p className="mt-1 leading-relaxed text-ink-600">{s.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- SRT */

function SrtSection({ data }: { data: HomeData['srt'] }) {
  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-br from-indigo-950 via-ink-950 to-ink-950 py-24 text-white">
      <div aria-hidden className="absolute -left-32 top-0 -z-10 size-[520px] rounded-full bg-indigo-600/25 blur-3xl" />
      <div aria-hidden className="absolute -bottom-40 right-0 -z-10 size-[520px] rounded-full bg-brand-500/15 blur-3xl" />
      <div className="container-page grid items-center gap-16 lg:grid-cols-2">
        <div>
          <SectionHeading align="left" dark eyebrow="StartUp Ripple Tokens" title={data.title} subtitle={data.subtitle} />
          <div className="prose prose-invert mt-6 max-w-none prose-p:text-ink-300 prose-li:text-ink-300 prose-li:marker:text-brand-400 prose-strong:text-white" dangerouslySetInnerHTML={{ __html: data.description }} />
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {[
              ['Diversify', 'Spread tokens across many vetted ventures'],
              ['Earn returns', 'Debt and equity returns as ventures grow'],
              ['Stay in control', 'Track every position from your dashboard'],
              ['Withdraw', 'Cash out to your bank via Paystack'],
            ].map(([t, d]) => (
              <li key={t} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
                <p className="font-semibold text-white">{t}</p>
                <p className="mt-1 text-sm text-ink-400">{d}</p>
              </li>
            ))}
          </ul>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href={data.cta.href} size="lg" variant="white">{data.cta.text} <ArrowRight className="size-5" /></ButtonLink>
            <ButtonLink href="/ventures/" size="lg" variant="outline-white">Browse ventures</ButtonLink>
          </div>
        </div>
        <div className="relative">
          <img
            src={data.image || stock.lagos} alt="" loading="lazy"
            className="aspect-[4/3] w-full rounded-[2rem] object-cover opacity-90 shadow-2xl ring-1 ring-white/10"
          />
          <div className="absolute -left-6 bottom-8 hidden w-64 rounded-2xl bg-white p-5 text-ink-900 shadow-lift sm:block">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Partner balance</p>
            <p className="mt-1 flex items-baseline gap-1.5 font-display text-3xl font-bold">12,500 <span className="text-sm font-semibold text-indigo-600">SRT</span></p>
            <div className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-brand-600"><TrendingUp className="size-4" /> Spread across 6 ventures</div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- Incubator */

function Incubator({ data }: { data: HomeData['incubator'] }) {
  const gallery = data.gallery.filter((g) => g.image).slice(0, 2)
  const images = [data.image || stock.accelerator, gallery[0]?.image || stock.team, gallery[1]?.image || stock.builder]
  return (
    <section className="py-24">
      <div className="container-page grid items-center gap-16 lg:grid-cols-2">
        <div className="order-2 grid grid-cols-2 gap-4 lg:order-1">
          <img src={images[0]!} alt="Accelerator cohort" loading="lazy" className="col-span-2 aspect-[16/9] w-full rounded-3xl object-cover" />
          <img src={images[1]!} alt="" loading="lazy" className="aspect-square w-full rounded-3xl object-cover" />
          <div className="relative">
            <img src={images[2]!} alt="" loading="lazy" className="aspect-square w-full rounded-3xl object-cover" />
            {data.youtube_url && (
              <a href={data.youtube_url} target="_blank" rel="noopener noreferrer" aria-label="Watch the accelerator video"
                className="absolute inset-0 flex items-center justify-center rounded-3xl bg-ink-950/30 transition hover:bg-ink-950/45">
                <span className="flex size-16 items-center justify-center rounded-full bg-white text-ink-950 shadow-lift"><Play className="ml-1 size-6 fill-current" /></span>
              </a>
            )}
          </div>
        </div>
        <div className="order-1 lg:order-2">
          <SectionHeading align="left" eyebrow="LaunchPadi Accelerator" title={data.title} subtitle={data.subtitle} />
          <div className="prose prose-slate mt-5 max-w-none prose-li:marker:text-brand-500" dangerouslySetInnerHTML={{ __html: data.description }} />
          <dl className="mt-8 grid grid-cols-2 gap-4">
            {data.stats.map((s) => (
              <div key={s.label} className="rounded-2xl bg-ink-50 p-5">
                <dd className="font-display text-3xl font-bold text-ink-950">{s.value}</dd>
                <dt className="mt-1 text-sm text-ink-600">{s.label}</dt>
              </div>
            ))}
          </dl>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href={data.cta.href} size="lg">{data.cta.text} <ArrowRight className="size-5" /></ButtonLink>
            <ButtonLink href={session.urls.incubator} size="lg" variant="secondary">Learn more</ButtonLink>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- Alumni */

function Alumni({ items }: { items: HomeData['alumni']['items'] }) {
  return (
    <section className="bg-ink-50/70 py-24">
      <div className="container-page">
        <SectionHeading eyebrow="Alumni" title="Founders who came through LaunchPadi" subtitle="Honest outcomes from our accelerator cohorts." />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((a) => (
            <div key={a.id} className="rounded-3xl bg-white p-6 ring-1 ring-ink-100">
              <div className="flex items-center gap-3">
                <Avatar src={a.photo} name={a.name} className="size-12 text-sm" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink-950">{a.name}</p>
                  <p className="truncate text-sm text-ink-500">{a.startup_name}</p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-ink-700">{a.outcome}</p>
              <div className="mt-4 flex flex-wrap gap-1.5 text-xs">
                <span className="rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">{a.outcome_tag_label}</span>
                {a.industry && <span className="rounded-full bg-ink-100 px-2 py-0.5 text-ink-600">{a.industry}</span>}
                {a.cohort && <span className="rounded-full bg-ink-100 px-2 py-0.5 text-ink-600">{a.cohort}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- Testimonials */

export function Testimonials({ data }: { data: { title: string; subtitle: string; items: HomeData['testimonials']['items'] } }) {
  const fallbacks = [stock.portrait1, stock.portrait2]
  const [first, ...rest] = data.items
  return (
    <section className="py-24">
      <div className="container-page">
        <SectionHeading eyebrow="Testimonials" title={data.title} subtitle={data.subtitle} />
        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          <figure className="relative flex flex-col overflow-hidden rounded-3xl bg-ink-950 p-8 text-white lg:row-span-2">
            <Quote className="size-10 text-brand-400" />
            <blockquote className="mt-6 flex-1 text-xl leading-relaxed text-ink-100 lg:text-2xl">“{first.content}”</blockquote>
            <figcaption className="mt-8 flex items-center gap-4">
              <img loading="lazy" decoding="async" src={first.image || fallbacks[0]} alt="" className="size-14 rounded-full object-cover ring-2 ring-white/20" />
              <div>
                <p className="font-semibold">{first.name}</p>
                <p className="text-sm text-ink-400">{[first.position, first.company].filter(Boolean).join(', ')}</p>
              </div>
            </figcaption>
          </figure>
          {rest.slice(0, 4).map((t, i) => (
            <figure key={t.id} className="flex flex-col rounded-3xl bg-white p-7 ring-1 ring-ink-100">
              <div className="flex gap-0.5 text-amber-400">
                {Array.from({ length: t.rating }).map((_, k) => <Star key={k} className="size-4 fill-current" />)}
              </div>
              <blockquote className="mt-4 flex-1 leading-relaxed text-ink-700">“{t.content}”</blockquote>
              <figcaption className="mt-6 flex items-center gap-3">
                <img loading="lazy" decoding="async" src={t.image || fallbacks[(i + 1) % 2]} alt="" className="size-10 rounded-full object-cover" />
                <div>
                  <p className="text-sm font-semibold text-ink-950">{t.name}</p>
                  <p className="text-xs text-ink-500">{[t.position, t.company].filter(Boolean).join(', ')}</p>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- Partners */

function Partners({ data }: { data: HomeData['partners'] }) {
  return (
    <section className="border-y border-ink-100 py-16">
      <div className="container-page">
        <p className="text-center text-sm font-semibold uppercase tracking-[0.14em] text-ink-500">{data.title}</p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-14 gap-y-8">
          {data.items.map((p) => {
            const img = p.logo && <img loading="lazy" decoding="async" src={p.logo} alt={p.name} className="h-10 w-auto object-contain opacity-60 grayscale transition hover:opacity-100 hover:grayscale-0" />
            return p.url ? <a key={p.name} href={p.url} target="_blank" rel="noopener noreferrer">{img}</a> : <span key={p.name}>{img}</span>
          })}
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- Final CTA */

function FinalCta({ data }: { data: HomeData['cta'] }) {
  return (
    <section className="py-24">
      <div className="container-page">
        <div className="relative isolate overflow-hidden rounded-[2.5rem] bg-ink-950 px-6 py-20 text-center sm:px-16">
          <img src={stock.nightBridge} alt="" className="absolute inset-0 -z-20 size-full object-cover opacity-40" loading="lazy" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950 via-ink-950/70 to-brand-950/40" />
          <h2 className="mx-auto max-w-2xl text-3xl font-bold text-white sm:text-5xl">{data.title}</h2>
          <p className="mx-auto mt-5 max-w-xl text-lg text-ink-300">{data.subtitle}</p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <ButtonLink href={data.primary.href} size="lg" variant="white">{data.primary.text} <ArrowUpRight className="size-5" /></ButtonLink>
            <ButtonLink href={data.secondary.href} size="lg" variant="outline-white">{data.secondary.text}</ButtonLink>
          </div>
        </div>
      </div>
    </section>
  )
}

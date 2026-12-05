import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpen, CalendarClock, Check, Rocket, Users, X, Presentation } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, formatDate } from '@/lib/format'
import { stock } from '@/lib/stock'
import { ButtonLink } from '@/components/ui/Button'
import { SmartLink } from '@/components/ui/SmartLink'
import { Skeleton } from '@/components/ui/misc'

type Data = {
  hero_title: string; hero_subtitle: string; image: string | null
  stats: { value: string; label: string }[]
  pillars: { title: string; subtitle: string; items: { title: string; description: string; cta_text: string | null; cta_url: string | null }[] }
  curriculum: { title: string; subtitle: string; weeks: { week: number; title: string }[] }
  fit: { title: string; intro: string; good: string; not_good_label: string; not_good: string; look_for_title: string; look_for: { title: string; description: string }[] }
  process: { subtitle: string; steps: { number: number; title: string; description: string }[] }
  applications: { open: boolean; closed_reason: string | null; deadline: string | null; cta_title: string; cta_body: string }
}

const PILLAR_ICONS = [BookOpen, Users, Rocket, Presentation]
const listHtml = 'space-y-3 [&_li]:relative [&_li]:pl-7 [&_ul]:space-y-3 [&_li]:text-ink-700'

function ApplyButton({ a, light }: { a: Data['applications']; light?: boolean }) {
  return a.open
    ? <ButtonLink href="/incubator/apply/" size="lg" variant={light ? 'white' : 'primary'}>Apply now <ArrowRight className="size-4" /></ButtonLink>
    : <ButtonLink href="/cms/contact/" size="lg" variant={light ? 'outline-white' : 'secondary'}>Ask about the next cohort</ButtonLink>
}

export default function Incubator() {
  const { data } = useQuery({ queryKey: ['incubator'], queryFn: () => api<Data>('/programs/incubator/') })
  if (!data) return <div className="container-page space-y-6 py-16"><Skeleton className="h-96 rounded-3xl" /><Skeleton className="h-64 rounded-3xl" /></div>
  const a = data.applications
  return (
    <>
      <section className="relative overflow-hidden bg-ink-950">
        <img fetchPriority="high" src={data.image || stock.accelerator} alt="" className="absolute inset-0 size-full object-cover opacity-30" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/85 to-ink-950/30" />
        <div className="container-page relative py-20 lg:py-28">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-400">LaunchPadi Accelerator</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight text-white sm:text-5xl">{data.hero_title}</h1>
          <p className="mt-5 max-w-2xl text-lg text-ink-300">{data.hero_subtitle}</p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <ApplyButton a={a} light />
            <span className={cn('inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ring-1',
              a.open ? 'bg-brand-500/15 text-brand-300 ring-brand-400/30' : 'bg-white/5 text-ink-300 ring-white/10')}>
              <CalendarClock className="size-4" />
              {a.open ? (a.deadline ? `Applications close ${formatDate(a.deadline)}` : 'Applications open') : 'Applications closed'}
            </span>
          </div>
          <dl className="mt-14 grid max-w-3xl grid-cols-2 gap-6 border-t border-white/10 pt-8 sm:grid-cols-5">
            {data.stats.map((s) => (
              <div key={s.label}><dt className="sr-only">{s.label}</dt><dd className="font-display text-3xl font-extrabold text-white">{s.value}</dd><p className="text-sm text-ink-400">{s.label}</p></div>
            ))}
          </dl>
        </div>
      </section>

      <section className="container-page py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold text-ink-950 sm:text-4xl">{data.pillars.title}</h2>
          <p className="mt-3 text-lg text-ink-600">{data.pillars.subtitle}</p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {data.pillars.items.map((p, i) => {
            const Icon = PILLAR_ICONS[i % PILLAR_ICONS.length]
            return (
              <div key={p.title} className="flex flex-col rounded-3xl bg-white p-6 ring-1 ring-ink-100">
                <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Icon className="size-6" /></span>
                <h3 className="mt-5 text-lg font-bold text-ink-950">{p.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-600">{p.description}</p>
                {p.cta_url && p.cta_text && <SmartLink href={p.cta_url} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">{p.cta_text} <ArrowRight className="size-4" /></SmartLink>}
              </div>
            )
          })}
        </div>
      </section>

      <section className="bg-ink-950 py-20">
        <div className="container-page">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-extrabold text-white sm:text-4xl">{data.curriculum.title}</h2>
            <p className="mt-3 text-lg text-ink-300">{data.curriculum.subtitle}</p>
          </div>
          <ol className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {data.curriculum.weeks.map((w) => (
              <li key={w.week} className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10 transition hover:bg-white/10">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-400">Week {w.week}</p>
                <p className="mt-1.5 font-semibold text-white">{w.title}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="container-page grid gap-10 py-20 lg:grid-cols-2">
        <div>
          <h2 className="text-3xl font-extrabold text-ink-950">{data.fit.title}</h2>
          <p className="mt-3 text-ink-600">{data.fit.intro}</p>
          {data.fit.good && <div className={cn(listHtml, 'mt-8 [&_li]:before:absolute [&_li]:before:left-0 [&_li]:before:top-1 [&_li]:before:size-5 [&_li]:before:rounded-full [&_li]:before:bg-brand-100 [&_li]:before:content-["✓"] [&_li]:before:text-center [&_li]:before:text-xs [&_li]:before:font-bold [&_li]:before:leading-5 [&_li]:before:text-brand-700')} dangerouslySetInnerHTML={{ __html: data.fit.good }} />}
          {data.fit.not_good && (
            <div className="mt-8 rounded-3xl bg-ink-50 p-6">
              <p className="flex items-center gap-2 font-semibold text-ink-950"><X className="size-4 text-red-500" /> {data.fit.not_good_label}</p>
              <div className={cn(listHtml, 'mt-4 text-sm [&_li]:before:absolute [&_li]:before:left-1.5 [&_li]:before:top-2.5 [&_li]:before:size-1.5 [&_li]:before:rounded-full [&_li]:before:bg-ink-400 [&_li]:before:content-[""]')} dangerouslySetInnerHTML={{ __html: data.fit.not_good }} />
            </div>
          )}
        </div>
        <div className="h-fit rounded-3xl bg-brand-50 p-8">
          <h3 className="text-xl font-bold text-ink-950">{data.fit.look_for_title}</h3>
          <ul className="mt-6 space-y-5">
            {data.fit.look_for.map((l) => (
              <li key={l.title} className="flex gap-4">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-brand-700 ring-1 ring-brand-200"><Check className="size-4" /></span>
                <div><p className="font-semibold text-ink-950">{l.title}</p><p className="mt-0.5 text-sm text-ink-600">{l.description}</p></div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-ink-50/60 py-20">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-extrabold text-ink-950">How to apply</h2>
            <p className="mt-3 text-lg text-ink-600">{data.process.subtitle}</p>
          </div>
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.process.steps.map((s) => (
              <li key={s.number} className="rounded-3xl bg-white p-6 ring-1 ring-ink-100">
                <span className="font-display text-4xl font-extrabold text-brand-500">{String(s.number).padStart(2, '0')}</span>
                <h3 className="mt-3 font-bold text-ink-950">{s.title}</h3>
                <p className="mt-1.5 text-sm text-ink-600">{s.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="container-page py-20">
        <div className="flex flex-col items-center gap-6 rounded-[2rem] bg-brand-600 px-8 py-14 text-center text-white">
          <h2 className="text-3xl font-extrabold">{a.cta_title}</h2>
          <p className="max-w-xl text-brand-100">{a.cta_body}</p>
          <ApplyButton a={a} light />
        </div>
      </section>
    </>
  )
}

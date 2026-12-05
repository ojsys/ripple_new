import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, Clock, FileCheck2, Lock, PlayCircle } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import { Skeleton } from '@/components/ui/misc'
import { LmsBlocked, Ring } from './parts'

type Module = {
  id: number; week: number; title: string; image: string | null; lessons: number; done: number; percent: number
  unlocked: boolean; current: boolean; minutes: number; has_deliverable: boolean; deliverable_status: string | null
}
type Data = {
  course: { title: string }; first_name: string; percent: number; lessons_done: number; lessons_total: number
  deliverables_submitted: number; next_lesson: { id: number; title: string; week: number; module: string; minutes: number } | null
  modules: Module[]
}

export default function LmsDashboard() {
  const { data, error } = useQuery({ queryKey: ['lms', 'dashboard'], queryFn: () => api<Data>('/lms/dashboard/'), retry: false })
  if (error) return <LmsBlocked error={error} />
  if (!data) return <div className="container-page space-y-6 py-12"><Skeleton className="h-48 rounded-3xl" /><Skeleton className="h-96 rounded-3xl" /></div>
  const finished = data.percent === 100
  return (
    <div className="bg-ink-50/60">
      <div className="bg-ink-950">
        <div className="container-page flex flex-col gap-8 py-10 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-400">{data.course.title}</p>
            <h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">{finished ? `Well done, ${data.first_name}!` : `Keep going, ${data.first_name}`}</h1>
            <p className="mt-2 text-ink-300">{data.lessons_done} of {data.lessons_total} lessons · {data.deliverables_submitted} deliverables submitted</p>
          </div>
          <div className="flex items-center gap-5">
            <div className="relative"><Ring percent={data.percent} size={96} /><span className="absolute inset-0 grid place-items-center font-display text-xl font-bold text-white">{data.percent}%</span></div>
            {data.next_lesson && (
              <Link to={`/lms/lesson/${data.next_lesson.id}/`} className="group rounded-2xl bg-white/5 p-4 ring-1 ring-white/10 transition hover:bg-white/10">
                <p className="text-xs text-ink-400">Up next · Week {data.next_lesson.week}</p>
                <p className="mt-0.5 max-w-64 truncate font-semibold text-white">{data.next_lesson.title}</p>
                <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-brand-400">Resume <ArrowRight className="size-4 transition group-hover:translate-x-0.5" /></p>
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="container-page py-10">
        <h2 className="mb-5 text-xl font-bold text-ink-950">Your 12 weeks</h2>
        <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.modules.map((m) => {
            const body = (
              <>
                <div className="relative aspect-[16/7] overflow-hidden">
                  <img src={m.image || fallbackFor(m.week)} alt="" className={cn('size-full object-cover', !m.unlocked && 'grayscale')} loading="lazy" />
                  <span className="absolute left-3 top-3 rounded-full bg-ink-950/70 px-2.5 py-0.5 text-xs font-semibold text-white backdrop-blur">Week {m.week}</span>
                  {m.current && <span className="absolute right-3 top-3 rounded-full bg-brand-500 px-2.5 py-0.5 text-xs font-semibold text-white">In progress</span>}
                  {!m.unlocked && <span className="absolute inset-0 grid place-items-center bg-ink-950/40"><Lock className="size-7 text-white" /></span>}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="font-bold text-ink-950">{m.title}</p>
                  <p className="mt-1 flex items-center gap-3 text-xs text-ink-500">
                    <span className="inline-flex items-center gap-1"><PlayCircle className="size-3.5" />{m.lessons} lessons</span>
                    <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{m.minutes} min</span>
                    {m.has_deliverable && <span className="inline-flex items-center gap-1"><FileCheck2 className="size-3.5" />{m.deliverable_status ?? 'Deliverable'}</span>}
                  </p>
                  <div className="mt-auto flex items-center gap-3 pt-4">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${m.percent}%` }} /></div>
                    {m.percent === 100 ? <CheckCircle2 className="size-4 text-brand-600" /> : <span className="text-xs font-semibold text-ink-500">{m.done}/{m.lessons}</span>}
                  </div>
                </div>
              </>
            )
            return (
              <li key={m.id}>
                {m.unlocked
                  ? <Link to={`/lms/module/${m.id}/`} className={cn('flex h-full flex-col overflow-hidden rounded-3xl bg-white ring-1 transition hover:shadow-card', m.current ? 'ring-2 ring-brand-500' : 'ring-ink-100')}>{body}</Link>
                  : <div className="flex h-full flex-col overflow-hidden rounded-3xl bg-white opacity-70 ring-1 ring-ink-100" title={`Finish week ${m.week - 1} to unlock`}>{body}</div>}
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}

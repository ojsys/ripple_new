import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpen } from 'lucide-react'
import { api } from '@/lib/api'
import { richText } from '@/lib/format'
import { session } from '@/lib/session'
import { stock } from '@/lib/stock'
import { Button, ButtonLink } from '@/components/ui/Button'
import { readErrors } from '@/components/ui/form'
import { Skeleton } from '@/components/ui/misc'
import { toast } from '@/components/ui/toast'

type Data = {
  course: { title: string; description: string } | null
  modules: { id: number; week: number; title: string; image: string | null; lessons: number }[]
  enrolled: boolean; can_access: boolean; urls: { apply: string; program: string }
}

export default function LmsHome() {
  const nav = useNavigate()
  const { data } = useQuery({ queryKey: ['lms-home'], queryFn: () => api<Data>('/lms/') })
  const [busy, setBusy] = useState(false)

  async function enroll() {
    setBusy(true)
    try {
      const r = await api<{ detail: string; redirect: string }>('/lms/enroll/', { method: 'POST' })
      toast(r.detail, 'success'); nav(r.redirect)
    } catch (e) { toast(readErrors(e).detail, 'error'); setBusy(false) }
  }

  if (!data) return <div className="container-page py-16"><Skeleton className="h-96 rounded-3xl" /></div>
  const lessons = data.modules.reduce((s, m) => s + m.lessons, 0)
  const cta = data.enrolled
    ? <ButtonLink href="/lms/dashboard/" size="lg" variant="white">Continue learning <ArrowRight className="size-4" /></ButtonLink>
    : data.can_access
      ? <Button size="lg" variant="white" onClick={enroll} disabled={busy}>{busy ? 'Enrolling…' : 'Start the course'}</Button>
      : session.user
        ? <ButtonLink href={data.urls.apply} size="lg" variant="white">Apply to LaunchPadi</ButtonLink>
        : <ButtonLink href={`${session.urls.login}?next=/lms/`} size="lg" variant="white">Log in to start</ButtonLink>

  return (
    <>
      <section className="relative overflow-hidden bg-ink-950">
        <img fetchPriority="high" src={stock.builder} alt="" className="absolute inset-0 size-full object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/90 to-ink-950/40" />
        <div className="container-page relative py-20 lg:py-24">
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-brand-400"><BookOpen className="size-4" /> LaunchPadi course</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight text-white sm:text-5xl">{data.course?.title ?? 'LaunchPadi course'}</h1>
          <p className="mt-4 text-lg text-ink-300">{data.modules.length} weekly modules · {lessons} lessons · self-paced</p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            {cta}
            {!data.can_access && session.user && <p className="text-sm text-ink-400">The course opens once your LaunchPadi application is approved.</p>}
          </div>
        </div>
      </section>
      <section className="container-page grid gap-12 py-16 lg:grid-cols-[1fr_1.2fr]">
        {data.course && <div className={richText} dangerouslySetInnerHTML={{ __html: data.course.description }} />}
        <ol className="space-y-3">
          {data.modules.map((m) => (
            <li key={m.id} className="flex items-center gap-4 rounded-2xl bg-white p-4 ring-1 ring-ink-100">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-50 font-display text-lg font-extrabold text-brand-700">{m.week}</span>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold text-ink-950">{m.title}</p><p className="text-xs text-ink-500">Week {m.week} · {m.lessons} lessons</p></div>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}

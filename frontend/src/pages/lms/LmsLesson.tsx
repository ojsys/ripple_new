import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Circle, Clock } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, richText } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { readErrors } from '@/components/ui/form'
import { Skeleton } from '@/components/ui/misc'
import { toast } from '@/components/ui/toast'
import { Crumbs, LmsBlocked } from './parts'

type Brief = { id: number; title: string } | null
type Data = {
  id: number; title: string; minutes: number; content: string; done: boolean; position: number; count: number
  module: { id: number; week: number; title: string }
  outline: { id: number; title: string; done: boolean }[]
  previous: Brief; next: Brief
}

export default function LmsLesson() {
  const { pk } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data, error } = useQuery({ queryKey: ['lms', 'lesson', pk], queryFn: () => api<Data>(`/lms/lessons/${pk}/`), retry: false })
  const [busy, setBusy] = useState(false)

  async function complete() {
    if (!data) return
    setBusy(true)
    try {
      const r = await api<{ next: Brief; module_id: number; module_percent: number }>(`/lms/lessons/${data.id}/complete/`, { method: 'POST' })
      qc.invalidateQueries({ queryKey: ['lms'] })
      if (r.next) nav(`/lms/lesson/${r.next.id}/`)
      else { toast(r.module_percent === 100 ? `Week ${data.module.week} complete! The next week is unlocked.` : 'Lesson complete.', 'success'); nav(`/lms/module/${r.module_id}/`) }
    } catch (e) { toast(readErrors(e).detail, 'error') } finally { setBusy(false) }
  }

  if (error) return <LmsBlocked error={error} />
  if (!data) return <div className="container-page max-w-3xl space-y-6 py-12"><Skeleton className="h-12 w-2/3" /><Skeleton className="h-96 rounded-3xl" /></div>
  return (
    <div className="container-page grid gap-10 py-8 lg:grid-cols-[16rem_1fr] lg:py-12">
      <aside className="hidden lg:block">
        <nav aria-label="Lessons this week" className="sticky top-24">
          <Link to={`/lms/module/${data.module.id}/`} className="text-xs font-semibold uppercase tracking-wider text-brand-600 hover:underline">Week {data.module.week}</Link>
          <p className="mt-1 font-bold text-ink-950">{data.module.title}</p>
          <ol className="mt-4 space-y-1">
            {data.outline.map((l, i) => (
              <li key={l.id}>
                <Link to={`/lms/lesson/${l.id}/`} className={cn('flex items-start gap-2.5 rounded-xl p-2 text-sm transition', l.id === data.id ? 'bg-brand-50 font-semibold text-ink-950' : 'text-ink-600 hover:bg-ink-50')}>
                  {l.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-600" /> : <Circle className="mt-0.5 size-4 shrink-0 text-ink-300" />}
                  <span>{i + 1}. {l.title}</span>
                </Link>
              </li>
            ))}
          </ol>
        </nav>
      </aside>

      <article className="min-w-0 max-w-3xl">
        <Crumbs items={[{ label: 'My course', to: '/lms/dashboard/' }, { label: `Week ${data.module.week}`, to: `/lms/module/${data.module.id}/` }, { label: `Lesson ${data.position}` }]} />
        <h1 className="mt-4 text-3xl font-extrabold leading-tight text-ink-950 sm:text-4xl">{data.title}</h1>
        <p className="mt-3 flex items-center gap-3 text-sm text-ink-500">
          <span className="inline-flex items-center gap-1"><Clock className="size-4" />{data.minutes} min read</span>
          <span>Lesson {data.position} of {data.count}</span>
          {data.done && <span className="inline-flex items-center gap-1 font-semibold text-brand-700"><Check className="size-4" /> Completed</span>}
        </p>
        <div className={cn(richText, 'prose-lg mt-8')} dangerouslySetInnerHTML={{ __html: data.content }} />

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-ink-100 pt-6">
          {data.previous ? <Link to={`/lms/lesson/${data.previous.id}/`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-950"><ArrowLeft className="size-4" /> Previous</Link> : <span />}
          {data.done && data.next
            ? <Button onClick={() => nav(`/lms/lesson/${data.next!.id}/`)}>Next lesson <ArrowRight className="size-4" /></Button>
            : <Button onClick={complete} disabled={busy}>{busy ? 'Saving…' : data.next ? <>Mark complete and continue <ArrowRight className="size-4" /></> : data.done ? 'Back to the week' : 'Mark complete and finish the week'}</Button>}
        </div>
      </article>
    </div>
  )
}

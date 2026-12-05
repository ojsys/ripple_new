import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, Circle, ExternalLink, FileCheck2, Lightbulb, Lock, PenLine } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, formatDate, richText } from '@/lib/format'
import { Button, ButtonLink } from '@/components/ui/Button'
import { FileField, FormAlert, TextAreaField, readErrors } from '@/components/ui/form'
import { Badge, Skeleton } from '@/components/ui/misc'
import { toast } from '@/components/ui/toast'
import { Crumbs, LmsBlocked, Ring } from './parts'

type Submission = { status: string; status_label: string; text: string; file: string | null; file_name: string | null; submitted_at: string; feedback: string | null }
type Data = {
  id: number; week: number; title: string; image: string | null; overview: string; objectives: string; percent: number
  lessons: { id: number; title: string; minutes: number; done: boolean }[]
  exercises: { id: number; title: string; instructions: string; tips: string | null }[]
  deliverable: { id: number; title: string; description: string; format: string; example_link: string | null; submission: Submission | null } | null
  next_module: { id: number; week: number; title: string; unlocked: boolean } | null
}

export default function LmsModule() {
  const { pk } = useParams()
  const { data, error } = useQuery({ queryKey: ['lms', 'module', pk], queryFn: () => api<Data>(`/lms/modules/${pk}/`), retry: false })
  if (error) return <LmsBlocked error={error} />
  if (!data) return <div className="container-page max-w-5xl space-y-6 py-12"><Skeleton className="h-40 rounded-3xl" /><Skeleton className="h-96 rounded-3xl" /></div>
  const firstOpen = data.lessons.find((l) => !l.done) ?? data.lessons[0]

  return (
    <div className="bg-ink-50/60">
      <div className="container-page max-w-5xl py-8 lg:py-12">
        <Crumbs items={[{ label: 'My course', to: '/lms/dashboard/' }, { label: `Week ${data.week}` }]} />
        <div className="mt-4 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-600">Week {data.week}</p>
            <h1 className="mt-1 text-3xl font-extrabold text-ink-950 sm:text-4xl">{data.title}</h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="relative"><Ring percent={data.percent} /><span className="absolute inset-0 grid place-items-center text-xs font-bold text-ink-950">{data.percent}%</span></div>
            {firstOpen && <ButtonLink href={`/lms/lesson/${firstOpen.id}/`}>{data.percent === 0 ? 'Start week' : data.percent === 100 ? 'Review lessons' : 'Continue'} <ArrowRight className="size-4" /></ButtonLink>}
          </div>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-8">
            <section className="rounded-3xl bg-white p-6 ring-1 ring-ink-100 sm:p-8">
              <h2 className="text-lg font-bold text-ink-950">Overview</h2>
              <div className={cn(richText, 'mt-3')} dangerouslySetInnerHTML={{ __html: data.overview }} />
              {data.objectives && (
                <div className="mt-6 rounded-2xl bg-brand-50 p-5">
                  <h3 className="font-semibold text-ink-950">You will learn to</h3>
                  <div className={cn(richText, 'prose-sm mt-2 prose-li:marker:text-brand-500')} dangerouslySetInnerHTML={{ __html: data.objectives }} />
                </div>
              )}
            </section>

            {data.exercises.map((ex) => (
              <section key={ex.id} className="rounded-3xl bg-white p-6 ring-1 ring-ink-100 sm:p-8">
                <h2 className="flex items-center gap-2 text-lg font-bold text-ink-950"><PenLine className="size-5 text-indigo-600" /> Exercise: {ex.title}</h2>
                <div className={cn(richText, 'mt-3')} dangerouslySetInnerHTML={{ __html: ex.instructions }} />
                {ex.tips && (
                  <div className="mt-5 flex gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
                    <Lightbulb className="mt-0.5 size-5 shrink-0" />
                    <div className={cn(richText, 'prose-sm text-amber-900')} dangerouslySetInnerHTML={{ __html: ex.tips }} />
                  </div>
                )}
              </section>
            ))}

            {data.deliverable && <Deliverable d={data.deliverable} moduleId={data.id} />}
          </div>

          <aside className="space-y-6 lg:sticky lg:top-24 lg:h-fit">
            <section className="rounded-3xl bg-white p-6 ring-1 ring-ink-100">
              <h2 className="font-bold text-ink-950">Lessons</h2>
              <ol className="mt-4 space-y-1">
                {data.lessons.map((l, i) => (
                  <li key={l.id}>
                    <Link to={`/lms/lesson/${l.id}/`} className="flex items-center gap-3 rounded-xl p-2.5 transition hover:bg-ink-50">
                      {l.done ? <CheckCircle2 className="size-5 shrink-0 text-brand-600" /> : <Circle className="size-5 shrink-0 text-ink-300" />}
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-ink-950">{i + 1}. {l.title}</span><span className="text-xs text-ink-500">{l.minutes} min</span></span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
            {data.next_module && (
              data.next_module.unlocked
                ? <Link to={`/lms/module/${data.next_module.id}/`} className="block rounded-3xl bg-ink-950 p-6 text-white transition hover:bg-ink-900">
                    <p className="text-xs text-ink-400">Next · Week {data.next_module.week}</p><p className="mt-1 font-semibold">{data.next_module.title}</p>
                  </Link>
                : <div className="rounded-3xl bg-white p-6 ring-1 ring-ink-100">
                    <p className="flex items-center gap-1.5 text-xs text-ink-500"><Lock className="size-3.5" /> Next · Week {data.next_module.week}</p>
                    <p className="mt-1 font-semibold text-ink-950">{data.next_module.title}</p>
                    <p className="mt-1 text-xs text-ink-500">Unlocks when you finish this week’s lessons.</p>
                  </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}

function Deliverable({ d, moduleId }: { d: NonNullable<Data['deliverable']>; moduleId: number }) {
  const qc = useQueryClient()
  const s = d.submission
  const [editing, setEditing] = useState(!s)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const r = await api<{ detail: string }>(`/lms/deliverables/${d.id}/`, { method: 'POST', body: new FormData(e.currentTarget) })
      toast(r.detail, 'success')
      await qc.invalidateQueries({ queryKey: ['lms', 'module', String(moduleId)] })
      qc.invalidateQueries({ queryKey: ['lms', 'dashboard'] })
      setEditing(false)
    } catch (err) { setError(readErrors(err).detail) } finally { setBusy(false) }
  }

  return (
    <section className="rounded-3xl bg-white p-6 ring-2 ring-brand-200 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink-950"><FileCheck2 className="size-5 text-brand-600" /> Deliverable: {d.title}</h2>
        {s && <Badge tone={s.status === 'approved' ? 'brand' : s.status === 'reviewed' ? 'venture' : 'amber'}>{s.status_label}</Badge>}
      </div>
      <div className={cn(richText, 'mt-3')} dangerouslySetInnerHTML={{ __html: d.description }} />
      <p className="mt-3 text-sm text-ink-500">Format: {d.format}{d.example_link && <> · <a href={d.example_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-700">See an example <ExternalLink className="size-3.5" /></a></>}</p>

      {s?.feedback && (
        <div className="mt-5 rounded-2xl bg-indigo-50 p-4 text-sm text-indigo-950"><p className="font-semibold">Mentor feedback</p><p className="mt-1 whitespace-pre-line">{s.feedback}</p></div>
      )}

      {s && !editing && (
        <div className="mt-5 rounded-2xl bg-ink-50 p-5 text-sm">
          <p className="text-xs text-ink-500">Submitted {formatDate(s.submitted_at)}</p>
          {s.text && <p className="mt-2 whitespace-pre-line text-ink-800">{s.text}</p>}
          {s.file && <a href={s.file} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 font-semibold text-brand-700">{s.file_name} <ExternalLink className="size-3.5" /></a>}
          {s.status !== 'approved' && <Button variant="secondary" size="sm" className="mt-4" onClick={() => setEditing(true)}>Update submission</Button>}
        </div>
      )}

      {editing && (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <TextAreaField label="Your response" name="submission_text" rows={5} defaultValue={s?.text ?? ''} hint="Write it here, add a link, or attach a file below." />
          <FileField label="Attachment" name="file_upload" optional current={s?.file} accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg,.txt" hint="Up to 10 MB." />
          {error && <FormAlert>{error}</FormAlert>}
          <div className="flex gap-3">
            <Button type="submit" disabled={busy}>{busy ? 'Submitting…' : s ? 'Update submission' : 'Submit deliverable'}</Button>
            {s && <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
          </div>
        </form>
      )}
    </section>
  )
}

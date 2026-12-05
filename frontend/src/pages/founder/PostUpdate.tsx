import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Megaphone } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import type { ProjectCard } from '@/lib/types'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/misc'
import { Field, FormAlert, TextField, readErrors, type FieldErrors } from '@/components/ui/form'
import { RichTextEditor } from '@/components/ui/RichTextEditor'
import { toast } from '@/components/ui/toast'

type Ctx = { project: ProjectCard; updates: { id: number; title: string; created_at: string }[] }

export default function PostUpdate() {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { data, error } = useQuery({ queryKey: ['update-context', projectId], queryFn: () => api<Ctx>(`/founder/listings/${projectId}/updates/context/`), retry: false })
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErrors({}); setDetail('')
    try {
      const r = await api<{ detail: string; detail_url: string }>(`/founder/listings/${projectId}/updates/`, { json: { title, content } })
      toast(r.detail, 'success')
      qc.invalidateQueries({ queryKey: ['project', data?.project.slug] })
      navigate(r.detail_url)
    } catch (err) {
      const r = readErrors(err)
      setErrors(r.errors); setDetail(Object.keys(r.errors).length ? '' : r.detail); setBusy(false)
    }
  }

  if (error) return <div className="container-page py-24 text-center"><h1 className="text-2xl font-bold">We couldn't open this listing</h1><p className="mt-2 text-ink-600">{readErrors(error).detail}</p></div>
  if (!data) return <div className="container-page max-w-3xl space-y-6 py-12"><Skeleton className="h-20 rounded-3xl" /><Skeleton className="h-96 rounded-3xl" /></div>
  const p = data.project

  return (
    <div className="bg-ink-50/60">
      <div className="container-page grid max-w-5xl gap-8 py-8 lg:grid-cols-[1fr_280px] lg:py-12">
        <div>
          <Link to={`/projects/${p.slug}/`} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950"><ArrowLeft className="size-4" /> Back to listing</Link>
          <h1 className="mt-4 text-3xl font-extrabold text-ink-950">Post an update</h1>
          <p className="mt-1 text-ink-600">Updates appear on your listing's Updates tab. Regular progress notes build backer trust.</p>
          <form onSubmit={submit} className="mt-8 space-y-5 rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100 sm:p-8">
            <FormAlert>{detail}</FormAlert>
            <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} placeholder="e.g. We installed the first 3 solar arrays" />
            <Field id="update-editor" label="Update" error={errors.content}>
              <RichTextEditor id="update-editor" value={content} onChange={setContent} invalid={!!errors.content} minHeight="min-h-48" />
            </Field>
            <div className="flex justify-end"><Button type="submit" disabled={busy}><Megaphone className="size-4" /> {busy ? 'Posting…' : 'Post update'}</Button></div>
          </form>
        </div>
        <aside className="space-y-4 lg:pt-24">
          <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
            <img src={p.image || fallbackFor(p.id)} alt="" className="aspect-[16/9] w-full object-cover" />
            <p className="p-4 font-bold text-ink-950">{p.title}</p>
          </div>
          {data.updates.length > 0 && (
            <div className="rounded-3xl bg-white p-5 ring-1 ring-ink-100">
              <p className="text-sm font-bold text-ink-950">Previous updates</p>
              <ul className="mt-3 space-y-3">
                {data.updates.map((u) => <li key={u.id} className="text-sm"><p className="line-clamp-1 font-medium text-ink-800">{u.title}</p><p className="text-xs text-ink-500">{formatDate(u.created_at)}</p></li>)}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Quote, Star } from 'lucide-react'
import { api } from '@/lib/api'
import { stock } from '@/lib/stock'
import { ButtonLink } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/PageParts'
import { session } from '@/lib/session'

type T = { id: number; name: string; position: string; company: string | null; image: string | null; content: string; rating: number }

export default function TestimonialsPage() {
  const { data } = useQuery({ queryKey: ['testimonials'], queryFn: () => api<{ results: T[] }>('/content/testimonials/') })
  const fallbacks = [stock.portrait1, stock.portrait2]
  return (
    <>
      <PageHeader eyebrow="Success stories" title="What our community says" subtitle="Founders, donors, investors and partners on building with StartUpRipple." />
      <div className="container-page py-14">
        {!data && <div className="columns-1 gap-5 md:columns-2 lg:columns-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="mb-5 h-56 rounded-3xl" />)}</div>}
        <div className="columns-1 gap-5 md:columns-2 lg:columns-3">
          {data?.results.map((t, i) => (
            <figure key={t.id} className={`mb-5 break-inside-avoid rounded-3xl p-7 ${i % 5 === 0 ? 'bg-ink-950 text-white' : 'bg-white ring-1 ring-ink-100'}`}>
              {i % 5 === 0 ? <Quote className="size-8 text-brand-400" /> : (
                <div className="flex gap-0.5 text-amber-400">{Array.from({ length: t.rating }).map((_, k) => <Star key={k} className="size-4 fill-current" />)}</div>
              )}
              <blockquote className={`mt-4 leading-relaxed ${i % 5 === 0 ? 'text-lg text-ink-100' : 'text-ink-700'}`}>“{t.content}”</blockquote>
              <figcaption className="mt-6 flex items-center gap-3">
                <img loading="lazy" decoding="async" src={t.image || fallbacks[i % 2]} alt="" className="size-11 rounded-full object-cover" />
                <div>
                  <p className={`text-sm font-semibold ${i % 5 === 0 ? 'text-white' : 'text-ink-950'}`}>{t.name}</p>
                  <p className={`text-xs ${i % 5 === 0 ? 'text-ink-400' : 'text-ink-500'}`}>{[t.position, t.company].filter(Boolean).join(', ')}</p>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="mt-10 flex flex-col items-center gap-4 rounded-[2rem] bg-brand-50 px-8 py-12 text-center">
          <h2 className="text-2xl font-bold text-ink-950">Write the next success story</h2>
          <p className="max-w-lg text-ink-600">List your project, back a founder, or invest in a venture.</p>
          <ButtonLink href={session.urls.signup} size="lg">Join StartUpRipple</ButtonLink>
        </div>
      </div>
    </>
  )
}

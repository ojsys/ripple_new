import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { richText } from '@/lib/format'
import { SocialIcon } from '@/components/ui/icons'
import { Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/PageParts'

type Member = { id: number; name: string; position: string; bio: string; image: string | null; linkedin_url: string | null }

export default function Team() {
  const { data } = useQuery({ queryKey: ['team'], queryFn: () => api<{ results: Member[] }>('/content/team/') })
  return (
    <>
      <PageHeader eyebrow="Our team" title="The people behind StartUpRipple" subtitle="Operators, investors and founders building Africa’s startup ecosystem." />
      <div className="container-page py-14">
        {!data && <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-96 rounded-3xl" />)}</div>}
        {data && data.results.length === 0 && <p className="py-16 text-center text-ink-500">Team profiles are coming soon.</p>}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {data?.results.map((m) => (
            <article key={m.id} className="overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
              <div className="aspect-[4/3] overflow-hidden bg-ink-100">
                {m.image ? <img src={m.image} alt={m.name} className="size-full object-cover" loading="lazy" /> : (
                  <div className="flex size-full items-center justify-center bg-gradient-to-br from-brand-600 to-brand-900">
                    <span className="font-display text-5xl font-extrabold text-white/90">{m.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>
                  </div>
                )}
              </div>
              <div className="p-6">
                <div className="flex items-start justify-between gap-3">
                  <div><h2 className="text-lg font-bold text-ink-950">{m.name}</h2><p className="text-sm font-medium text-brand-700">{m.position}</p></div>
                  {m.linkedin_url && (
                    <a href={m.linkedin_url} target="_blank" rel="noopener noreferrer" aria-label={`${m.name} on LinkedIn`}
                      className="rounded-full p-2 text-ink-400 transition hover:bg-ink-50 hover:text-[#0a66c2]"><SocialIcon platform="linkedin" className="size-4" /></a>
                  )}
                </div>
                {m.bio && <div className={`${richText} prose-sm mt-4 text-ink-600`} dangerouslySetInnerHTML={{ __html: m.bio }} />}
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  )
}

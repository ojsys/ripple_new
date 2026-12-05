import { useQuery } from '@tanstack/react-query'
import { Compass, Eye, Target } from 'lucide-react'
import { SocialIcon } from '@/components/ui/icons'
import { api } from '@/lib/api'
import type { AboutData } from '@/lib/types'
import { session } from '@/lib/session'
import { richText } from '@/lib/format'
import { stock } from '@/lib/stock'
import { ButtonLink } from '@/components/ui/Button'
import { SectionHeading, Skeleton } from '@/components/ui/misc'
import { Testimonials } from './Home'

export default function About() {
  const { data } = useQuery({ queryKey: ['about'], queryFn: () => api<AboutData>('/about/') })
  const page = data?.page

  return (
    <>
      <section className="relative isolate overflow-hidden bg-ink-950">
        <img fetchPriority="high" src={page?.image || stock.accelerator} alt="" className="absolute inset-0 -z-20 size-full object-cover opacity-40" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950 via-ink-950/70 to-ink-950/30" />
        <div className="container-page py-28 text-center lg:py-36">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-300">About us</p>
          <h1 className="mx-auto mt-3 max-w-3xl text-4xl font-extrabold text-white sm:text-6xl">
            {page?.title || 'Fuelling the next generation of African founders'}
          </h1>
        </div>
      </section>

      <section className="py-24">
        <div className="container-page grid gap-16 lg:grid-cols-[1fr_420px]">
          <div>
            {data ? (
              page ? <div className={richText} dangerouslySetInnerHTML={{ __html: page.content }} /> : (
                <p className="text-lg leading-relaxed text-ink-700">
                  StartUpRipple connects founders across Africa with donors, investors and partners, through
                  crowdfunding, venture investment, SRT tokens and the LaunchPadi accelerator.
                </p>
              )
            ) : (
              <div className="space-y-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-4" />)}</div>
            )}
          </div>
          <div className="space-y-5">
            <ValueCard icon={Target} title="Our mission" body={page?.mission} tone="bg-brand-50 text-brand-700" />
            <ValueCard icon={Eye} title="Our vision" body={page?.vision} tone="bg-indigo-50 text-indigo-700" />
          </div>
        </div>
      </section>

      {data && data.team.length > 0 && (
        <section className="bg-ink-50/70 py-24">
          <div className="container-page">
            <SectionHeading eyebrow="Our team" title="The people behind the platform" />
            <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {data.team.map((m) => (
                <div key={m.id} className="group overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
                  <div className="aspect-[4/5] overflow-hidden bg-ink-100">
                    {m.image ? (
                      <img src={m.image} alt={m.name} className="size-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" />
                    ) : (
                      <div className="relative flex size-full items-center justify-center overflow-hidden bg-gradient-to-br from-brand-600 to-brand-900">
                        <span aria-hidden className="absolute size-64 rounded-full border border-white/10" />
                        <span aria-hidden className="absolute size-44 rounded-full border border-white/15" />
                        <span className="font-display text-5xl font-extrabold text-white/90">
                          {m.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-start justify-between gap-3 p-5">
                    <div>
                      <p className="font-bold text-ink-950">{m.name}</p>
                      <p className="text-sm text-ink-500">{m.position}</p>
                    </div>
                    {m.linkedin_url && (
                      <a href={m.linkedin_url} target="_blank" rel="noopener noreferrer" aria-label={`${m.name} on LinkedIn`}
                        className="rounded-full p-2 text-ink-400 transition hover:bg-ink-50 hover:text-[#0a66c2]">
                        <SocialIcon platform="linkedin" className="size-4" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {data && data.testimonials.length > 0 && (
        <Testimonials data={{ title: 'What our community says', subtitle: 'Founders, donors and investors on working with StartUpRipple.', items: data.testimonials }} />
      )}

      <section className="pb-24">
        <div className="container-page">
          <div className="flex flex-col items-center justify-between gap-6 rounded-[2rem] bg-brand-600 px-8 py-12 text-white md:flex-row md:px-14">
            <div className="flex items-center gap-4">
              <span className="hidden size-14 items-center justify-center rounded-2xl bg-white/15 sm:flex"><Compass className="size-7" /></span>
              <div>
                <h2 className="text-2xl font-bold">Want to work with us?</h2>
                <p className="mt-1 text-brand-100">Partnerships, press or questions. We'd love to hear from you.</p>
              </div>
            </div>
            <ButtonLink href={session.urls.contact} variant="white" size="lg">Get in touch</ButtonLink>
          </div>
        </div>
      </section>
    </>
  )
}

function ValueCard({ icon: Icon, title, body, tone }: { icon: typeof Target; title: string; body?: string; tone: string }) {
  return (
    <div className="rounded-3xl p-7 ring-1 ring-ink-100">
      <span className={`flex size-11 items-center justify-center rounded-2xl ${tone}`}><Icon className="size-5" /></span>
      <h3 className="mt-5 text-xl font-bold text-ink-950">{title}</h3>
      {body ? <p className="mt-2 leading-relaxed text-ink-600">{body}</p> : <Skeleton className="mt-3 h-16" />}
    </div>
  )
}

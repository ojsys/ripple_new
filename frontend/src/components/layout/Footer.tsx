import { useState } from 'react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { session } from '@/lib/session'
import { api, ApiError } from '@/lib/api'
import { SmartLink } from '@/components/ui/SmartLink'
import { SocialIcon } from '@/components/ui/icons'
import { Logo } from './Logo'

export function NewsletterForm({ dark = true, stacked = false }: { dark?: boolean; stacked?: boolean }) {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setState('loading')
    try {
      const r = await api<{ detail: string }>('/newsletter/', { json: { email } })
      setMessage(r.detail)
      setState('done')
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Something went wrong.')
      setState('error')
    }
  }

  if (state === 'done') {
    return (
      <p className={`flex items-center gap-2 font-medium ${dark ? 'text-brand-300' : 'text-brand-700'}`}>
        <CheckCircle2 className="size-5" /> {message}
      </p>
    )
  }
  if (stacked) {
    return (
      <form onSubmit={submit} className="w-full space-y-2">
        <input
          type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com" aria-label="Email address"
          className="h-11 w-full rounded-full bg-white/5 px-4 text-sm text-white outline-none ring-1 ring-white/15 placeholder:text-ink-400 focus:ring-brand-400"
        />
        <button disabled={state === 'loading'} className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-brand-500 text-sm font-semibold text-white transition hover:bg-brand-400 disabled:opacity-60">
          Subscribe <ArrowRight className="size-4" />
        </button>
        {state === 'error' && <p className="text-sm text-red-400">{message}</p>}
      </form>
    )
  }
  return (
    <form onSubmit={submit} className="w-full">
      <div className={`flex rounded-full p-1.5 ring-1 ${dark ? 'bg-white/5 ring-white/15 focus-within:ring-brand-400' : 'bg-white ring-ink-200 focus-within:ring-brand-500'}`}>
        <input
          type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com" aria-label="Email address"
          className={`min-w-0 flex-1 bg-transparent px-4 text-sm outline-none ${dark ? 'text-white placeholder:text-ink-400' : 'text-ink-900 placeholder:text-ink-400'}`}
        />
        <button disabled={state === 'loading'} className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-400 disabled:opacity-60">
          Subscribe <ArrowRight className="size-4" />
        </button>
      </div>
      {state === 'error' && <p className="mt-2 text-sm text-red-400">{message}</p>}
    </form>
  )
}

export function Footer() {
  const { urls, site } = session
  const columns = [
    {
      title: 'Platform',
      links: [
        { label: 'Browse projects', href: '/projects/' },
        { label: 'Invest in ventures', href: '/ventures/' },
        { label: 'Start a listing', href: urls.create_project },
        { label: 'Invest with SRT', href: urls.srt_ventures },
      ],
    },
    {
      title: 'Programs',
      links: [
        { label: 'LaunchPadi Accelerator', href: urls.incubator },
        { label: 'Apply now', href: urls.incubator_apply },
        { label: 'Become a partner', href: urls.become_partner },
        { label: 'Sponsorship', href: urls.sponsorship },
      ],
    },
    {
      title: 'Company',
      links: [
        { label: 'About us', href: '/about/' },
        { label: 'Contact', href: urls.contact },
        { label: 'Terms of service', href: urls.terms },
        { label: 'Privacy policy', href: urls.privacy },
        { label: 'Investor terms', href: urls.investor_terms },
      ],
    },
  ]

  return (
    <footer className="relative overflow-hidden bg-ink-950 text-ink-300">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 size-[640px] -translate-x-1/2 rounded-full bg-brand-500/10 blur-3xl" />
      <div className="container-page relative grid gap-12 py-16 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Logo dark />
          <p className="mt-5 max-w-sm leading-relaxed text-ink-400">
            Connecting Africa's boldest founders with the donors, investors and partners who help them grow.
          </p>
          <div className="mt-6 flex gap-2">
            {site.socials.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.platform}
                className="flex size-10 items-center justify-center rounded-full bg-white/5 text-ink-300 ring-1 ring-white/10 transition hover:bg-brand-500 hover:text-white hover:ring-brand-500">
                <SocialIcon platform={s.platform} className="size-4" />
              </a>
            ))}
          </div>
        </div>
        {columns.map((col) => (
          <div key={col.title} className="lg:col-span-2">
            <h2 className="text-sm font-semibold text-white">{col.title}</h2>
            <ul className="mt-4 space-y-3 text-sm">
              {col.links.map((l) => (
                <li key={l.label}><SmartLink href={l.href} className="transition hover:text-white">{l.label}</SmartLink></li>
              ))}
            </ul>
          </div>
        ))}
        <div className="lg:col-span-2">
          <h2 className="text-sm font-semibold text-white">Newsletter</h2>
          <p className="mt-4 text-sm text-ink-400">Funding opportunities and founder stories, monthly.</p>
          <div className="mt-4"><NewsletterForm stacked /></div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col items-center justify-between gap-3 py-6 text-xs text-ink-500 sm:flex-row">
          <p>© {new Date().getFullYear()} {site.name}. All rights reserved.</p>
          <div className="flex gap-5">
            <a href={urls.privacy} className="hover:text-ink-300">Privacy</a>
            <a href={urls.terms} className="hover:text-ink-300">Terms</a>
            <a href={urls.cookies} className="hover:text-ink-300">Cookies</a>
          </div>
        </div>
      </div>
    </footer>
  )
}

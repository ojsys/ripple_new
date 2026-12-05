import type { ReactNode } from 'react'
import { scrollKey } from '@/lib/scroll'
import { useRef } from 'react'
import { Outlet, ScrollRestoration } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { stock } from '@/lib/stock'
import { Toaster } from '@/components/ui/toast'
import { Logo } from './Logo'
import { RouteAnnouncer, SkipLink } from './RouteAnnouncer'

/** Split-screen layout for auth and onboarding pages: form on the left, photography on the right. */
export function AuthLayout() {
  const main = useRef<HTMLElement>(null)
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <SkipLink />
      <Toaster />
      <div className="flex flex-col px-5 py-6 sm:px-10 lg:px-16">
        <Logo />
        <main id="content" ref={main} tabIndex={-1} className="flex flex-1 items-center py-10 outline-none">
          <div className="mx-auto w-full max-w-md animate-fade-up">
            <Outlet />
          </div>
        </main>
        <RouteAnnouncer target={main} />
        <p className="text-center text-xs text-ink-400 lg:text-left">© {new Date().getFullYear()} StartUpRipple</p>
      </div>

      <aside className="relative hidden overflow-hidden bg-ink-950 lg:block">
        <img fetchPriority="high" src={stock.heroFounders} alt="" className="absolute inset-0 size-full object-cover opacity-70" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/30 to-transparent" />
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24">
          {[260, 400, 540].map((s, i) => (
            <span key={s} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand-300"
              style={{ width: s, height: s, opacity: 0.3 - i * 0.08 }} />
          ))}
        </div>
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-300">StartUpRipple</p>
          <p className="mt-4 max-w-lg font-display text-3xl font-bold leading-tight">
            Fund the future of African innovation, one ripple at a time.
          </p>
          <ul className="mt-8 space-y-3 text-ink-200">
            {['Every listing reviewed before it goes live', 'Secure payments through Paystack', 'Founders, donors, investors and partners in one place'].map((t) => (
              <li key={t} className="flex items-center gap-3"><CheckCircle2 className="size-5 text-brand-400" />{t}</li>
            ))}
          </ul>
        </div>
      </aside>
      <ScrollRestoration getKey={scrollKey} />
    </div>
  )
}

export function AuthHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-3xl font-extrabold text-ink-950 sm:text-4xl">{title}</h1>
      {subtitle && <p className="mt-3 text-ink-600">{subtitle}</p>}
    </div>
  )
}

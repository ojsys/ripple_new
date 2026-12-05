import { useEffect, useRef, useState } from 'react'
import { scrollKey } from '@/lib/scroll'
import { Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import { Eye, X } from 'lucide-react'
import { session } from '@/lib/session'
import { cn } from '@/lib/format'
import { Navbar } from './Navbar'
import { Footer } from './Footer'
import { Toaster } from '@/components/ui/toast'
import { RouteAnnouncer, SkipLink } from './RouteAnnouncer'

/** Routes whose first section is a full-bleed dark hero (navbar starts transparent over it). */
const HERO_ROUTES = [/^\/$/]

function Announcements() {
  const [dismissed, setDismissed] = useState<number[]>(() =>
    JSON.parse(sessionStorage.getItem('ripple:dismissed') || '[]'),
  )
  const items = session.site.announcements.filter((a) => !dismissed.includes(a.id))
  if (!items.length) return null
  const tone = { info: 'bg-indigo-600', alert: 'bg-red-600', success: 'bg-brand-600' }
  return (
    <>
      {items.map((a) => (
        <div key={a.id} className={cn('relative z-50 text-white', tone[a.style] ?? tone.info)}>
          <div className="container-page flex items-center justify-center gap-3 py-2 text-center text-sm font-medium">
            <span>{a.message}</span>
            <button
              aria-label="Dismiss" className="absolute right-3 rounded-full p-1 hover:bg-white/15"
              onClick={() => {
                const next = [...dismissed, a.id]
                setDismissed(next)
                sessionStorage.setItem('ripple:dismissed', JSON.stringify(next))
              }}
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ))}
    </>
  )
}

function ImpersonationBanner() {
  const imp = session.impersonator
  if (!imp || !session.user) return null
  return (
    <div className="relative z-50 bg-red-600 text-white">
      <div className="container-page flex items-center justify-center gap-3 py-2 text-sm">
        <Eye className="size-4" />
        <span><strong>{imp.name}</strong>, you are viewing the site as <strong>{session.user.full_name}</strong>.</span>
        <form method="post" action={imp.stop_url}>
          <input type="hidden" name="csrfmiddlewaretoken" value={session.csrfToken} />
          <button className="rounded-full bg-white/20 px-3 py-0.5 font-semibold hover:bg-white/30">Switch back</button>
        </form>
      </div>
    </div>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  const overHero = HERO_ROUTES.some((r) => r.test(pathname))
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    if (session.site.favicon) {
      const link = document.querySelector<HTMLLinkElement>('link[rel=icon]')
      if (link) link.href = session.site.favicon
    }
  }, [])

  return (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      <Toaster />
      <ImpersonationBanner />
      <Announcements />
      <Navbar overHero={overHero} />
      <main id="content" ref={main} tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      <RouteAnnouncer target={main} />
      <Footer />
      <ScrollRestoration getKey={scrollKey} />
    </div>
  )
}

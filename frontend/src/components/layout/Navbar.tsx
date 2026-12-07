import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ChevronDown, LogOut, Menu, X } from 'lucide-react'
import { session } from '@/lib/session'
import { cn } from '@/lib/format'
import { SmartLink, isSpaPath } from '@/components/ui/SmartLink'
import { ButtonLink } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/misc'
import { MenuIcon } from '@/components/ui/icons'
import { Logo } from './Logo'

type NavItem = { label: string; href: string; children?: { label: string; href: string; description: string }[] }

const NAV: NavItem[] = [
  { label: 'Projects', href: '/projects/' },
  { label: 'Ventures', href: '/ventures/' },
  {
    label: 'Programs',
    href: session.urls.incubator,
    children: [
      { label: 'LaunchPadi Accelerator', href: session.urls.incubator, description: 'Twelve weeks of mentorship, funding and resources' },
      { label: 'Apply to the accelerator', href: session.urls.incubator_apply, description: 'Applications for the next cohort' },
      { label: 'SRT partner program', href: session.urls.become_partner, description: 'Invest across vetted ventures with tokens' },
      { label: 'Sponsorship', href: session.urls.sponsorship, description: 'Partner with us to back founders' },
    ],
  },
  { label: 'About', href: '/about/' },
  { label: 'Contact', href: session.urls.contact },
]

function useClickOutside(onOutside: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onOutside() }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [onOutside])
  return ref
}

function Dropdown({ item, transparent }: { item: NavItem; transparent: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useClickOutside(() => setOpen(false))
  return (
    <div ref={ref} className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        className={cn('flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-medium transition',
          transparent ? 'text-white/85 hover:text-white' : 'text-ink-700 hover:text-ink-950')}
        onClick={() => setOpen((o) => !o)} aria-expanded={open}
      >
        {item.label}
        <ChevronDown className={cn('size-4 transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute left-1/2 top-full z-50 w-80 -translate-x-1/2 pt-2">
          <div className="rounded-2xl bg-white p-2 shadow-lift ring-1 ring-ink-100">
            {item.children!.map((c) => (
              <SmartLink key={c.label} href={c.href} className="block rounded-xl px-3.5 py-3 transition hover:bg-ink-50">
                <span className="block text-sm font-semibold text-ink-900">{c.label}</span>
                <span className="mt-0.5 block text-xs text-ink-500">{c.description}</span>
              </SmartLink>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function AccountMenu({ transparent }: { transparent: boolean }) {
  const user = session.user!
  const [open, setOpen] = useState(false)
  const ref = useClickOutside(() => setOpen(false))
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className={cn('flex items-center gap-2 rounded-full py-1 pl-1 pr-3 transition',
          transparent ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-ink-50 text-ink-800 hover:bg-ink-100')}
      >
        <Avatar src={user.avatar} name={user.full_name} className="size-8 text-xs" />
        <span className="hidden max-w-32 truncate text-sm font-medium sm:block">{user.first_name || user.username}</span>
        <ChevronDown className="size-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl bg-white p-2 shadow-lift ring-1 ring-ink-100">
          <div className="border-b border-ink-100 px-3.5 pb-3 pt-2">
            <p className="truncate font-semibold text-ink-900">{user.full_name}</p>
            <p className="truncate text-xs text-ink-500">{user.email}</p>
            <span className="mt-2 inline-block rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
              {user.user_type_label}
            </span>
          </div>
          <MenuSection items={user.menu} />
          {user.staff_menu.length > 0 && (
            <>
              <p className="px-3.5 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-ink-400">Staff</p>
              <MenuSection items={user.staff_menu} />
            </>
          )}
          <div className="mt-1 border-t border-ink-100 pt-1">
            <a href={session.urls.logout} className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50">
              <LogOut className="size-4" /> Log out
            </a>
          </div>
        </div>
      )}
    </div>
  )
}

function MenuSection({ items }: { items: { label: string; href: string; icon: string }[] }) {
  return (
    <div className="py-1">
      {items.map((m) => (
        <SmartLink key={m.href} href={m.href} className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50 hover:text-ink-950">
          <MenuIcon name={m.icon} className="size-4 text-ink-400" /> {m.label}
        </SmartLink>
      ))}
    </div>
  )
}

/** `overHero`: starts transparent on top of a dark hero and turns solid on scroll. */
export function Navbar({ overHero }: { overHero: boolean }) {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  useEffect(() => { setMobileOpen(false) }, [location.pathname])
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const transparent = overHero && !scrolled && !mobileOpen
  const { user, urls } = session

  return (
    <header className={cn('sticky top-0 z-40 transition-all duration-300',
      transparent ? 'bg-transparent' : 'bg-white/85 shadow-[0_1px_0_rgb(13_17_27/0.06)] backdrop-blur-xl',
      overHero && '-mb-[72px]')}>
      <nav className="container-page flex h-[72px] items-center justify-between gap-6">
        <Logo dark={transparent} />

        <div className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) =>
            item.children ? (
              <Dropdown key={item.label} item={item} transparent={transparent} />
            ) : isSpaPath(item.href) ? (
              <NavLink
                key={item.label} to={item.href}
                className={({ isActive }) => cn('rounded-full px-3.5 py-2 text-sm font-medium transition',
                  transparent ? 'text-white/85 hover:text-white' : 'text-ink-700 hover:text-ink-950',
                  isActive && (transparent ? 'text-white' : 'bg-ink-50 text-ink-950'))}
              >
                {item.label}
              </NavLink>
            ) : (
              <SmartLink key={item.label} href={item.href}
                className={cn('rounded-full px-3.5 py-2 text-sm font-medium transition',
                  transparent ? 'text-white/85 hover:text-white' : 'text-ink-700 hover:text-ink-950')}>
                {item.label}
              </SmartLink>
            ),
          )}
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <AccountMenu transparent={transparent} />
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <SmartLink href={urls.login} className={cn('rounded-full px-4 py-2 text-sm font-semibold transition',
                transparent ? 'text-white hover:bg-white/10' : 'text-ink-800 hover:bg-ink-50')}>Log in</SmartLink>
              <ButtonLink href={urls.signup} size="sm" variant={transparent ? 'white' : 'primary'}>Get started</ButtonLink>
            </div>
          )}
          <button
            className={cn('rounded-full p-2 lg:hidden', transparent ? 'text-white hover:bg-white/10' : 'text-ink-800 hover:bg-ink-100')}
            onClick={() => setMobileOpen((o) => !o)} aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </nav>

      {mobileOpen && (
        <div className="border-t border-ink-100 bg-white lg:hidden">
          <div className="container-page space-y-1 py-4">
            {NAV.flatMap((i) => (i.children ? i.children.map((c) => ({ label: c.label, href: c.href })) : [i])).map((i) => (
              <SmartLink key={i.label} href={i.href} className="block rounded-xl px-3 py-2.5 font-medium text-ink-800 hover:bg-ink-50">
                {i.label}
              </SmartLink>
            ))}
            {!user && (
              <div className="grid grid-cols-2 gap-2 pt-3">
                <ButtonLink href={urls.login} variant="secondary">Log in</ButtonLink>
                <ButtonLink href={urls.signup}>Get started</ButtonLink>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

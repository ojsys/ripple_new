import type { ReactNode } from 'react'
import { cn } from '@/lib/format'

export function Badge({ children, tone = 'neutral', className }: {
  children: ReactNode
  tone?: 'neutral' | 'brand' | 'venture' | 'amber' | 'red' | 'dark'
  className?: string
}) {
  const tones = {
    neutral: 'bg-ink-100 text-ink-700',
    brand: 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200',
    venture: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200',
    amber: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
    red: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200',
    dark: 'bg-ink-950/70 text-white backdrop-blur',
  }
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', tones[tone], className)}>
      {children}
    </span>
  )
}

export function Progress({ value, tone = 'brand', className }: { value: number; tone?: 'brand' | 'venture'; className?: string }) {
  const pct = Math.max(0, Math.min(100, value))
  return (
    <div
      className={cn('h-2 w-full overflow-hidden rounded-full bg-ink-100', className)}
      role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-700 ease-out',
          tone === 'venture' ? 'bg-gradient-to-r from-indigo-500 to-violet-500' : 'bg-gradient-to-r from-brand-500 to-emerald-400',
        )}
        style={{ width: `${Math.max(pct, pct > 0 ? 3 : 0)}%` }}
      />
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-ink-100', className)} />
}

export function SectionHeading({ eyebrow, title, subtitle, align = 'center', dark }: {
  eyebrow?: string; title: string; subtitle?: string; align?: 'center' | 'left'; dark?: boolean
}) {
  return (
    <div className={cn('max-w-2xl', align === 'center' && 'mx-auto text-center')}>
      {eyebrow && (
        <p className={cn('mb-3 text-sm font-semibold uppercase tracking-[0.14em]', dark ? 'text-brand-300' : 'text-brand-600')}>
          {eyebrow}
        </p>
      )}
      <h2 className={cn('text-3xl font-bold sm:text-4xl', dark ? 'text-white' : 'text-ink-950')}>{title}</h2>
      {subtitle && <p className={cn('mt-4 text-lg leading-relaxed', dark ? 'text-ink-300' : 'text-ink-600')}>{subtitle}</p>}
    </div>
  )
}

export function Avatar({ src, name, className }: { src: string | null; name: string; className?: string }) {
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()
  return src ? (
    <img loading="lazy" decoding="async" src={src} alt={name} className={cn('rounded-full object-cover', className)} />
  ) : (
    <span className={cn('inline-flex items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800', className)}>
      {initials}
    </span>
  )
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-ink-200 bg-ink-50/50 px-6 py-16 text-center">
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-white text-ink-400 shadow-card">{icon}</div>
      <h3 className="text-lg font-semibold text-ink-900">{title}</h3>
      {children && <div className="mt-2 text-ink-600">{children}</div>}
    </div>
  )
}

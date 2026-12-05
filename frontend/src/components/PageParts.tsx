import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/misc'

export function PageHeader({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="border-b border-ink-100 bg-ink-50/60">
      <div className="container-page flex flex-col justify-between gap-6 py-10 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-600">{eyebrow}</p>
          <h1 className="mt-2 text-3xl font-extrabold text-ink-950 sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 text-ink-600">{subtitle}</p>}
        </div>
        {action}
      </div>
    </div>
  )
}

export function StatCard({ label, value, hint }: { label: string; value: string | null; hint?: string }) {
  return (
    <div className="rounded-3xl bg-white p-6 ring-1 ring-ink-100">
      <p className="text-sm text-ink-500">{label}</p>
      {value === null ? <Skeleton className="mt-2 h-9 w-24" /> : <p className="mt-1 font-display text-3xl font-bold text-ink-950">{value}</p>}
      {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
    </div>
  )
}

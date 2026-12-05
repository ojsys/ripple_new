import { Link } from 'react-router-dom'
import { GraduationCap, Lock } from 'lucide-react'
import { ApiError } from '@/lib/api'
import { ButtonLink } from '@/components/ui/Button'

/** Shown when the API refuses an LMS page: no access to the programme, or a week that's still locked. */
export function LmsBlocked({ error }: { error: unknown }) {
  const data = error instanceof ApiError ? (error.data as { detail?: string; code?: string } | null) : null
  const locked = data?.code === 'locked'
  const notFound = error instanceof ApiError && error.status === 404
  return (
    <div className="container-page max-w-xl py-24 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-ink-100 text-ink-500">{locked ? <Lock className="size-6" /> : <GraduationCap className="size-6" />}</span>
      <h1 className="mt-5 text-2xl font-extrabold text-ink-950">{notFound ? 'Not found' : locked ? 'This week is locked' : 'LaunchPadi students only'}</h1>
      <p className="mt-3 text-ink-600">{notFound ? 'This page doesn’t exist.' : data?.detail ?? 'Something went wrong.'}</p>
      <div className="mt-8 flex justify-center gap-3">
        {locked ? <ButtonLink href="/lms/dashboard/">Back to my course</ButtonLink> : <ButtonLink href="/lms/">About the course</ButtonLink>}
      </div>
    </div>
  )
}

export function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-ink-500">
      {items.map((c, i) => (
        <span key={c.label} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden>/</span>}
          {c.to ? <Link to={c.to} className="hover:text-ink-950">{c.label}</Link> : <span className="text-ink-950">{c.label}</span>}
        </span>
      ))}
    </nav>
  )
}

export function Ring({ percent, size = 56 }: { percent: number; size?: number }) {
  const r = size / 2 - 5, c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-label={`${percent}% complete`} role="img">
      <circle cx={size / 2} cy={size / 2} r={r} strokeWidth="5" className="fill-none stroke-ink-100" />
      <circle cx={size / 2} cy={size / 2} r={r} strokeWidth="5" strokeLinecap="round" className="fill-none stroke-brand-500 transition-[stroke-dashoffset] duration-700"
        strokeDasharray={c} strokeDashoffset={c * (1 - percent / 100)} />
    </svg>
  )
}

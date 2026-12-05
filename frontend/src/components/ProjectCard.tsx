import { Link } from 'react-router-dom'
import { Clock, MapPin, Users } from 'lucide-react'
import type { ProjectCard as Card } from '@/lib/types'
import { cn, formatCompactUSD, titleCase } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import { Avatar, Badge, Progress } from '@/components/ui/misc'

export function ProjectCard({ project: p, className }: { project: Card; className?: string }) {
  const venture = p.listing_type === 'venture'
  const ended = p.days_remaining === 0
  return (
    <Link
      to={`/projects/${p.slug}/`}
      className={cn('group flex flex-col overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100 transition duration-300 hover:-translate-y-1 hover:shadow-lift', className)}
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-ink-100">
        <img
          src={p.image || fallbackFor(p.id)} alt="" loading="lazy"
          className="size-full object-cover transition duration-700 group-hover:scale-105"
        />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          {p.category && <Badge tone="dark">{p.category}</Badge>}
          {venture && p.financing_type && (
            <Badge tone="venture" className="bg-white/95">{titleCase(p.financing_type)}</Badge>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        {venture && p.company_name && (
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-indigo-600">{p.company_name}</p>
        )}
        <h3 className="line-clamp-2 text-lg font-bold leading-snug text-ink-950 transition group-hover:text-brand-700">
          {p.title}
        </h3>
        {p.short_description && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-600">{p.short_description}</p>}

        <div className="mt-auto pt-5">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-lg font-bold text-ink-950">{formatCompactUSD(p.total_raised)}</span>
            <span className={cn('text-sm font-semibold', venture ? 'text-indigo-600' : 'text-brand-700')}>
              {Math.round(p.percent_funded)}%
            </span>
          </div>
          <Progress value={p.percent_funded} tone={venture ? 'venture' : 'brand'} />
          <p className="mt-2 text-xs text-ink-500">
            {venture ? 'raised' : 'donated'} of {formatCompactUSD(p.funding_goal)} goal
          </p>

          <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-4 text-xs text-ink-500">
            <span className="flex min-w-0 items-center gap-2">
              <Avatar src={p.creator.avatar} name={p.creator.name} className="size-6 text-[10px]" />
              <span className="truncate font-medium text-ink-700">{p.creator.name}</span>
            </span>
            <span className="flex shrink-0 items-center gap-3">
              {p.location && (
                <span className="hidden items-center gap-1 sm:flex"><MapPin className="size-3.5" />{p.location.split(',')[0]}</span>
              )}
              <span className={cn('flex items-center gap-1', ended && 'text-ink-400')}>
                <Clock className="size-3.5" />{ended ? 'Ended' : `${p.days_remaining}d left`}
              </span>
            </span>
          </div>
        </div>
      </div>
    </Link>
  )
}

export function ProjectCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
      <div className="aspect-[16/10] animate-pulse bg-ink-100" />
      <div className="space-y-3 p-5">
        <div className="h-5 w-3/4 animate-pulse rounded bg-ink-100" />
        <div className="h-4 w-full animate-pulse rounded bg-ink-100" />
        <div className="h-2 w-full animate-pulse rounded-full bg-ink-100" />
        <div className="flex items-center gap-2 pt-2"><Users className="size-4 text-ink-200" /><div className="h-3 w-24 animate-pulse rounded bg-ink-100" /></div>
      </div>
    </div>
  )
}

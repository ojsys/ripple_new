import { Link } from 'react-router-dom'
import { Banknote, Eye, Inbox, Megaphone, Pencil } from 'lucide-react'
import { cn, formatUSD } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import { Badge, Progress } from '@/components/ui/misc'

export type ListingRowData = {
  id: number; slug: string; title: string; image: string | null; listing_type: 'project' | 'venture'
  status: string; status_label: string; admin_notes: string; funding_goal: number; total_raised: number
  percent_funded: number; days_remaining: number; is_live: boolean; company_name: string | null
  pending_investments: number; available_usd: number | null; delete_blocked?: string | null
}

const STATUS_TONE = { approved: 'brand', pending: 'amber', rejected: 'red' } as const

export function ListingRow({ item: l }: { item: ListingRowData }) {
  const venture = l.listing_type === 'venture'
  const status = l.status === 'approved' && !l.is_live ? 'Ended' : l.status_label
  return (
    <li className="rounded-3xl bg-white p-4 ring-1 ring-ink-100 sm:p-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <img loading="lazy" decoding="async" src={l.image || fallbackFor(l.id)} alt="" className="h-36 w-full rounded-2xl object-cover md:size-20" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={venture ? 'venture' : 'neutral'}>{venture ? 'Venture' : 'Project'}</Badge>
            <Badge tone={l.status === 'approved' && !l.is_live ? 'neutral' : STATUS_TONE[l.status as keyof typeof STATUS_TONE] ?? 'neutral'}>{status}</Badge>
            {l.is_live && <span className="text-xs text-ink-500">{l.days_remaining} days left</span>}
          </div>
          <p className="mt-1.5 truncate font-bold text-ink-950">{l.title}</p>
          {l.status === 'rejected' && l.admin_notes && <p className="mt-1 line-clamp-2 text-sm text-red-700">{l.admin_notes}</p>}
        </div>
        <div className="md:w-56">
          <p className="text-sm"><span className="font-display text-lg font-bold text-ink-950">{formatUSD(l.total_raised)}</span> <span className="text-ink-500">of {formatUSD(l.funding_goal)}</span></p>
          <Progress value={l.percent_funded} tone={venture ? 'venture' : 'brand'} className="mt-2 h-1.5" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-ink-100 pt-4">
        {l.status === 'approved' && <Action to={`/projects/${l.slug}/`} icon={Eye}>View</Action>}
        <Action to={`/projects/${l.id}/edit/`} icon={Pencil}>Edit</Action>
        {l.status === 'approved' && <Action to={`/projects/${l.id}/add-update/`} icon={Megaphone}>Post update</Action>}
        {l.pending_investments > 0 && (
          <Action to="/my-ventures/pending-investments/" icon={Inbox} highlight>Review {l.pending_investments} investment{l.pending_investments === 1 ? '' : 's'}</Action>
        )}
        {l.available_usd !== null && Number(l.available_usd) > 0 && (
          <Action to={`/funding/withdraw/${l.id}/`} icon={Banknote}>Withdraw {formatUSD(l.available_usd)}</Action>
        )}
      </div>
    </li>
  )
}

function Action({ to, icon: Icon, children, highlight }: { to: string; icon: typeof Eye; children: React.ReactNode; highlight?: boolean }) {
  return (
    <Link to={to} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition',
      highlight ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-ink-50 text-ink-700 ring-1 ring-inset ring-ink-200 hover:bg-white')}>
      <Icon className="size-4" />{children}
    </Link>
  )
}

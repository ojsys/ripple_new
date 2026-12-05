import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Inbox, X } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDate, formatUSD } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Avatar, Badge, EmptyState, Skeleton } from '@/components/ui/misc'
import { readErrors } from '@/components/ui/form'
import { toast } from '@/components/ui/toast'
import { PageHeader } from '@/components/PageParts'

type Pending = {
  id: number; amount: number; equity_percentage: number; created_at: string
  investor: { name: string; avatar: string | null }
  project: { id: number; title: string; slug: string; financing_type: string | null }
  terms: { equity_offered: number; valuation: number } | null
}

export default function PendingInvestments() {
  const { data } = useQuery({ queryKey: ['pending-investments'], queryFn: () => api<{ results: Pending[] }>('/founder/investments/pending/') })
  return (
    <>
      <PageHeader eyebrow="Founder" title="Investments to review"
        subtitle="These investors have already paid. Approve to count the money toward your raise, or decline to return it to them." />
      <div className="container-page space-y-4 py-10">
        {!data && [0, 1].map((i) => <Skeleton key={i} className="h-32 rounded-3xl" />)}
        {data && data.results.length === 0 && (
          <EmptyState icon={<Inbox className="size-6" />} title="You're all caught up">
            New investments in your ventures will appear here for review.
          </EmptyState>
        )}
        {data?.results.map((i) => <PendingRow key={i.id} item={i} />)}
      </div>
    </>
  )
}

function PendingRow({ item: i }: { item: Pending }) {
  const qc = useQueryClient()
  const [confirm, setConfirm] = useState<'approve' | 'reject' | null>(null)
  const [busy, setBusy] = useState(false)

  async function decide(decision: 'approve' | 'reject') {
    setBusy(true)
    try {
      const r = await api<{ detail: string }>(`/founder/investments/${i.id}/review/`, { json: { decision } })
      toast(r.detail, 'success')
      qc.invalidateQueries({ queryKey: ['pending-investments'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['my-listings'] })
    } catch (e) {
      toast(readErrors(e).detail, 'error')
      setBusy(false); setConfirm(null)
    }
  }

  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-ink-100">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar name={i.investor.name} src={i.investor.avatar} className="size-12" />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-ink-950">{i.investor.name}</p>
          <p className="text-sm text-ink-600">invested in <Link to={`/projects/${i.project.slug}/`} className="font-medium text-indigo-700 hover:underline">{i.project.title}</Link></p>
          <div className="mt-1.5 flex flex-wrap gap-2 text-xs text-ink-500">
            <Badge tone="amber">Paid · awaiting you</Badge>
            {i.terms && <span>{i.terms.equity_offered}% equity terms · {formatUSD(i.terms.valuation)} valuation</span>}
            <span>{formatDate(i.created_at)}</span>
          </div>
        </div>
        <div className="sm:text-right">
          <p className="font-display text-2xl font-bold text-ink-950">{formatUSD(i.amount)}</p>
          {Number(i.equity_percentage) > 0 && <p className="text-xs text-ink-500">{Number(i.equity_percentage).toFixed(3)}% equity</p>}
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-3 border-t border-ink-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-600">
          {confirm === 'approve' && <>Approve <strong>{formatUSD(i.amount)}</strong> from {i.investor.name}? It will count toward your raise and become withdrawable.</>}
          {confirm === 'reject' && <>Decline this investment? {formatUSD(i.amount)} goes back to the investor's pool for a refund or another venture.</>}
        </p>
        <div className="flex shrink-0 gap-2">
          {confirm ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => setConfirm(null)} disabled={busy}>Cancel</Button>
              <Button size="sm" variant={confirm === 'approve' ? 'venture' : 'danger'} onClick={() => decide(confirm)} disabled={busy}>
                {busy ? 'Saving…' : confirm === 'approve' ? 'Yes, approve' : 'Yes, decline'}
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="secondary" onClick={() => setConfirm('reject')}><X className="size-4" /> Decline</Button>
              <Button size="sm" variant="venture" onClick={() => setConfirm('approve')}><Check className="size-4" /> Approve</Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

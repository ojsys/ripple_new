import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/misc'
import { readErrors } from '@/components/ui/form'
import { toast } from '@/components/ui/toast'
import { Loading, Panel, StaffHeader, Table, Td, Tile, fmt, ngnFmt, toneFor, usd } from './parts'

type W = {
  reference: string; founder: string; email: string; project: { title: string } | null; amount_usd: number; fee_usd: number; amount_ngn: number
  status: string; status_label: string; bank: string; transfer_code: string | null; transfer_initiated_at: string | null
  created_at: string; completed_at: string | null; admin_notes: string | null; admin_url: string
}
type Data = { in_flight: W[]; counts: Record<'pending' | 'approved' | 'processing', number>; recently_completed: W[]; admin_url: string }
type Sync = { detail: string; outcome?: string; problems?: { reference: string; message: string }[] }

const NEXT_STEP: Record<string, string> = {
  pending: 'Review and approve in admin',
  approved: 'Start the Paystack transfer in admin',
  processing: 'Transfer sent; checked with Paystack every 6 hours',
}

export default function FounderPayouts() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['staff-payouts'], queryFn: () => api<Data>('/staff/founder-withdrawals/') })
  const [busy, setBusy] = useState<string | null>(null)

  async function sync(reference?: string) {
    setBusy(reference ?? 'all')
    try {
      const r = await api<Sync>('/staff/founder-withdrawals/sync/', { method: 'POST', json: reference ? { reference } : {} })
      const bad = r.outcome === 'failed' || r.outcome === 'error'
      toast(r.detail, bad ? 'warning' : 'success')
      r.problems?.forEach((p) => toast(`${p.reference}: ${p.message}`, 'warning'))
      qc.invalidateQueries({ queryKey: ['staff-payouts'] })
    } catch (e) {
      toast(readErrors(e).detail, 'error')
    } finally { setBusy(null) }
  }

  return (
    <div className="min-h-screen bg-ink-50/60 pb-16">
      <StaffHeader title="Founder payouts" subtitle="Withdrawals that still need a decision or a confirmed Paystack transfer."
        action={data && data.counts.processing > 0 && (
          <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => sync()}>
            <RefreshCw className={busy === 'all' ? 'size-4 animate-spin' : 'size-4'} /> Check {data.counts.processing} with Paystack
          </Button>
        )} />
      {!data ? <Loading /> : (
        <div className="container-page space-y-6 py-8">
          <div className="grid gap-4 sm:grid-cols-3">
            <Tile tone={data.counts.pending ? 'attention' : undefined} label="Waiting for review" value={fmt(data.counts.pending)} hint={NEXT_STEP.pending} />
            <Tile tone={data.counts.approved ? 'attention' : undefined} label="Approved, not sent" value={fmt(data.counts.approved)} hint={NEXT_STEP.approved} />
            <Tile label="Transfer in progress" value={fmt(data.counts.processing)} hint={NEXT_STEP.processing} />
          </div>

          <Panel title="In flight" action={<a href={data.admin_url} className="text-sm font-semibold text-brand-700 hover:underline">Open in admin</a>}>
            <Table head={['Founder', 'Amount', 'Pays out', 'Status', 'Requested', '']} empty={!data.in_flight.length}>
              {data.in_flight.map((w) => (
                <tr key={w.reference}>
                  <Td><a href={w.admin_url} className="font-medium text-ink-950 hover:underline">{w.founder}</a><p className="text-xs text-ink-500">{w.project?.title} · {w.reference}</p></Td>
                  <Td className="tabular-nums">{usd(w.amount_usd)}<p className="text-xs text-ink-500">{usd(w.fee_usd)} fee</p></Td>
                  <Td className="tabular-nums">{ngnFmt(w.amount_ngn)}<p className="text-xs text-ink-500">{w.bank}</p></Td>
                  <Td><Badge tone={toneFor(w.status)}>{w.status_label}</Badge>{w.admin_notes && <p className="mt-1 max-w-56 text-xs text-ink-500">{w.admin_notes}</p>}</Td>
                  <Td className="text-ink-500">{formatDate(w.created_at)}{w.transfer_initiated_at && <p className="text-xs">Sent {formatDate(w.transfer_initiated_at)}</p>}</Td>
                  <Td className="text-right">
                    {w.status === 'processing'
                      ? <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => sync(w.reference)}>{busy === w.reference ? 'Checking…' : 'Check now'}</Button>
                      : <a href={w.admin_url} className="text-sm font-semibold text-brand-700 hover:underline">{w.status === 'pending' ? 'Review' : 'Send'}</a>}
                  </Td>
                </tr>
              ))}
            </Table>
          </Panel>

          <Panel title="Recently paid">
            <Table head={['Founder', 'Amount', 'Paid', 'Completed']} empty={!data.recently_completed.length}>
              {data.recently_completed.map((w) => (
                <tr key={w.reference}>
                  <Td><a href={w.admin_url} className="font-medium text-ink-950 hover:underline">{w.founder}</a><p className="text-xs text-ink-500">{w.project?.title}</p></Td>
                  <Td className="tabular-nums">{usd(w.amount_usd)}</Td>
                  <Td className="tabular-nums">{ngnFmt(w.amount_ngn)}</Td>
                  <Td className="text-ink-500">{w.completed_at ? formatDate(w.completed_at) : '—'}</Td>
                </tr>
              ))}
            </Table>
          </Panel>
        </div>
      )}
    </div>
  )
}

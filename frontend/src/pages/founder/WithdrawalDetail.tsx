import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, formatDate, formatUSD } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/misc'
import { readErrors } from '@/components/ui/form'
import { toast } from '@/components/ui/toast'
import { ngn, WithdrawalStatus, type WithdrawalRow } from './withdrawalParts'

type Detail = WithdrawalRow & {
  bank_name: string; account_name: string; account_number: string; notes: string; admin_notes: string
  is_legacy_fee: boolean; processed_at: string | null; transfer_initiated_at: string | null; can_cancel: boolean
}

const FLOW = ['pending', 'approved', 'processing', 'completed'] as const
const FLOW_LABEL = { pending: 'Requested', approved: 'Approved', processing: 'Paying out', completed: 'Paid' }

export default function WithdrawalDetail() {
  const { reference } = useParams()
  const qc = useQueryClient()
  const { data, error } = useQuery({ queryKey: ['withdrawal', reference], queryFn: () => api<Detail>(`/founder/withdrawals/${reference}/`), retry: false })
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  async function cancel() {
    setBusy(true)
    try {
      const r = await api<{ detail: string }>(`/founder/withdrawals/${reference}/cancel/`, { method: 'POST' })
      toast(r.detail, 'success')
      await qc.invalidateQueries({ queryKey: ['withdrawal', reference] })
      qc.invalidateQueries({ queryKey: ['withdrawals'] })
    } catch (e) {
      toast(readErrors(e).detail, 'error')
    } finally { setBusy(false); setConfirming(false) }
  }

  if (error) return <div className="container-page py-24 text-center"><h1 className="text-2xl font-bold">Withdrawal not found</h1><Link to="/funding/withdrawals/" className="mt-6 inline-block font-semibold text-brand-700 underline">Back to withdrawals</Link></div>
  if (!data) return <div className="container-page max-w-3xl space-y-6 py-12"><Skeleton className="h-24 rounded-3xl" /><Skeleton className="h-80 rounded-3xl" /></div>
  const w = data
  const stage = FLOW.indexOf(w.status as (typeof FLOW)[number])
  const stopped = w.status === 'rejected' || w.status === 'cancelled'

  return (
    <div className="bg-ink-50/60">
      <div className="container-page max-w-3xl py-8 lg:py-12">
        <Link to="/funding/withdrawals/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950"><ArrowLeft className="size-4" /> Withdrawals</Link>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-extrabold text-ink-950">{formatUSD(w.amount_usd)}</h1>
          <WithdrawalStatus status={w.status} label={w.status_label} />
        </div>
        <p className="mt-1 text-ink-600">From {w.project.title} · {w.reference}</p>

        {!stopped && (
          <ol className="mt-8 grid grid-cols-4 gap-2">
            {FLOW.map((s, i) => (
              <li key={s}>
                <div className={cn('h-1.5 rounded-full', i <= stage ? 'bg-indigo-600' : 'bg-ink-200')} />
                <p className={cn('mt-2 flex items-center gap-1 text-xs font-semibold', i <= stage ? 'text-ink-900' : 'text-ink-400')}>
                  {i < stage && <Check className="size-3.5" />}{FLOW_LABEL[s]}
                </p>
              </li>
            ))}
          </ol>
        )}
        {stopped && w.admin_notes && (
          <div className="mt-6 rounded-2xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200"><p className="font-semibold">Note from our team</p><p className="mt-1">{w.admin_notes}</p></div>
        )}

        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <section className="rounded-3xl bg-white p-6 ring-1 ring-ink-100">
            <h2 className="text-sm font-bold text-ink-950">Amounts</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <Row label="Requested" value={formatUSD(w.amount_usd)} />
              <Row label={`Fee (${w.fee_percent})`} value={w.is_legacy_fee ? 'Taken at investment' : `−${formatUSD(w.fee_usd)}`} />
              <Row label="Net" value={formatUSD(w.net_usd)} />
              <div className="border-t border-ink-100 pt-2"><Row label="Payout" value={ngn.format(w.amount_ngn)} strong /></div>
            </dl>
          </section>
          <section className="rounded-3xl bg-white p-6 ring-1 ring-ink-100">
            <h2 className="text-sm font-bold text-ink-950">Paid to</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <Row label="Bank" value={w.bank_name} />
              <Row label="Account" value={w.account_number} />
              <Row label="Name" value={w.account_name} />
            </dl>
          </section>
          <section className="rounded-3xl bg-white p-6 ring-1 ring-ink-100 sm:col-span-2">
            <h2 className="text-sm font-bold text-ink-950">Timeline</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <Row label="Requested" value={formatDate(w.created_at)} />
              {w.processed_at && <Row label="Reviewed" value={formatDate(w.processed_at)} />}
              {w.transfer_initiated_at && <Row label="Transfer started" value={formatDate(w.transfer_initiated_at)} />}
              {w.completed_at && <Row label="Paid" value={formatDate(w.completed_at)} />}
            </dl>
            {w.notes && <p className="mt-4 rounded-xl bg-ink-50 p-3 text-sm text-ink-700"><span className="font-semibold">Your note:</span> {w.notes}</p>}
          </section>
        </div>

        {w.can_cancel && (
          <div className="mt-8 flex flex-col gap-3 rounded-3xl p-6 ring-1 ring-ink-200 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-600">{confirming ? 'Cancel this request? The amount goes back to your available balance.' : 'Changed your mind? You can cancel until our team reviews it.'}</p>
            <div className="flex shrink-0 gap-2">
              {confirming ? (
                <>
                  <Button size="sm" variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>Keep it</Button>
                  <Button size="sm" variant="danger" onClick={cancel} disabled={busy}>{busy ? 'Cancelling…' : 'Yes, cancel'}</Button>
                </>
              ) : <Button size="sm" variant="secondary" onClick={() => setConfirming(true)}>Cancel request</Button>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className="flex justify-between gap-4"><dt className="text-ink-600">{label}</dt><dd className={cn('text-right', strong ? 'font-display font-bold text-ink-950' : 'font-medium text-ink-900')}>{value}</dd></div>
}

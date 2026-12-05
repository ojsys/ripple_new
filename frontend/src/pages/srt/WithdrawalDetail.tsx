import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, formatDate } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { readErrors } from '@/components/ui/form'
import { Skeleton } from '@/components/ui/misc'
import { toast } from '@/components/ui/toast'
import { StatusBadge, ngn, srt } from './parts'

type Detail = {
  reference: string; status: string; status_label: string; tokens: number; fee_ngn: number; amount_ngn: number
  created_at: string; completed_at: string | null; processed_at: string | null
  bank: string; account_name: string; account_number: string; admin_notes: string; payment_reference: string | null; can_cancel: boolean
}
const FLOW = ['pending', 'approved', 'processing', 'completed'] as const
const LABEL = { pending: 'Requested', approved: 'Approved', processing: 'Paying out', completed: 'Paid' }

export default function WithdrawalDetail() {
  const { reference } = useParams()
  const qc = useQueryClient()
  const { data, error } = useQuery({ queryKey: ['srt', 'withdrawal', reference], queryFn: () => api<Detail>(`/srt/withdrawals/${reference}/`), retry: false })
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  async function cancel() {
    setBusy(true)
    try {
      const r = await api<{ detail: string }>(`/srt/withdrawals/${reference}/cancel/`, { method: 'POST' })
      toast(r.detail, 'success')
      await qc.invalidateQueries({ queryKey: ['srt'] })
    } catch (e) {
      toast(readErrors(e).detail, 'error')
    } finally { setBusy(false); setConfirming(false) }
  }

  if (error) return <div className="container-page py-24 text-center"><h1 className="text-2xl font-bold">Withdrawal not found</h1><Link to="/srt/withdrawals/" className="mt-6 inline-block font-semibold text-brand-700 underline">Token withdrawals</Link></div>
  if (!data) return <div className="container-page max-w-3xl space-y-6 py-12"><Skeleton className="h-24 rounded-3xl" /><Skeleton className="h-72 rounded-3xl" /></div>
  const w = data
  const stage = FLOW.indexOf(w.status as (typeof FLOW)[number])
  const stopped = w.status === 'rejected' || w.status === 'cancelled'

  return (
    <div className="bg-ink-50/60">
      <div className="container-page max-w-3xl py-8 lg:py-12">
        <Link to="/srt/withdrawals/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950"><ArrowLeft className="size-4" /> Token withdrawals</Link>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-extrabold text-ink-950">{ngn.format(w.amount_ngn)}</h1>
          <StatusBadge status={w.status} label={w.status_label} />
        </div>
        <p className="mt-1 text-ink-600">{srt(w.tokens)} cashed out · {w.reference}</p>

        {!stopped && (
          <ol className="mt-8 grid grid-cols-4 gap-2">
            {FLOW.map((s, i) => (
              <li key={s}>
                <div className={cn('h-1.5 rounded-full', i <= stage ? 'bg-amber-400' : 'bg-ink-200')} />
                <p className={cn('mt-2 text-xs font-semibold', i <= stage ? 'text-ink-950' : 'text-ink-400')}>{LABEL[s]}</p>
              </li>
            ))}
          </ol>
        )}

        <dl className="mt-8 divide-y divide-ink-100 rounded-3xl bg-white ring-1 ring-ink-100">
          {[
            ['Tokens', srt(w.tokens)],
            ['Value', ngn.format(Number(w.amount_ngn) + Number(w.fee_ngn))],
            ['Fee (4%)', `−${ngn.format(w.fee_ngn)}`],
            ['You receive', ngn.format(w.amount_ngn)],
            ['Bank', w.bank],
            ['Account', `${w.account_name} · ${w.account_number}`],
            ['Requested', formatDate(w.created_at)],
            ...(w.processed_at ? [['Reviewed', formatDate(w.processed_at)]] : []),
            ...(w.completed_at ? [['Paid', formatDate(w.completed_at)]] : []),
            ...(w.payment_reference ? [['Payment reference', w.payment_reference]] : []),
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 px-6 py-4 text-sm"><dt className="text-ink-500">{k}</dt><dd className="text-right font-medium text-ink-950">{v}</dd></div>
          ))}
        </dl>

        {w.admin_notes && <p className="mt-6 rounded-2xl bg-white p-5 text-sm text-ink-700 ring-1 ring-ink-100"><span className="font-semibold">Note from our team:</span> {w.admin_notes}</p>}

        {w.can_cancel && (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {confirming ? (
              <>
                <span className="text-sm text-ink-700">Cancel this request?</span>
                <Button variant="danger" size="sm" onClick={cancel} disabled={busy}>{busy ? 'Cancelling…' : 'Yes, cancel it'}</Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>Keep it</Button>
              </>
            ) : <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>Cancel request</Button>}
          </div>
        )}
      </div>
    </div>
  )
}

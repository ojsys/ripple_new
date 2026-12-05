import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, RefreshCw } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/misc'
import { readErrors } from '@/components/ui/form'
import { toast } from '@/components/ui/toast'
import { Pager } from '@/pages/srt/parts'
import { Loading, Panel, StaffHeader, Table, Td, fmt, ngnFmt, usd } from './parts'

type Intent = { id: number; reference: string; partner: string; email: string; package: string | null; tokens: number; bonus_tokens: number; amount_ngn: number; amount_usd: number; created_at: string }
type Data = { count: number; page: number; pages: number; results: Intent[] }

export default function TokenPurchases() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const page = params.get('page') || '1'
  const { data } = useQuery({ queryKey: ['staff-intents', page], queryFn: () => api<Data>(`/staff/token-purchases/?page=${page}`) })
  const [busy, setBusy] = useState<number | 'all' | null>(null)
  const [arming, setArming] = useState(false)
  const refresh = () => { qc.invalidateQueries({ queryKey: ['staff-intents'] }); qc.invalidateQueries({ queryKey: ['staff-srt'] }) }

  async function confirm(intent: Intent) {
    setBusy(intent.id)
    try {
      const r = await api<{ level: 'success' | 'info'; detail: string }>(`/staff/token-purchases/${intent.id}/confirm/`, { method: 'POST' })
      toast(r.detail, r.level)
      refresh()
    } catch (e) {
      toast(readErrors(e).detail, 'error')
    } finally { setBusy(null) }
  }

  async function cleanUp() {
    setArming(false); setBusy('all')
    try {
      const r = await api<{ detail: string }>('/staff/token-purchases/clean-up/', { method: 'POST' })
      toast(r.detail, 'success')
      refresh()
    } catch (e) {
      toast(readErrors(e).detail, 'error')
    } finally { setBusy(null) }
  }

  return (
    <div className="min-h-screen bg-ink-50/60 pb-16">
      <StaffHeader title="Unconfirmed token purchases"
        subtitle="Checkouts that were started but never confirmed. Paystack sends us no webhooks, so each one is checked with Paystack before anything is credited." />
      {!data ? <Loading /> : (
        <div className="container-page space-y-6 py-8">
          {data.count === 0 ? (
            <EmptyState icon={<CheckCircle2 className="size-6" />} title="Nothing waiting">Every token checkout has been confirmed or cleaned up.</EmptyState>
          ) : (
            <Panel title={`${fmt(data.count)} waiting`} action={
              arming ? (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-ink-600">Check all {fmt(data.count)} with Paystack?</span>
                  <Button size="sm" variant="ghost" onClick={() => setArming(false)}>Cancel</Button>
                  <Button size="sm" onClick={cleanUp}>Check all</Button>
                </div>
              ) : (
                <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => setArming(true)}>
                  <RefreshCw className={busy === 'all' ? 'size-4 animate-spin' : 'size-4'} /> {busy === 'all' ? 'Checking…' : 'Check all and clean up'}
                </Button>
              )
            }>
              <p className="-mt-1 mb-4 text-sm text-ink-600">
                <strong className="font-semibold text-ink-900">Confirm</strong> credits the partner only if Paystack says the payment succeeded.
                {' '}<strong className="font-semibold text-ink-900">Check all</strong> credits the paid ones, deletes the ones Paystack reports as failed or abandoned, and leaves the rest.
              </p>
              <Table head={['Partner', 'Tokens', 'Amount', 'Started', 'Reference', '']}>
                {data.results.map((i) => (
                  <tr key={i.id}>
                    <Td><span className="font-medium text-ink-950">{i.partner}</span><p className="text-xs text-ink-500">{i.email}</p></Td>
                    <Td className="tabular-nums">{fmt(i.tokens)}{Number(i.bonus_tokens) > 0 && <span className="text-xs text-brand-700"> +{fmt(i.bonus_tokens)} bonus</span>}<p className="text-xs text-ink-500">{i.package ?? 'Custom amount'}</p></Td>
                    <Td className="tabular-nums">{ngnFmt(i.amount_ngn)}<p className="text-xs text-ink-500">{usd(i.amount_usd)}</p></Td>
                    <Td className="text-ink-500">{formatDate(i.created_at)}</Td>
                    <Td className="font-mono text-xs text-ink-600">{i.reference}</Td>
                    <Td className="text-right"><Button size="sm" disabled={busy !== null} onClick={() => confirm(i)}>{busy === i.id ? 'Checking…' : 'Confirm'}</Button></Td>
                  </tr>
                ))}
              </Table>
              <Pager page={data.page} pages={data.pages} count={data.count} onPage={(p) => setParams({ page: String(p) })} />
            </Panel>
          )}
        </div>
      )}
    </div>
  )
}

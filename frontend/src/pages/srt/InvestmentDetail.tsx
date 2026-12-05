import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, formatDate } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import { Button } from '@/components/ui/Button'
import { FormAlert, SelectField, TextAreaField, readErrors, type FieldErrors } from '@/components/ui/form'
import { Skeleton } from '@/components/ui/misc'
import { toast } from '@/components/ui/toast'
import { StatusBadge, srt, type SrtInvestment, type SrtTx } from './parts'
import { TxList } from './rows'

type Detail = SrtInvestment & {
  notes: string; transactions: SrtTx[]
  early_withdrawal: { allowed: boolean; penalty_rate: number; reasons: { value: string; label: string }[] }
}

export default function InvestmentDetail() {
  const { reference } = useParams()
  const { pathname } = useLocation()
  const { data, error } = useQuery({ queryKey: ['srt', 'investment', reference], queryFn: () => api<Detail>(`/srt/investments/${reference}/`), retry: false })
  const [withdrawing, setWithdrawing] = useState(pathname.endsWith('/modify/'))

  if (error) return <div className="container-page py-24 text-center"><h1 className="text-2xl font-bold">Investment not found</h1><Link to="/srt/investments/" className="mt-6 inline-block font-semibold text-brand-700 underline">My investments</Link></div>
  if (!data) return <div className="container-page max-w-4xl space-y-6 py-12"><Skeleton className="h-40 rounded-3xl" /><Skeleton className="h-72 rounded-3xl" /></div>

  const d = data, t = d.target
  const started = new Date(d.invested_at).getTime()
  const ends = d.maturity_date ? new Date(d.maturity_date).getTime() : started
  const progress = d.status === 'active' ? Math.min(100, Math.max(0, ((Date.now() - started) / Math.max(1, ends - started)) * 100)) : 100

  return (
    <div className="bg-ink-50/60">
      <div className="container-page max-w-4xl py-8 lg:py-12">
        <Link to="/srt/investments/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950"><ArrowLeft className="size-4" /> My investments</Link>

        <div className="mt-5 overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
          <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
            <img src={t.image || fallbackFor(t.id ?? 0)} alt="" className="size-20 rounded-2xl object-cover" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold text-ink-950">{t.title}</h1>
                <StatusBadge status={d.status} label={d.status_label} />
              </div>
              <p className="mt-1 text-sm text-ink-500">{d.reference} · invested {formatDate(d.invested_at)}</p>
              {t.slug && <Link to={`/projects/${t.slug}/`} className="mt-1 inline-block text-sm font-semibold text-brand-700 hover:underline">View venture</Link>}
            </div>
          </div>
          <dl className="grid grid-cols-2 border-t border-ink-100 sm:grid-cols-4">
            {[
              ['Invested', srt(d.tokens)],
              ['Interest', `+${srt(d.interest)}`],
              [d.status === 'matured' || d.status === 'withdrawn' ? 'Returned' : 'Back at maturity', srt(d.actual_return ?? d.expected_return)],
              ['Rate', t.annual_rate != null ? `${t.annual_rate}% · ${t.duration_months} mo` : '—'],
            ].map(([k, v]) => (
              <div key={k} className="border-ink-100 p-5 [&:not(:last-child)]:border-r"><dt className="text-xs text-ink-500">{k}</dt><dd className="mt-1 font-display text-lg font-bold text-ink-950">{v}</dd></div>
            ))}
          </dl>
          {d.maturity_date && (
            <div className="border-t border-ink-100 p-6 sm:px-8">
              <div className="flex justify-between text-xs text-ink-500">
                <span>{formatDate(d.invested_at)}</span>
                <span>{d.status === 'active' ? `${d.days_to_maturity ?? 0} days to go` : d.status_label}</span>
                <span>{formatDate(d.maturity_date)}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-100">
                <div className={cn('h-full rounded-full', d.status === 'withdrawn' ? 'bg-ink-300' : 'bg-gradient-to-r from-amber-400 to-brand-500')} style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}
        </div>

        {d.early_withdrawal.allowed && (
          <div className="mt-6">
            {withdrawing
              ? <EarlyWithdrawal d={d} onCancel={() => setWithdrawing(false)} />
              : <button onClick={() => setWithdrawing(true)} className="text-sm font-semibold text-ink-600 underline hover:text-ink-950">Need your tokens back early?</button>}
          </div>
        )}

        {d.notes && <p className="mt-6 rounded-2xl bg-white p-5 text-sm text-ink-600 ring-1 ring-ink-100">{d.notes}</p>}

        <h2 className="mb-4 mt-10 text-lg font-bold text-ink-950">Activity</h2>
        <TxList rows={d.transactions} />
      </div>
    </div>
  )
}

function EarlyWithdrawal({ d, onCancel }: { d: Detail; onCancel: () => void }) {
  const nav = useNavigate()
  const qc = useQueryClient()
  const [full, setFull] = useState(true)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)

  const rate = Number(d.early_withdrawal.penalty_rate)
  const amt = full ? Number(d.tokens) : Number(amount) || 0
  const penalty = Math.round(amt * rate * 100) / 100

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErrors({}); setDetail('')
    try {
      const r = await api<{ detail: string }>(`/srt/investments/${d.reference}/withdraw/`, {
        json: { amount: full ? null : amount, reason, notes, confirm },
      })
      toast(r.detail, 'success')
      await qc.invalidateQueries({ queryKey: ['srt'] })
      if (full) nav('/srt/investments/'); else onCancel()
    } catch (err) {
      const { detail, errors } = readErrors(err)
      setErrors(errors); setDetail(Object.keys(errors).length ? '' : detail)
    } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-3xl bg-white p-6 ring-1 ring-amber-200 sm:p-8">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
        <div>
          <h2 className="font-bold text-ink-950">Withdraw before maturity</h2>
          <p className="text-sm text-ink-600">You lose the interest on what you take out, plus a {rate * 100}% penalty.</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {[[true, 'Everything', srt(d.tokens)], [false, 'Part of it', 'Choose an amount']].map(([v, title, sub]) => (
          <button type="button" key={String(v)} onClick={() => setFull(v as boolean)}
            className={cn('rounded-2xl p-4 text-left ring-1 transition', full === v ? 'bg-amber-50 ring-2 ring-amber-400' : 'ring-ink-200 hover:ring-ink-300')}>
            <p className="font-semibold text-ink-950">{title as string}</p><p className="text-sm text-ink-500">{sub as string}</p>
          </button>
        ))}
      </div>
      {!full && (
        <div>
          <label htmlFor="ew-amount" className="mb-1.5 block text-sm font-medium text-ink-800">Amount to withdraw (SRT)</label>
          <input id="ew-amount" type="number" step="0.01" min="0.01" max={Number(d.tokens) - 0.01} value={amount} onChange={(e) => setAmount(e.target.value)}
            aria-invalid={!!errors.amount} className="block h-11 w-full rounded-xl border-0 px-4 ring-1 ring-inset ring-ink-200 focus:ring-2 focus:ring-brand-500 aria-[invalid=true]:ring-red-400" />
          {errors.amount && <p className="mt-1.5 text-sm text-red-600">{errors.amount.join(' ')}</p>}
        </div>
      )}
      <SelectField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason}>
        <option value="">Choose a reason</option>
        {d.early_withdrawal.reasons.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
      </SelectField>
      <TextAreaField label="Anything else?" optional rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      <dl className="space-y-2 rounded-2xl bg-ink-50 p-4 text-sm">
        <div className="flex justify-between"><dt className="text-ink-500">Withdrawing</dt><dd>{srt(amt)}</dd></div>
        <div className="flex justify-between"><dt className="text-ink-500">Penalty ({rate * 100}%)</dt><dd className="text-red-600">−{srt(penalty)}</dd></div>
        <div className="flex justify-between border-t border-ink-200 pt-2 font-bold"><dt>Back to your balance</dt><dd>{srt(amt - penalty)}</dd></div>
      </dl>
      <label className="flex items-start gap-3 text-sm text-ink-700">
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-0.5 size-4 rounded border-ink-300 text-brand-600" />
        I understand I will lose {srt(penalty)} and the interest on this amount.
      </label>
      {errors.confirm && <p className="text-sm text-red-600">{errors.confirm.join(' ')}</p>}
      {detail && <FormAlert>{detail}</FormAlert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="danger" disabled={busy || !confirm || !(amt > 0)}>{busy ? 'Withdrawing…' : `Withdraw ${srt(amt)}`}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Keep my investment</Button>
      </div>
    </form>
  )
}

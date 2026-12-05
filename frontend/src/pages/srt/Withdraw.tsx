import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Clock } from 'lucide-react'
import { api } from '@/lib/api'
import { Button, ButtonLink } from '@/components/ui/Button'
import { FormAlert, SelectField, TextField, readErrors, type FieldErrors } from '@/components/ui/form'
import { Skeleton } from '@/components/ui/misc'
import { toast } from '@/components/ui/toast'
import { SrtHeader, StatusBadge, ngn, srt, type Account } from './parts'

type Row = { reference: string; status: string; status_label: string; tokens: number; fee_ngn: number; amount_ngn: number; created_at: string }
type Data = {
  account: Account; token_rate_ngn: number; fee_rate: number; minimum: number
  banks: { group: string; options: { value: string; label: string }[] }[]
  open_request: Row | null
}

export default function Withdraw() {
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['srt', 'withdraw'], queryFn: () => api<Data>('/srt/withdraw/') })
  const [form, setForm] = useState({ tokens: '', bank_name: '', account_number: '', account_name: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErrors({}); setDetail('')
    try {
      const r = await api<{ reference: string; detail: string }>('/srt/withdraw/', { json: form })
      toast(r.detail, 'success')
      qc.invalidateQueries({ queryKey: ['srt'] })
      nav(`/srt/withdrawal/${r.reference}/`)
    } catch (err) {
      const { detail, errors } = readErrors(err)
      setErrors(errors); setDetail(Object.keys(errors).length ? '' : detail)
      setBusy(false)
    }
  }

  const tokens = Number(form.tokens) || 0
  const gross = tokens * (data ? Number(data.token_rate_ngn) : 2000)
  const fee = gross * (data ? Number(data.fee_rate) : 0.04)
  const min = data ? Number(data.minimum) : 100

  return (
    <>
      <SrtHeader title="Cash out tokens" subtitle="Convert SRT to naira, paid into your bank account." account={data?.account}
        action={<Link to="/srt/withdrawals/" className="hidden text-sm font-semibold text-ink-300 hover:text-white sm:block">Past withdrawals</Link>} />
      <div className="container-page py-10">
        {!data && <Skeleton className="h-96 rounded-3xl" />}
        {data?.open_request && (
          <div className="mx-auto max-w-2xl rounded-3xl bg-white p-8 text-center ring-1 ring-ink-100">
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-amber-50 text-amber-600"><Clock className="size-6" /></span>
            <h2 className="mt-4 text-xl font-bold text-ink-950">You have a withdrawal in progress</h2>
            <p className="mt-2 text-ink-600">{srt(data.open_request.tokens)} → {ngn.format(data.open_request.amount_ngn)}</p>
            <div className="mt-3"><StatusBadge status={data.open_request.status} label={data.open_request.status_label} /></div>
            <p className="mt-4 text-sm text-ink-500">You can request another once this one is processed.</p>
            <ButtonLink href={`/srt/withdrawal/${data.open_request.reference}/`} className="mt-6">View request <ArrowRight className="size-4" /></ButtonLink>
          </div>
        )}
        {data && !data.open_request && Number(data.account.spendable) < min && (
          <div className="mx-auto max-w-2xl rounded-3xl bg-white p-8 text-center ring-1 ring-ink-100">
            <h2 className="text-xl font-bold text-ink-950">Not enough tokens to cash out</h2>
            <p className="mt-2 text-ink-600">The minimum withdrawal is {srt(min)}. You have {srt(data.account.spendable)} available{Number(data.account.locked) > 0 ? ` and ${srt(data.account.locked)} locked in investments` : ''}.</p>
          </div>
        )}
        {data && !data.open_request && Number(data.account.spendable) >= min && (
          <form onSubmit={submit} className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
            <section className="space-y-5 rounded-3xl bg-white p-6 ring-1 ring-ink-100 sm:p-8">
              <TextField label="Tokens to cash out" type="number" step="0.01" min={min} max={Number(data.account.spendable)} required
                value={form.tokens} onChange={set('tokens')} error={errors.tokens}
                hint={<>Minimum {srt(min)} · <button type="button" className="font-semibold text-brand-700" onClick={() => setForm({ ...form, tokens: String(data.account.spendable) })}>Cash out all {srt(data.account.spendable)}</button></>} />
              <SelectField label="Bank" required value={form.bank_name} onChange={set('bank_name')} error={errors.bank_name}>
                <option value="">Select your bank</option>
                {data.banks.map((g) => <optgroup key={g.group} label={g.group}>{g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup>)}
              </SelectField>
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField label="Account number" inputMode="numeric" maxLength={10} pattern="[0-9]{10}" required placeholder="10 digits"
                  value={form.account_number} onChange={set('account_number')} error={errors.account_number} />
                <TextField label="Account name" required value={form.account_name} onChange={set('account_name')} error={errors.account_name} />
              </div>
              {detail && <FormAlert>{detail}</FormAlert>}
            </section>
            <aside className="h-fit rounded-3xl bg-ink-950 p-6 text-white sm:p-8 lg:sticky lg:top-24">
              <p className="text-sm font-semibold text-amber-300">Payout</p>
              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between"><dt className="text-ink-300">{srt(tokens)} × ₦2,000</dt><dd>{ngn.format(gross)}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-300">Fee ({Number(data.fee_rate) * 100}%)</dt><dd>−{ngn.format(fee)}</dd></div>
                <div className="flex justify-between border-t border-white/10 pt-3 text-base font-bold"><dt>You receive</dt><dd>{ngn.format(gross - fee)}</dd></div>
              </dl>
              <Button type="submit" size="lg" className="mt-6 w-full bg-amber-400 text-ink-950 hover:bg-amber-300" disabled={busy || tokens < min}>
                {busy ? 'Submitting…' : 'Request withdrawal'}
              </Button>
              <p className="mt-4 text-xs text-ink-400">Our team reviews each request. Tokens leave your balance once it is approved, and you can cancel while it is pending.</p>
            </aside>
          </form>
        )}
      </div>
    </>
  )
}

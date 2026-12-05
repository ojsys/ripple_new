import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, BadgeCheck, Loader2 } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, formatUSD } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/misc'
import { FormAlert, SelectField, TextAreaField, TextField, readErrors, type FieldErrors } from '@/components/ui/form'
import { toast } from '@/components/ui/toast'
import { ngn, WithdrawalStatus, type WithdrawalRow } from './withdrawalParts'

type Data = {
  project: { id: number; title: string; slug: string; company_name: string | null }
  balance: { raised_usd: number; awaiting_approval_usd: number; available_usd: number; locked_usd: number; withdrawn_usd: number; fee_rate: number; ngn_rate: number; min_usd: number }
  banks: { code: string; name: string }[]
  in_flight: WithdrawalRow[]
}

export default function WithdrawalRequest() {
  const { projectId } = useParams()
  const { data, error } = useQuery({ queryKey: ['withdraw', projectId], queryFn: () => api<Data>(`/founder/withdrawals/new/${projectId}/`), retry: false })
  if (error) return <div className="container-page py-24 text-center"><h1 className="text-2xl font-bold">You can't withdraw from this listing</h1><p className="mt-2 text-ink-600">Withdrawals are only for your approved ventures.</p><Link to="/funding/withdrawals/" className="mt-6 inline-block font-semibold text-brand-700 underline">Back to withdrawals</Link></div>
  if (!data) return <div className="container-page grid gap-8 py-12 lg:grid-cols-[1fr_360px]"><Skeleton className="h-[30rem] rounded-3xl" /><Skeleton className="h-72 rounded-3xl" /></div>
  return <RequestForm data={data} />
}

function RequestForm({ data }: { data: Data }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const b = data.balance
  const [amount, setAmount] = useState('')
  const [bank, setBank] = useState('')
  const [account, setAccount] = useState('')
  const [accountName, setAccountName] = useState('')
  const [resolved, setResolved] = useState<'idle' | 'checking' | 'ok' | 'failed'>('idle')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)
  const lookup = useRef(0)

  const value = Number(amount) || 0
  const fee = Math.round(value * Number(b.fee_rate) * 100) / 100
  const net = Math.max(0, value - fee)
  const valid = value >= Number(b.min_usd) && value <= Number(b.available_usd)

  // Look up the account holder's name as soon as bank + 10 digits are in.
  useEffect(() => {
    if (!bank || account.length !== 10) { setResolved('idle'); return }
    const id = ++lookup.current
    setResolved('checking')
    api<{ account_name: string }>('/founder/withdrawals/resolve-account/', { json: { bank_code: bank, account_number: account } })
      .then((r) => { if (id === lookup.current) { setAccountName(r.account_name); setResolved('ok') } })
      .catch(() => { if (id === lookup.current) setResolved('failed') })
  }, [bank, account])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErrors({}); setDetail('')
    try {
      const r = await api<{ reference: string; detail: string }>(`/founder/withdrawals/new/${data.project.id}/`, {
        json: { amount_usd: amount, bank_code: bank, account_number: account, account_name: accountName, notes },
      })
      toast(r.detail, 'success')
      qc.invalidateQueries({ queryKey: ['withdrawals'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      navigate(`/funding/withdrawals/${r.reference}/`)
    } catch (err) {
      const r = readErrors(err)
      setErrors(r.errors); setDetail(Object.keys(r.errors).length ? '' : r.detail); setBusy(false)
    }
  }

  return (
    <div className="bg-ink-50/60">
      <div className="container-page py-8 lg:py-12">
        <Link to="/funding/withdrawals/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950"><ArrowLeft className="size-4" /> Withdrawals</Link>
        <h1 className="mt-4 text-3xl font-extrabold text-ink-950">Withdraw from {data.project.title}</h1>

        <form onSubmit={submit} noValidate className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-6 rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100 sm:p-8">
            <FormAlert>{detail}</FormAlert>
            {data.banks.length === 0 && <FormAlert>We couldn't load the bank list from Paystack. Refresh the page in a few minutes.</FormAlert>}
            <div>
              <TextField label="Amount (USD)" inputMode="decimal" value={amount} placeholder="0.00" error={errors.amount_usd}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
                hint={`Between ${formatUSD(b.min_usd)} and ${formatUSD(b.available_usd)}.`} />
              <button type="button" onClick={() => setAmount(String(b.available_usd))} className="mt-1.5 text-sm font-semibold text-indigo-700 hover:underline">Withdraw everything available</button>
            </div>
            <SelectField label="Bank" value={bank} onChange={(e) => setBank(e.target.value)} error={errors.bank_code}>
              <option value="">Select your bank</option>
              {data.banks.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
            </SelectField>
            <TextField label="Account number" inputMode="numeric" maxLength={10} value={account} error={errors.account_number}
              onChange={(e) => setAccount(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit NUBAN" />
            <div>
              <TextField label="Account name" value={accountName} onChange={(e) => { setAccountName(e.target.value); if (resolved === 'ok') setResolved('idle') }} error={errors.account_name} />
              <p className={cn('mt-1.5 flex items-center gap-1.5 text-sm', resolved === 'ok' ? 'text-brand-700' : 'text-ink-500')}>
                {resolved === 'checking' && <><Loader2 className="size-4 animate-spin" /> Checking with the bank…</>}
                {resolved === 'ok' && <><BadgeCheck className="size-4" /> Verified with the bank</>}
                {resolved === 'failed' && "We couldn't verify this account. Check the number, or type the name exactly as the bank has it."}
                {resolved === 'idle' && 'Filled in automatically once we verify your account.'}
              </p>
            </div>
            <TextAreaField label="Notes for our team" optional rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24">
            <div className="rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100">
              <p className="text-sm text-ink-500">Available to withdraw</p>
              <p className="font-display text-3xl font-bold text-ink-950">{formatUSD(b.available_usd)}</p>
              <dl className="mt-4 space-y-2 border-t border-ink-100 pt-4 text-sm">
                <Row label="Raised (approved)" value={formatUSD(b.raised_usd)} />
                <Row label="In progress" value={formatUSD(b.locked_usd)} />
                <Row label="Already withdrawn" value={formatUSD(b.withdrawn_usd)} />
              </dl>
              {Number(b.awaiting_approval_usd) > 0 && (
                <p className="mt-4 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900">
                  {formatUSD(b.awaiting_approval_usd)} more becomes available once you{' '}
                  <Link to="/my-ventures/pending-investments/" className="font-semibold underline">approve the pending investments</Link>.
                </p>
              )}
              <dl className="mt-4 space-y-2 rounded-2xl bg-ink-50 p-4 text-sm">
                <Row label="You request" value={valid ? formatUSD(value) : '—'} />
                <Row label={`Withdrawal fee (${(Number(b.fee_rate) * 100).toFixed(0)}%)`} value={valid ? `−${formatUSD(fee)}` : '—'} />
                <div className="border-t border-ink-200 pt-2"><Row label="You receive" value={valid ? ngn.format(net * Number(b.ngn_rate)) : '—'} strong /></div>
                <p className="text-xs text-ink-500">At ₦{Number(b.ngn_rate).toLocaleString()} per dollar.</p>
              </dl>
            </div>
            <Button type="submit" variant="venture" size="lg" className="w-full" disabled={busy || !valid || !bank || account.length !== 10 || !accountName.trim() || data.banks.length === 0}>
              {busy ? 'Submitting…' : 'Request withdrawal'}
            </Button>
            <p className="px-1 text-xs text-ink-500">Our team reviews each request before paying it out, usually within 2 working days.</p>
            {data.in_flight.length > 0 && (
              <div className="rounded-3xl bg-white p-5 ring-1 ring-ink-100">
                <p className="text-sm font-bold text-ink-950">Already in progress</p>
                <ul className="mt-3 space-y-2">
                  {data.in_flight.map((w) => (
                    <li key={w.reference}><Link to={`/funding/withdrawals/${w.reference}/`} className="flex items-center justify-between text-sm hover:underline">
                      <span>{formatUSD(w.amount_usd)}</span><WithdrawalStatus status={w.status} label={w.status_label} />
                    </Link></li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </form>
      </div>
    </div>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className="flex justify-between gap-4"><dt className="text-ink-600">{label}</dt><dd className={strong ? 'font-display font-bold text-ink-950' : 'font-medium text-ink-900'}>{value}</dd></div>
}

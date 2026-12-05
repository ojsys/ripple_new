import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, Check, CreditCard, Gift, Lock, ShieldCheck, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { session } from '@/lib/session'
import type { ProjectCard } from '@/lib/types'
import { cn, formatDate, formatUSD, titleCase } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Badge, Progress, Skeleton } from '@/components/ui/misc'
import { FormAlert, TextAreaField, readErrors, type FieldErrors } from '@/components/ui/form'

type Reward = { id: number; title: string; description: string; amount: number }
type Term = {
  id: number; equity_offered: number; minimum_investment: number; maximum_investment: number | null
  valuation: number; deadline: string
}
type CheckoutData = {
  mode: 'donate' | 'invest'
  blocked: string | null
  project: ProjectCard
  min_amount_usd: number
  detail_url: string
  rewards?: Reward[]
  terms?: Term[]
  financing_type?: 'equity' | 'debt' | null
  equity_offered?: number | null
  valuation?: number | null
  interest_rate?: number | null
  repayment_period_months?: number | null
  escrow_balance_usd?: number
}
type Quote = { amount_usd: number; amount_ngn: number; fee_ngn: number; total_ngn: number }

const ngn = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 })
const PRESETS = { donate: [10, 25, 50, 100, 250], invest: [100, 250, 500, 1000, 5000] }

/** Debounced value, so the fee quote isn't refetched on every keystroke. */
function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export default function Checkout() {
  const { projectId } = useParams()
  const { data, isLoading, error } = useQuery({
    queryKey: ['checkout', projectId],
    queryFn: () => api<CheckoutData>(`/projects/${projectId}/checkout/`),
    retry: false,
  })

  if (isLoading) {
    return (
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[1fr_400px]">
        <Skeleton className="h-[36rem] rounded-3xl" /><Skeleton className="h-96 rounded-3xl" />
      </div>
    )
  }
  if (error || !data) {
    return (
      <div className="container-page py-24 text-center">
        <h1 className="text-2xl font-bold text-ink-950">We couldn't load this checkout</h1>
        <p className="mt-2 text-ink-600">{readErrors(error).detail}</p>
        <ButtonLink href="/projects/" className="mt-6">Browse projects</ButtonLink>
      </div>
    )
  }
  return <CheckoutForm data={data} />
}

function CheckoutForm({ data }: { data: CheckoutData }) {
  const [params] = useSearchParams()
  const invest = data.mode === 'invest'
  const p = data.project
  const rewards = data.rewards ?? []
  const terms = data.terms ?? []

  const initialReward = rewards.find((r) => String(r.id) === params.get('reward')) ?? null
  const [amount, setAmount] = useState(params.get('amount') || (initialReward ? String(initialReward.amount) : ''))
  const [rewardId, setRewardId] = useState<number | null>(initialReward?.id ?? null)
  const [termId, setTermId] = useState<number | null>(terms[0]?.id ?? null)
  const [message, setMessage] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')

  const reward = rewards.find((r) => r.id === rewardId) ?? null
  const term = terms.find((t) => t.id === termId) ?? null
  const value = Number(amount)
  const minimum = Math.max(data.min_amount_usd, reward?.amount ?? 0, term?.minimum_investment ?? 0)
  const maximum = term?.maximum_investment ?? null
  const valid = Number.isFinite(value) && value >= minimum && (maximum === null || value <= maximum)

  const debounced = useDebounced(valid ? value : 0)
  const quote = useQuery({
    queryKey: ['quote', debounced],
    queryFn: () => api<Quote>(`/payments/quote/?amount=${debounced}`),
    enabled: debounced > 0,
    placeholderData: (prev) => prev,
  })
  const q = valid && debounced === value ? quote.data : undefined

  const equityShare = useMemo(() => {
    if (!invest || !valid || data.financing_type === 'debt') return null
    const valuation = term?.valuation || data.valuation
    return valuation ? (value / valuation) * 100 : null
  }, [invest, valid, value, term, data.valuation])

  function pickReward(r: Reward | null) {
    setRewardId(r?.id ?? null)
    if (r && (!value || value < r.amount)) setAmount(String(r.amount))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    setDetail('')
    try {
      const body = invest
        ? { amount, terms: termId }
        : { amount, reward: rewardId, message, is_anonymous: anonymous }
      const r = await api<{ authorization_url: string }>(`/projects/${p.id}/${invest ? 'invest' : 'donate'}/`, { json: body })
      window.location.assign(r.authorization_url)
    } catch (err) {
      const r = readErrors(err)
      setErrors(r.errors)
      setDetail(Object.keys(r.errors).length ? '' : r.detail)
      setBusy(false)
    }
  }

  const tone = invest ? 'venture' : 'primary'

  return (
    <div className="bg-ink-50/60">
      <div className="container-page py-8 lg:py-12">
        <Link to={data.detail_url} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
          <ArrowLeft className="size-4" /> Back to {invest ? 'venture' : 'project'}
        </Link>
        <h1 className="mt-4 text-3xl font-extrabold text-ink-950 sm:text-4xl">
          {invest ? 'Invest in' : 'Back'} {p.title}
        </h1>

        {data.blocked ? (
          <div className="mt-8 max-w-xl"><FormAlert>{data.blocked}</FormAlert></div>
        ) : (
          <form onSubmit={submit} noValidate className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="space-y-6">
              <FormAlert>{detail}</FormAlert>

              {invest && terms.length > 0 && (
                <Card title="Choose terms" step={1}>
                  <div role="radiogroup" className="grid gap-3 sm:grid-cols-2">
                    {terms.map((t) => (
                      <RadioCard key={t.id} selected={t.id === termId} onSelect={() => setTermId(t.id)} tone="venture">
                        <p className="font-display text-2xl font-bold text-ink-950">{t.equity_offered}% <span className="text-sm font-semibold text-ink-500">equity</span></p>
                        <dl className="mt-2 space-y-1 text-sm text-ink-600">
                          <div className="flex justify-between"><dt>Minimum</dt><dd className="font-medium text-ink-900">{formatUSD(t.minimum_investment)}</dd></div>
                          {t.maximum_investment && <div className="flex justify-between"><dt>Maximum</dt><dd className="font-medium text-ink-900">{formatUSD(t.maximum_investment)}</dd></div>}
                          <div className="flex justify-between"><dt>Valuation</dt><dd className="font-medium text-ink-900">{formatUSD(t.valuation)}</dd></div>
                          <div className="flex justify-between"><dt>Closes</dt><dd className="font-medium text-ink-900">{formatDate(t.deadline)}</dd></div>
                        </dl>
                      </RadioCard>
                    ))}
                  </div>
                </Card>
              )}

              {!invest && rewards.length > 0 && (
                <Card title="Pick a reward" step={1} subtitle="Optional. Rewards set a minimum donation.">
                  <div role="radiogroup" className="grid gap-3">
                    <RadioCard selected={rewardId === null} onSelect={() => pickReward(null)}>
                      <p className="font-semibold text-ink-950">No reward, I just want to help</p>
                    </RadioCard>
                    {rewards.map((r) => (
                      <RadioCard key={r.id} selected={r.id === rewardId} onSelect={() => pickReward(r)}>
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex gap-3">
                            <Gift className="mt-0.5 size-5 shrink-0 text-brand-600" />
                            <div>
                              <p className="font-semibold text-ink-950">{r.title}</p>
                              <p className="mt-1 text-sm text-ink-600">{r.description}</p>
                            </div>
                          </div>
                          <span className="shrink-0 font-display font-bold text-ink-950">{formatUSD(r.amount)}+</span>
                        </div>
                      </RadioCard>
                    ))}
                  </div>
                </Card>
              )}

              <Card title={invest ? 'How much would you like to invest?' : 'How much would you like to give?'}
                step={(invest ? terms.length : rewards.length) > 0 ? 2 : 1}>
                <div className="flex flex-wrap gap-2">
                  {PRESETS[data.mode].filter((v) => v >= minimum && (maximum === null || v <= maximum)).map((v) => (
                    <button key={v} type="button" onClick={() => setAmount(String(v))}
                      className={cn('rounded-full px-4 py-2 text-sm font-semibold ring-1 transition',
                        value === v
                          ? invest ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-brand-600 text-white ring-brand-600'
                          : 'bg-white text-ink-700 ring-ink-200 hover:ring-ink-300')}>
                      {formatUSD(v)}
                    </button>
                  ))}
                </div>
                <label className="mt-5 block">
                  <span className="sr-only">Amount in US dollars</span>
                  <div className={cn('flex items-center rounded-2xl bg-white px-5 ring-1 ring-inset transition focus-within:ring-2',
                    errors.amount ? 'ring-red-400' : invest ? 'ring-ink-200 focus-within:ring-indigo-500' : 'ring-ink-200 focus-within:ring-brand-500')}>
                    <span className="font-display text-3xl font-bold text-ink-400">$</span>
                    <input
                      inputMode="decimal" value={amount} placeholder="0" aria-invalid={!!errors.amount}
                      onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
                      className="h-20 min-w-0 flex-1 bg-transparent px-2 font-display text-4xl font-bold text-ink-950 outline-none placeholder:text-ink-300"
                    />
                    <span className="text-sm font-semibold text-ink-500">USD</span>
                  </div>
                </label>
                <p className={cn('mt-2 text-sm', errors.amount ? 'text-red-600' : 'text-ink-500')}>
                  {errors.amount?.join(' ') ?? (
                    <>Minimum {formatUSD(minimum)}{maximum ? `, maximum ${formatUSD(maximum)}` : ''}
                      {equityShare !== null && <> · about <strong className="text-ink-800">{equityShare.toFixed(3)}%</strong> equity at this valuation</>}</>
                  )}
                </p>
              </Card>

              {!invest && (
                <Card title="Add a note" step={rewards.length > 0 ? 3 : 2}>
                  <TextAreaField label="Message to the founder" optional rows={3} value={message}
                    onChange={(e) => setMessage(e.target.value)} error={errors.message}
                    placeholder="A few words of encouragement go a long way." />
                  <label className="mt-4 flex items-center gap-3 text-sm text-ink-700">
                    <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} className="size-4 accent-brand-600" />
                    Don't show my name publicly
                  </label>
                </Card>
              )}

              {invest && (
                <div className="rounded-3xl bg-amber-50 p-6 ring-1 ring-amber-200">
                  <div className="flex gap-3">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
                    <div className="text-sm leading-relaxed text-amber-900">
                      <p className="font-semibold">Investing in startups is risky</p>
                      <p className="mt-1">
                        You could lose some or all of the money you invest, and it may be hard to sell your stake.
                        After payment, the founder reviews your investment. If they decline it, you can request a refund.
                      </p>
                      <label className="mt-4 flex items-start gap-3 font-medium">
                        <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} className="mt-0.5 size-4 accent-indigo-600" />
                        <span>I understand the risks and agree to the <a href={session.urls.investor_terms} target="_blank" rel="noreferrer" className="underline">investor terms</a>.</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <aside className="space-y-4 lg:sticky lg:top-24">
              <div className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100">
                <div className="flex gap-4 p-5">
                  <img src={p.image || fallbackFor(p.id)} alt="" className="size-20 shrink-0 rounded-2xl object-cover" />
                  <div className="min-w-0">
                    {invest && p.company_name && <p className="truncate text-xs font-semibold uppercase tracking-wider text-indigo-600">{p.company_name}</p>}
                    <p className="line-clamp-2 font-bold text-ink-950">{p.title}</p>
                    <p className="mt-1 text-xs text-ink-500">by {p.creator.name}</p>
                  </div>
                </div>
                <div className="px-5 pb-5">
                  <Progress value={p.percent_funded} tone={invest ? 'venture' : 'brand'} />
                  <p className="mt-2 text-xs text-ink-500">{formatUSD(p.total_raised)} of {formatUSD(p.funding_goal)} · {Math.round(p.percent_funded)}% funded</p>
                  {invest && data.financing_type && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Badge tone="venture">{titleCase(data.financing_type)} financing</Badge>
                      {data.financing_type === 'debt' && data.interest_rate ? <Badge>{data.interest_rate}% p.a.</Badge> : null}
                      {data.financing_type === 'debt' && data.repayment_period_months ? <Badge>{data.repayment_period_months} months</Badge> : null}
                    </div>
                  )}
                </div>

                <dl className="space-y-3 border-t border-ink-100 bg-ink-50/60 p-5 text-sm">
                  {reward && <Row label="Reward" value={reward.title} />}
                  {term && <Row label="Terms" value={`${term.equity_offered}% equity`} />}
                  <Row label={invest ? 'Investment' : 'Donation'} value={valid ? formatUSD(value) : '—'} strong />
                  <Row label="In naira" value={q ? ngn.format(q.amount_ngn) : '—'} />
                  <Row label="Payment processing" value={q ? ngn.format(q.fee_ngn) : '—'} hint="Paystack's fee, so the founder receives the full amount" />
                  <div className="border-t border-ink-200 pt-3">
                    <Row label="You pay" value={q ? ngn.format(q.total_ngn) : '—'} strong />
                  </div>
                </dl>
              </div>

              {invest && Number(data.escrow_balance_usd) > 0 && (
                <p className="flex items-center gap-2 rounded-2xl bg-white p-4 text-sm text-ink-700 ring-1 ring-ink-100">
                  <Wallet className="size-5 text-indigo-600" /> You have {formatUSD(data.escrow_balance_usd)} held in escrow.
                </p>
              )}

              <Button type="submit" variant={tone} size="lg" className="w-full"
                disabled={busy || !valid || (invest && !acknowledged)}>
                <CreditCard className="size-5" />
                {busy ? 'Redirecting to Paystack…' : q ? `Pay ${ngn.format(q.total_ngn)}` : 'Continue to payment'}
              </Button>
              <ul className="space-y-2 px-1 text-xs text-ink-500">
                <li className="flex items-center gap-2"><Lock className="size-3.5" /> Secure checkout by Paystack. We never see your card details.</li>
                <li className="flex items-center gap-2"><ShieldCheck className="size-3.5" />
                  {invest ? 'Funds are held until the founder approves your investment.' : 'You get a confirmation as soon as payment completes.'}
                </li>
              </ul>
            </aside>
          </form>
        )}
      </div>
    </div>
  )
}

function Card({ title, subtitle, step, children }: { title: string; subtitle?: string; step: number; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100 sm:p-7">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink-950 text-xs font-bold text-white">{step}</span>
        <div>
          <h2 className="text-lg font-bold text-ink-950">{title}</h2>
          {subtitle && <p className="text-sm text-ink-500">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

function RadioCard({ selected, onSelect, tone = 'brand', children }: {
  selected: boolean; onSelect: () => void; tone?: 'brand' | 'venture'; children: React.ReactNode
}) {
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onSelect}
      className={cn('relative flex w-full flex-col justify-start rounded-2xl p-4 text-left ring-1 transition',
        selected
          ? tone === 'venture' ? 'bg-indigo-50/50 ring-2 ring-indigo-500' : 'bg-brand-50/50 ring-2 ring-brand-500'
          : 'ring-ink-200 hover:ring-ink-300')}>
      {selected && (
        <span className={cn('absolute right-3 top-3 flex size-5 items-center justify-center rounded-full',
          tone === 'venture' ? 'bg-indigo-600' : 'bg-brand-600')}>
          <Check className="size-3 text-white" strokeWidth={3} />
        </span>
      )}
      {children}
    </button>
  )
}

function Row({ label, value, strong, hint }: { label: string; value: string; strong?: boolean; hint?: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-ink-600">
        {label}
        {hint && <span className="block text-xs text-ink-400">{hint}</span>}
      </dt>
      <dd className={cn('text-right', strong ? 'font-display text-base font-bold text-ink-950' : 'font-medium text-ink-900')}>{value}</dd>
    </div>
  )
}

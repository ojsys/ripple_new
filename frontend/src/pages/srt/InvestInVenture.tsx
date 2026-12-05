import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CalendarClock, Info, TrendingUp } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDate, titleCase } from '@/lib/format'
import { fallbackFor } from '@/lib/stock'
import type { ProjectCard } from '@/lib/types'
import { Button, ButtonLink } from '@/components/ui/Button'
import { FormAlert, readErrors } from '@/components/ui/form'
import { Progress, Skeleton } from '@/components/ui/misc'
import { toast } from '@/components/ui/toast'
import { ngn, srt, type Account, type SrtInvestment } from './parts'
import type { SrtTerms } from './Invest'

type Data = { project: ProjectCard; srt: SrtTerms; financing_type: string | null; account: Account; existing: SrtInvestment[]; blocked: string | null }

export default function InvestInVenture() {
  const { projectId } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data, error: loadError } = useQuery({ queryKey: ['srt', 'invest', projectId], queryFn: () => api<Data>(`/srt/ventures/${projectId}/invest/`), retry: false })
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (loadError) return <div className="container-page py-24 text-center"><h1 className="text-2xl font-bold">Venture not found</h1><Link to="/srt/invest/" className="mt-6 inline-block font-semibold text-brand-700 underline">Browse ventures</Link></div>
  if (!data) return <div className="container-page grid gap-8 py-12 lg:grid-cols-[1.4fr_1fr]"><Skeleton className="h-96 rounded-3xl" /><Skeleton className="h-96 rounded-3xl" /></div>

  const p = data.project, t = data.srt, acct = data.account
  const n = Number(amount)
  const years = t.duration_months / 12
  const interest = n > 0 ? n * (t.annual_rate / 100) * years : 0
  const maturity = new Date(); maturity.setMonth(maturity.getMonth() + t.duration_months)
  const max = Math.min(Number(acct.spendable), t.maximum ? Number(t.maximum) : Infinity, t.remaining != null ? Number(t.remaining) : Infinity)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const r = await api<{ reference: string; detail: string }>(`/srt/ventures/${projectId}/invest/`, { json: { amount } })
      toast(r.detail, 'success')
      qc.invalidateQueries({ queryKey: ['srt'] })
      nav(`/srt/investments/${r.reference}/`)
    } catch (err) {
      const { detail, errors } = readErrors(err)
      setError(errors.amount?.join(' ') || detail)
      setBusy(false)
    }
  }

  return (
    <div className="bg-ink-50/60">
      <div className="container-page py-8 lg:py-12">
        <Link to="/srt/invest/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950"><ArrowLeft className="size-4" /> All ventures</Link>
        <div className="mt-5 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
          <section className="overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
            <img src={p.image || fallbackFor(p.id)} alt="" className="aspect-[2/1] w-full object-cover" />
            <div className="p-6 sm:p-8">
              {p.company_name && <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">{p.company_name}</p>}
              <h1 className="mt-1 text-3xl font-extrabold text-ink-950">{p.title}</h1>
              <p className="mt-2 text-ink-600">{p.short_description}</p>
              <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ['Annual return', `${t.annual_rate}%`], ['Term', `${t.duration_months} months`],
                  ['Minimum', srt(t.minimum)], ['Maximum', t.maximum ? srt(t.maximum) : 'No limit'],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-2xl bg-ink-50 p-3"><dt className="text-xs text-ink-500">{k}</dt><dd className="mt-0.5 font-bold text-ink-950">{v}</dd></div>
                ))}
              </dl>
              <div className="mt-6">
                {Number(t.goal) > 0 && <Progress value={t.percent} tone="venture" />}
                <p className="mt-2 text-sm text-ink-600">
                  {srt(t.raised)} invested{Number(t.goal) > 0 ? ` of ${srt(t.goal)}` : ''} by {t.investors} partner{t.investors === 1 ? '' : 's'}
                  {p.risk_level && <> · {titleCase(p.risk_level)} risk</>}{p.stage && <> · {titleCase(p.stage)} stage</>}
                </p>
              </div>
              <Link to={`/projects/${p.slug}/`} className="mt-6 inline-flex text-sm font-semibold text-brand-700 hover:underline">Read the full venture profile</Link>
              {data.existing.length > 0 && (
                <div className="mt-6 rounded-2xl bg-brand-50 p-4 text-sm text-brand-900">
                  You already have {srt(data.existing.reduce((s, i) => s + Number(i.tokens), 0))} in this venture.{' '}
                  <Link to={`/srt/investments/${data.existing[0].reference}/`} className="font-semibold underline">View investment</Link>
                </div>
              )}
            </div>
          </section>

          <aside className="h-fit rounded-3xl bg-white p-6 ring-1 ring-ink-100 sm:p-8 lg:sticky lg:top-24">
            <h2 className="text-lg font-bold text-ink-950">Invest tokens</h2>
            <p className="mt-1 text-sm text-ink-500">Available: <span className="font-semibold text-ink-950">{srt(acct.spendable)}</span></p>
            {data.blocked ? (
              <p className="mt-6 flex items-start gap-3 rounded-2xl bg-ink-50 p-4 text-sm text-ink-700"><Info className="mt-0.5 size-5 shrink-0" />{data.blocked}</p>
            ) : Number(acct.spendable) < Number(t.minimum) ? (
              <div className="mt-6 space-y-4">
                <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">This venture needs at least {srt(t.minimum)}. Buy more tokens to invest.</p>
                <ButtonLink href="/srt/buy-tokens/" className="w-full">Buy tokens</ButtonLink>
              </div>
            ) : (
              <form onSubmit={submit} className="mt-6 space-y-5">
                <div>
                  <label htmlFor="amount" className="mb-1.5 flex justify-between text-sm font-medium text-ink-800">
                    <span>Amount</span>
                    <button type="button" onClick={() => setAmount(String(Math.floor(max * 100) / 100))} className="text-xs font-semibold text-brand-700">Use max</button>
                  </label>
                  <div className="relative">
                    <input id="amount" type="number" step="0.01" min={Number(t.minimum)} max={max} required value={amount}
                      onChange={(e) => { setAmount(e.target.value); setError('') }} placeholder={`Min ${Number(t.minimum)}`}
                      className="block h-14 w-full rounded-xl border-0 pl-4 pr-16 font-display text-2xl font-bold text-ink-950 ring-1 ring-inset ring-ink-200 focus:ring-2 focus:ring-brand-500" />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-amber-600">SRT</span>
                  </div>
                  {n > 0 && <p className="mt-1.5 text-xs text-ink-500">≈ {ngn.format(n * 2000)}</p>}
                </div>
                <dl className="space-y-2 rounded-2xl bg-ink-50 p-4 text-sm">
                  <div className="flex justify-between"><dt className="text-ink-500">Interest ({t.annual_rate}% × {years.toFixed(years % 1 ? 2 : 0)} yr)</dt><dd className="font-semibold text-brand-700">+{srt(interest)}</dd></div>
                  <div className="flex justify-between"><dt className="text-ink-500">Back at maturity</dt><dd className="font-bold text-ink-950">{srt(n + interest)}</dd></div>
                  <div className="flex justify-between"><dt className="flex items-center gap-1.5 text-ink-500"><CalendarClock className="size-3.5" />Matures around</dt><dd className="text-ink-950">{formatDate(maturity.toISOString())}</dd></div>
                </dl>
                {error && <FormAlert>{error}</FormAlert>}
                <Button type="submit" size="lg" className="w-full" disabled={busy || !(n > 0)}>
                  <TrendingUp className="size-4" /> {busy ? 'Investing…' : `Invest ${n > 0 ? srt(n) : ''}`}
                </Button>
                <p className="text-xs text-ink-500">Tokens stay locked until the term ends. Withdrawing early costs a 10% penalty.</p>
              </form>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}

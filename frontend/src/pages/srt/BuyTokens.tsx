import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Coins, Lock, Minus, Plus } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { FormAlert, readErrors } from '@/components/ui/form'
import { Skeleton } from '@/components/ui/misc'
import { SrtHeader, ngn, srt, type Account } from './parts'

type Quote = { tokens: number; amount_ngn: number; fee_ngn: number; total_ngn: number }
type Data = { allowance: { max: number; purchased: number; remaining: number }; token_rate_ngn: number; quote: Quote | null; account: Account; month: string }

const PRESETS = [5, 10, 25, 50, 100, 200]

export default function BuyTokens() {
  const [tokens, setTokens] = useState(10)
  const [debounced, setDebounced] = useState(10)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { const t = setTimeout(() => setDebounced(tokens), 250); return () => clearTimeout(t) }, [tokens])

  const { data } = useQuery({
    queryKey: ['srt', 'buy', debounced],
    queryFn: () => api<Data>(`/srt/buy/?tokens=${debounced}`),
    placeholderData: (prev) => prev,
  })
  const remaining = data?.allowance.remaining ?? 200
  const valid = Number.isInteger(tokens) && tokens >= 1 && tokens <= remaining

  async function pay() {
    setBusy(true); setError('')
    try {
      const r = await api<{ authorization_url: string }>('/srt/buy/', { json: { tokens } })
      window.location.href = r.authorization_url
    } catch (e) {
      const { detail, errors } = readErrors(e)
      setError(errors.tokens?.join(' ') || detail)
      setBusy(false)
    }
  }

  const q = data?.quote
  return (
    <>
      <SrtHeader title="Buy tokens" subtitle="1 SRT = ₦2,000. Pay securely with Paystack." account={data?.account} />
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-3xl bg-white p-6 ring-1 ring-ink-100 sm:p-8">
          <h2 className="text-lg font-bold text-ink-950">How many tokens?</h2>
          {data && (
            <div className="mt-4">
              <div className="flex justify-between text-xs text-ink-500">
                <span>{data.allowance.purchased} of {data.allowance.max} bought in {data.month}</span>
                <span>{remaining} left this month</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-100">
                <div className="h-full rounded-full bg-amber-400" style={{ width: `${(data.allowance.purchased / data.allowance.max) * 100}%` }} />
              </div>
            </div>
          )}

          {data && remaining === 0 ? (
            <div className="mt-8 flex items-start gap-3 rounded-2xl bg-ink-50 p-5 text-sm text-ink-700">
              <Lock className="mt-0.5 size-5 shrink-0 text-ink-500" />
              You have reached this month’s limit of {data.allowance.max} SRT. You can buy more from the 1st of next month.
            </div>
          ) : (
            <>
              <div className="mt-8 flex items-center justify-center gap-4">
                <button aria-label="Fewer tokens" onClick={() => setTokens((t) => Math.max(1, t - 1))}
                  className="grid size-12 place-items-center rounded-full ring-1 ring-ink-200 hover:bg-ink-50"><Minus className="size-5" /></button>
                <div className="text-center">
                  <input type="number" inputMode="numeric" min={1} max={remaining} value={Number.isNaN(tokens) ? '' : tokens}
                    onChange={(e) => { setTokens(parseInt(e.target.value, 10)); setError('') }} aria-label="Tokens"
                    className="w-40 border-0 bg-transparent p-0 text-center font-display text-6xl font-extrabold text-ink-950 focus:outline-none focus:ring-0 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
                  <p className="text-sm font-semibold text-amber-600">SRT</p>
                </div>
                <button aria-label="More tokens" onClick={() => setTokens((t) => Math.min(remaining, (t || 0) + 1))}
                  className="grid size-12 place-items-center rounded-full ring-1 ring-ink-200 hover:bg-ink-50"><Plus className="size-5" /></button>
              </div>
              <div className="mt-8 flex flex-wrap justify-center gap-2">
                {PRESETS.filter((p) => p <= remaining).map((p) => (
                  <button key={p} onClick={() => { setTokens(p); setError('') }}
                    className={cn('rounded-full px-4 py-2 text-sm font-semibold ring-1 transition',
                      tokens === p ? 'bg-ink-950 text-white ring-ink-950' : 'text-ink-700 ring-ink-200 hover:ring-ink-300')}>
                    {p} SRT
                  </button>
                ))}
              </div>
              {!valid && !Number.isNaN(tokens) && (
                <p className="mt-4 text-center text-sm text-red-600">Choose between 1 and {remaining} whole tokens.</p>
              )}
            </>
          )}
        </section>

        <aside className="h-fit rounded-3xl bg-ink-950 p-6 text-white sm:p-8 lg:sticky lg:top-24">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-300"><Coins className="size-4" /> Order summary</p>
          {!q ? <Skeleton className="mt-6 h-32 rounded-2xl bg-white/10" /> : (
            <dl className="mt-6 space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-ink-300">{q.tokens} SRT × ₦2,000</dt><dd>{ngn.format(q.amount_ngn)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-300">Payment processing</dt><dd>{ngn.format(q.fee_ngn)}</dd></div>
              <div className="flex justify-between border-t border-white/10 pt-3 text-base font-bold"><dt>You pay</dt><dd>{ngn.format(q.total_ngn)}</dd></div>
            </dl>
          )}
          {error && <div className="mt-5"><FormAlert>{error}</FormAlert></div>}
          <Button size="lg" className="mt-6 w-full bg-amber-400 text-ink-950 hover:bg-amber-300" disabled={!valid || busy || remaining === 0} onClick={pay}>
            {busy ? 'Opening Paystack…' : `Pay ${q && valid ? ngn.format(q.total_ngn) : ''}`}
          </Button>
          <p className="mt-4 text-xs text-ink-400">
            Tokens are added to your balance as soon as Paystack confirms the payment. You can buy up to 200 SRT a month.
            {data && <> After this purchase you’ll have {srt(Number(data.account.spendable) + (valid ? tokens : 0))} available.</>}
          </p>
        </aside>
      </div>
    </>
  )
}

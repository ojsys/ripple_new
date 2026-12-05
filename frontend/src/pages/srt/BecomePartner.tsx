import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { BadgeCheck, Briefcase, Coins, ShieldCheck, TrendingUp, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { session } from '@/lib/session'
import { stock } from '@/lib/stock'
import { Button, ButtonLink } from '@/components/ui/Button'
import { readErrors } from '@/components/ui/form'
import { isPartner } from './RequirePartner'

const BENEFITS = [
  { icon: Briefcase, title: 'Vetted ventures', text: 'Every venture is reviewed by our team before it is listed.' },
  { icon: TrendingUp, title: 'Fixed returns', text: 'Each venture shows its annual rate and term before you invest.' },
  { icon: Coins, title: 'Start small', text: 'Tokens cost ₦2,000 each, so you can begin with a single token.' },
  { icon: Wallet, title: 'Cash out', text: 'Turn tokens back into naira, paid to your Nigerian bank account.' },
]
const STEPS = [
  ['Join', 'Activate SRT on your existing account. It is free.'],
  ['Buy tokens', 'Pay by card or transfer through Paystack. 1 SRT = ₦2,000.'],
  ['Invest', 'Pick a venture and lock tokens in for its term.'],
  ['Earn', 'At maturity your tokens come back with the interest.'],
]

export default function BecomePartner() {
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (isPartner()) return <Navigate to="/srt/" replace />

  async function join() {
    if (!agree) { setError('Please accept the terms to continue.'); return }
    setBusy(true); setError('')
    try {
      const r = await api<{ redirect: string }>('/srt/join/', { json: { agree_terms: true } })
      // Full load so the session (menu, partner flag) is rebuilt by the server.
      window.location.href = r.redirect
    } catch (e) {
      const { detail, errors } = readErrors(e)
      setError(errors.agree_terms?.join(' ') || detail)
      setBusy(false)
    }
  }

  const user = session.user
  return (
    <>
      <section className="relative overflow-hidden bg-ink-950">
        <img fetchPriority="high" src={stock.lagos} alt="" className="absolute inset-0 size-full object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/90 to-ink-950/40" />
        <div className="container-page relative grid gap-12 py-20 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:py-28">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-amber-300"><Coins className="size-4" /> StartUpRipple Tokens</p>
            <h1 className="mt-4 text-4xl font-extrabold leading-tight text-white sm:text-5xl">Back African ventures with SRT tokens</h1>
            <p className="mt-5 max-w-xl text-lg text-ink-300">
              Become an SRT partner to invest in vetted startups, earn a fixed return over each venture’s term, and cash out to your bank.
            </p>
          </div>

          <div className="rounded-3xl bg-white p-7 shadow-2xl">
            {user ? (
              <>
                <h2 className="text-xl font-bold text-ink-950">Join as an SRT partner</h2>
                <ul className="mt-5 space-y-3 text-sm text-ink-700">
                  <li className="flex gap-3"><BadgeCheck className="size-5 shrink-0 text-brand-600" /> Free for existing members</li>
                  <li className="flex gap-3"><BadgeCheck className="size-5 shrink-0 text-brand-600" /> Your {user.user_type_label.toLowerCase()} account stays as it is</li>
                  <li className="flex gap-3"><BadgeCheck className="size-5 shrink-0 text-brand-600" /> Start investing as soon as you buy tokens</li>
                </ul>
                <label className="mt-6 flex items-start gap-3 rounded-2xl bg-ink-50 p-4 text-sm text-ink-700">
                  <input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); setError('') }}
                    className="mt-0.5 size-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500" />
                  <span>
                    I agree to the <a href={session.urls.terms} className="font-semibold text-brand-700 underline">Terms &amp; Conditions</a> and
                    the <a href={session.urls.investor_terms} className="font-semibold text-brand-700 underline">Investment Risk Disclosure</a>.
                  </span>
                </label>
                {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
                <Button size="lg" className="mt-5 w-full" onClick={join} disabled={busy}>{busy ? 'Joining…' : 'Become an SRT partner'}</Button>
              </>
            ) : (
              <>
                <h2 className="text-xl font-bold text-ink-950">Log in to join</h2>
                <p className="mt-2 text-sm text-ink-600">SRT is available to every StartUpRipple member.</p>
                <ButtonLink href={`${session.urls.login}?next=${encodeURIComponent('/srt/become-partner/')}`} size="lg" className="mt-6 w-full">Log in</ButtonLink>
                <p className="mt-4 text-center text-sm text-ink-600">New here? <a href={session.urls.signup} className="font-semibold text-brand-700 underline">Create an account</a></p>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="container-page py-20">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map((b) => (
            <div key={b.title} className="rounded-3xl bg-white p-6 ring-1 ring-ink-100">
              <span className="grid size-11 place-items-center rounded-2xl bg-amber-50 text-amber-700"><b.icon className="size-5" /></span>
              <h3 className="mt-4 font-bold text-ink-950">{b.title}</h3>
              <p className="mt-1.5 text-sm text-ink-600">{b.text}</p>
            </div>
          ))}
        </div>

        <h2 className="mt-20 text-center text-3xl font-extrabold text-ink-950">How it works</h2>
        <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="relative rounded-3xl bg-ink-50 p-6">
              <span className="font-display text-4xl font-extrabold text-amber-400">{i + 1}</span>
              <h3 className="mt-2 font-bold text-ink-950">{title}</h3>
              <p className="mt-1.5 text-sm text-ink-600">{text}</p>
            </li>
          ))}
        </ol>
        <p className="mx-auto mt-10 flex max-w-2xl items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
          <ShieldCheck className="mt-0.5 size-5 shrink-0" />
          Investing in early-stage ventures carries risk. Withdrawing before a venture’s term ends costs a 10% penalty, and cashing out tokens has a 4% fee.
        </p>
      </section>
    </>
  )
}

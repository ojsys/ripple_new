import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, Coins, HandHeart, Rocket, TrendingUp } from 'lucide-react'
import { api } from '@/lib/api'
import { session } from '@/lib/session'
import { cn, formatUSD } from '@/lib/format'
import type { SessionUser } from '@/lib/types'
import { Button, ButtonLink } from '@/components/ui/Button'
import { FormAlert, PasswordField, TextField, readErrors, type FieldErrors } from '@/components/ui/form'
import { AuthHeader } from '@/components/layout/AuthLayout'

type UserType = SessionUser['user_type']
type Fees = Record<UserType, { usd: number; ngn: number }>

const ROLES: { type: UserType; title: string; body: string; icon: typeof Rocket; tone: string }[] = [
  { type: 'founder', title: 'Founder', body: 'Raise donations or investment for your project or venture.', icon: Rocket, tone: 'bg-brand-50 text-brand-700' },
  { type: 'donor', title: 'Donor', body: 'Back projects you believe in and follow their progress.', icon: HandHeart, tone: 'bg-rose-50 text-rose-600' },
  { type: 'investor', title: 'Investor', body: 'Invest in vetted ventures through equity or debt.', icon: TrendingUp, tone: 'bg-indigo-50 text-indigo-600' },
  { type: 'partner', title: 'SRT Partner', body: 'Buy SRT tokens and spread them across ventures.', icon: Coins, tone: 'bg-amber-50 text-amber-700' },
]

export default function Signup() {
  const [step, setStep] = useState<1 | 2>(1)
  const [userType, setUserType] = useState<UserType | null>(null)
  const { data } = useQuery({ queryKey: ['signup-options'], queryFn: () => api<{ fees: Fees }>('/auth/signup/options/') })
  useEffect(() => { window.scrollTo({ top: 0 }) }, [step])

  if (session.user) {
    return (
      <>
        <AuthHeader title="You already have an account" subtitle={<>Signed in as <strong>{session.user.email}</strong>.</>} />
        <ButtonLink href={session.urls.dashboard} size="lg">Go to dashboard <ArrowRight className="size-5" /></ButtonLink>
      </>
    )
  }

  return (
    <>
      <Steps step={step} />
      {step === 1 ? (
        <RoleStep fees={data?.fees} value={userType} onChange={setUserType} onNext={() => setStep(2)} />
      ) : (
        <DetailsStep userType={userType!} fee={data?.fees[userType!]} onBack={() => setStep(1)} />
      )}
      <p className="mt-8 text-center text-sm text-ink-600">
        Already have an account? <Link to="/accounts/login/" className="font-semibold text-brand-700 hover:underline">Log in</Link>
      </p>
    </>
  )
}

function Steps({ step }: { step: number }) {
  return (
    <ol className="mb-8 flex items-center gap-3 text-sm font-medium">
      {['Account type', 'Your details'].map((label, i) => {
        const n = i + 1
        const done = step > n
        return (
          <li key={label} className="flex items-center gap-3">
            {i > 0 && <span className="h-px w-8 bg-ink-200" />}
            <span className={cn('flex size-7 items-center justify-center rounded-full text-xs font-bold',
              done ? 'bg-brand-600 text-white' : step === n ? 'bg-ink-950 text-white' : 'bg-ink-100 text-ink-500')}>
              {done ? <Check className="size-4" /> : n}
            </span>
            <span className={step >= n ? 'text-ink-900' : 'text-ink-400'}>{label}</span>
          </li>
        )
      })}
    </ol>
  )
}

function feeLabel(fee?: { usd: number }) {
  if (!fee) return ''
  return fee.usd > 0 ? `${formatUSD(fee.usd)} one-time fee` : 'Free'
}

function RoleStep({ fees, value, onChange, onNext }: {
  fees?: Fees; value: UserType | null; onChange: (t: UserType) => void; onNext: () => void
}) {
  return (
    <>
      <AuthHeader title="Join StartUpRipple" subtitle="How do you want to take part? You can't change this later, so pick the one that fits best." />
      <div role="radiogroup" className="grid gap-3">
        {ROLES.map(({ icon: Icon, ...r }) => {
          const selected = value === r.type
          return (
            <button
              key={r.type} type="button" role="radio" aria-checked={selected} onClick={() => onChange(r.type)}
              className={cn('flex items-center gap-4 rounded-2xl p-4 text-left ring-1 transition',
                selected ? 'bg-brand-50/50 ring-2 ring-brand-500' : 'ring-ink-200 hover:ring-ink-300 hover:bg-ink-50/50')}
            >
              <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-xl', r.tone)}><Icon className="size-6" /></span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2">
                  <span className="font-bold text-ink-950">{r.title}</span>
                  {fees && (
                    <span className={cn('text-xs font-semibold', fees[r.type].usd > 0 ? 'text-ink-500' : 'text-brand-700')}>
                      {feeLabel(fees[r.type])}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-sm text-ink-600">{r.body}</span>
              </span>
              <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full ring-2',
                selected ? 'bg-brand-600 ring-brand-600' : 'ring-ink-300')}>
                {selected && <Check className="size-3 text-white" strokeWidth={3} />}
              </span>
            </button>
          )
        })}
      </div>
      <Button size="lg" className="mt-6 w-full" disabled={!value} onClick={onNext}>
        Continue <ArrowRight className="size-5" />
      </Button>
    </>
  )
}

function DetailsStep({ userType, fee, onBack }: { userType: UserType; fee?: { usd: number; ngn: number }; onBack: () => void }) {
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', phone_number: '', password: '', password2: '' })
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')
  const role = ROLES.find((r) => r.type === userType)!
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    setDetail('')
    try {
      const r = await api<{ redirect: string }>('/auth/signup/', { json: { ...form, user_type: userType } })
      window.location.assign(r.redirect)
    } catch (err) {
      const { detail, errors } = readErrors(err)
      setErrors(errors)
      setDetail(Object.keys(errors).length ? '' : detail)
      setBusy(false)
    }
  }

  const paid = (fee?.usd ?? 0) > 0
  return (
    <>
      <button onClick={onBack} className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
        <ArrowLeft className="size-4" /> Change account type
      </button>
      <AuthHeader title={`Create your ${role.title.toLowerCase()} account`} subtitle={
        paid
          ? <>Next you'll pay a one-time registration fee of <strong>{formatUSD(fee!.usd)}</strong> through Paystack. Your account is created once payment succeeds.</>
          : 'Free to join. Your account is ready as soon as you sign up.'
      } />
      <form onSubmit={submit} className="space-y-5" noValidate>
        <FormAlert>{detail}</FormAlert>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="First name" autoComplete="given-name" required value={form.first_name} onChange={set('first_name')} error={errors.first_name} />
          <TextField label="Last name" autoComplete="family-name" required value={form.last_name} onChange={set('last_name')} error={errors.last_name} />
        </div>
        <TextField label="Email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} error={errors.email} />
        <TextField label="Phone number" type="tel" autoComplete="tel" required placeholder="+234…" value={form.phone_number} onChange={set('phone_number')} error={errors.phone_number} />
        <PasswordField label="Password" autoComplete="new-password" required value={form.password} onChange={set('password')} error={errors.password}
          hint="At least 8 characters. Avoid common words or only numbers." />
        <PasswordField label="Confirm password" autoComplete="new-password" required value={form.password2} onChange={set('password2')} error={errors.password2} />
        <label className="flex items-start gap-3 text-sm text-ink-600">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 rounded border-ink-300 accent-brand-600" />
          <span>
            I agree to the <a href={session.urls.terms} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">terms of service</a> and{' '}
            <a href={session.urls.privacy} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">privacy policy</a>
            {userType === 'investor' || userType === 'partner' ? <>, and the <a href={session.urls.investor_terms} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">investor terms</a></> : null}.
          </span>
        </label>
        <Button type="submit" size="lg" className="w-full" disabled={busy || !agree}>
          {busy ? 'Creating account…' : paid ? 'Continue to payment' : 'Create account'}
          {!busy && <ArrowRight className="size-5" />}
        </Button>
      </form>
    </>
  )
}

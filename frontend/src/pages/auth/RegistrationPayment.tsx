import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Clock, CreditCard, Lock, RotateCcw, ShieldCheck } from 'lucide-react'
import { api } from '@/lib/api'
import { formatUSD } from '@/lib/format'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/misc'
import { FormAlert, readErrors } from '@/components/ui/form'
import { AuthHeader } from '@/components/layout/AuthLayout'

type Pending = {
  first_name: string; email: string; user_type: string; user_type_label: string
  fee_usd: number; fee_ngn: number; expires_at: string; status: 'pending' | 'successful' | 'failed'
}

const ngn = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 })

export default function RegistrationPayment() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['registration-payment'], queryFn: () => api<Pending>('/auth/registration-payment/'), retry: false,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (isLoading) return <Skeleton className="h-96" />
  if (isError || !data) {
    return (
      <>
        <span className="mb-6 flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><RotateCcw className="size-7" /></span>
        <AuthHeader title="Let's start again" subtitle="We couldn't find a registration waiting for payment. It may have expired after 24 hours, or it was started in another browser." />
        <ButtonLink href="/accounts/signup/" size="lg">Start sign-up</ButtonLink>
      </>
    )
  }

  async function pay() {
    setBusy(true)
    setError('')
    try {
      const r = await api<{ authorization_url: string }>('/auth/registration-payment/initialize/', { method: 'POST' })
      window.location.assign(r.authorization_url)
    } catch (err) {
      setError(readErrors(err).detail)
      setBusy(false)
    }
  }

  const hoursLeft = Math.max(0, Math.round((new Date(data.expires_at).getTime() - Date.now()) / 3_600_000))

  return (
    <>
      <AuthHeader title={`Almost there, ${data.first_name}`} subtitle={<>Pay the one-time {data.user_type_label.toLowerCase()} registration fee to activate your account for <strong>{data.email}</strong>.</>} />

      <div className="overflow-hidden rounded-3xl ring-1 ring-ink-200">
        <div className="bg-ink-950 p-6 text-white">
          <p className="text-sm text-ink-300">{data.user_type_label} registration</p>
          <p className="mt-1 font-display text-4xl font-extrabold">{formatUSD(data.fee_usd)}</p>
          <p className="mt-1 text-sm text-ink-300">Charged as {ngn.format(data.fee_ngn)} via Paystack</p>
        </div>
        <ul className="space-y-3 p-6 text-sm text-ink-700">
          <li className="flex items-center gap-3"><ShieldCheck className="size-5 text-brand-600" />One-time fee. No subscription.</li>
          <li className="flex items-center gap-3"><Lock className="size-5 text-brand-600" />Card details are handled by Paystack, never stored by us</li>
          <li className="flex items-center gap-3"><Clock className="size-5 text-brand-600" />This registration is held for about {hoursLeft} more hour{hoursLeft === 1 ? '' : 's'}</li>
        </ul>
      </div>

      <div className="mt-6 space-y-4">
        <FormAlert>{error}</FormAlert>
        {data.status === 'failed' && !error && (
          <FormAlert>Your last payment attempt didn't go through. You can try again.</FormAlert>
        )}
        <Button size="lg" className="w-full" onClick={pay} disabled={busy}>
          <CreditCard className="size-5" /> {busy ? 'Redirecting to Paystack…' : `Pay ${formatUSD(data.fee_usd)}`}
        </Button>
        <p className="text-center text-xs text-ink-500">You'll return to StartUpRipple automatically once payment is complete.</p>
      </div>
    </>
  )
}

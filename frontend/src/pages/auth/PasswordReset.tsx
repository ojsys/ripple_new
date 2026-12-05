import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CheckCircle2, MailCheck, ShieldAlert } from 'lucide-react'
import { api } from '@/lib/api'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/misc'
import { FormAlert, PasswordField, TextField, readErrors, type FieldErrors } from '@/components/ui/form'
import { AuthHeader } from '@/components/layout/AuthLayout'

function BackToLogin() {
  return (
    <Link to="/accounts/login/" className="mt-8 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-950">
      <ArrowLeft className="size-4" /> Back to log in
    </Link>
  )
}

function StatusIcon({ icon: Icon, tone }: { icon: typeof MailCheck; tone: string }) {
  return <span className={`mb-6 flex size-14 items-center justify-center rounded-2xl ${tone}`}><Icon className="size-7" /></span>
}

export function PasswordResetRequest() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    setDetail('')
    try {
      await api('/auth/password-reset/', { json: { email } })
      navigate('/accounts/password_reset/done/', { state: { email } })
    } catch (err) {
      const r = readErrors(err)
      setErrors(r.errors)
      setDetail(Object.keys(r.errors).length ? '' : r.detail)
      setBusy(false)
    }
  }

  return (
    <>
      <AuthHeader title="Reset your password" subtitle="Enter the email you signed up with and we'll send you a link to choose a new password." />
      <form onSubmit={submit} className="space-y-5" noValidate>
        <FormAlert>{detail}</FormAlert>
        <TextField label="Email" type="email" autoComplete="email" autoFocus required value={email}
          onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</Button>
      </form>
      <BackToLogin />
    </>
  )
}

export function PasswordResetDone() {
  return (
    <>
      <StatusIcon icon={MailCheck} tone="bg-brand-50 text-brand-600" />
      <AuthHeader title="Check your email" subtitle="If an account exists for that address, we've sent a link to reset your password. It expires in 24 hours. Check your spam folder if it doesn't arrive in a few minutes." />
      <ButtonLink href="/accounts/password_reset/" variant="secondary">Send another link</ButtonLink>
      <div><BackToLogin /></div>
    </>
  )
}

export function PasswordResetConfirm() {
  const { uidb64, token } = useParams()
  const navigate = useNavigate()
  const path = `/auth/password-reset/${uidb64}/${token}/`
  const check = useQuery({ queryKey: ['reset-link', uidb64, token], queryFn: () => api(path), retry: false })
  const [form, setForm] = useState({ new_password1: '', new_password2: '' })
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')

  if (check.isLoading) return <Skeleton className="h-64" />
  if (check.isError) {
    return (
      <>
        <StatusIcon icon={ShieldAlert} tone="bg-amber-50 text-amber-600" />
        <AuthHeader title="This link has expired" subtitle="Password reset links work once and expire after 24 hours. Request a new one to continue." />
        <ButtonLink href="/accounts/password_reset/" size="lg">Request a new link</ButtonLink>
      </>
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    setDetail('')
    try {
      await api(path, { json: form })
      navigate('/accounts/reset/done/', { replace: true })
    } catch (err) {
      const r = readErrors(err)
      setErrors(r.errors)
      setDetail(Object.keys(r.errors).length ? '' : r.detail)
      setBusy(false)
    }
  }

  return (
    <>
      <AuthHeader title="Choose a new password" subtitle="Make it at least 8 characters, and not something you use elsewhere." />
      <form onSubmit={submit} className="space-y-5" noValidate>
        <FormAlert>{detail}</FormAlert>
        <PasswordField label="New password" autoComplete="new-password" autoFocus required value={form.new_password1}
          onChange={(e) => setForm((f) => ({ ...f, new_password1: e.target.value }))} error={errors.new_password1} />
        <PasswordField label="Confirm new password" autoComplete="new-password" required value={form.new_password2}
          onChange={(e) => setForm((f) => ({ ...f, new_password2: e.target.value }))} error={errors.new_password2} />
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</Button>
      </form>
    </>
  )
}

export function PasswordResetComplete() {
  return (
    <>
      <StatusIcon icon={CheckCircle2} tone="bg-brand-50 text-brand-600" />
      <AuthHeader title="Password updated" subtitle="Your password has been changed. You can now log in with your new password." />
      <ButtonLink href="/accounts/login/" size="lg">Log in</ButtonLink>
    </>
  )
}

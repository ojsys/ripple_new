import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { api } from '@/lib/api'
import { session } from '@/lib/session'
import { Button, ButtonLink } from '@/components/ui/Button'
import { FormAlert, PasswordField, TextField, readErrors } from '@/components/ui/form'
import { AuthHeader } from '@/components/layout/AuthLayout'

export default function Login() {
  const [params] = useSearchParams()
  const next = params.get('next') || ''
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (session.user) {
    return (
      <>
        <AuthHeader title="You're already signed in" subtitle={<>Signed in as <strong>{session.user.email}</strong>.</>} />
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={next || session.urls.dashboard} size="lg">Continue <ArrowRight className="size-5" /></ButtonLink>
          <ButtonLink href={session.urls.logout} variant="secondary" size="lg">Log out</ButtonLink>
        </div>
      </>
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const r = await api<{ redirect: string }>('/auth/login/', { json: { identifier, password, next } })
      // Full navigation so the new session (and CSRF token) is picked up everywhere.
      window.location.assign(r.redirect)
    } catch (err) {
      setError(readErrors(err).detail)
      setBusy(false)
    }
  }

  return (
    <>
      <AuthHeader title="Welcome back" subtitle="Log in to manage your projects, donations and investments." />
      <form onSubmit={submit} className="space-y-5" noValidate>
        <FormAlert>{error}</FormAlert>
        <TextField label="Email" type="text" inputMode="email" autoComplete="username" autoFocus required
          value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="you@example.com" />
        <div>
          <PasswordField label="Password" autoComplete="current-password" required
            value={password} onChange={(e) => setPassword(e.target.value)} />
          <div className="mt-2 text-right">
            <Link to="/accounts/password_reset/" className="text-sm font-semibold text-brand-700 hover:underline">Forgot password?</Link>
          </div>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-ink-600">
        New to StartUpRipple?{' '}
        <Link to="/accounts/signup/" className="font-semibold text-brand-700 hover:underline">Create an account</Link>
      </p>
    </>
  )
}

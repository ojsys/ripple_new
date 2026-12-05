import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, Camera, Coins, MailWarning } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { session } from '@/lib/session'
import { Button } from '@/components/ui/Button'
import { Avatar, Badge, Skeleton } from '@/components/ui/misc'
import { FileField, FormAlert, SelectField, TextAreaField, TextField, focusFirstError, readErrors, type FieldErrors } from '@/components/ui/form'
import { toast } from '@/components/ui/toast'
import { PageHeader } from '@/components/PageParts'

type Data = {
  username: string; email: string; email_verified: boolean; user_type: string; user_type_label: string
  avatar: string | null; joined: string
  base: Record<string, string>
  countries: { value: string; label: string }[]
  profile: Record<string, string | null> | null
  links: { partner_profile: string | null }
}

export default function Account() {
  const { data } = useQuery({ queryKey: ['account'], queryFn: () => api<Data>('/account/') })
  return (
    <div className="bg-ink-50/60 pb-16">
      <PageHeader eyebrow="Account" title="Your account" subtitle="Your details, public profile and sign-in settings." />
      {!data ? (
        <div className="container-page max-w-3xl space-y-6 py-8"><Skeleton className="h-40 rounded-3xl" /><Skeleton className="h-96 rounded-3xl" /></div>
      ) : (
        <div className="container-page max-w-3xl space-y-6 py-8">
          <Identity data={data} />
          <Details data={data} />
          <Password />
        </div>
      )}
    </div>
  )
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100 sm:p-8">
      <h2 className="text-lg font-bold text-ink-950">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-ink-600">{subtitle}</p>}
      <div className="mt-6">{children}</div>
    </section>
  )
}

function Identity({ data }: { data: Data }) {
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<'photo' | 'email' | null>(null)
  const name = [data.base.first_name, data.base.last_name].filter(Boolean).join(' ') || data.username

  async function upload(file: File) {
    setBusy('photo')
    const body = new FormData()
    body.append('profile_image', file)
    try {
      const r = await api<{ detail: string; avatar: string }>('/account/avatar/', { method: 'POST', body })
      if (session.user) session.user.avatar = r.avatar
      qc.invalidateQueries({ queryKey: ['account'] })
      toast(r.detail, 'success')
    } catch (e) {
      const { detail, errors } = readErrors(e)
      toast(errors.profile_image?.[0] ?? detail, 'error')
    } finally {
      setBusy(null)
      if (input.current) input.current.value = ''
    }
  }

  async function resend() {
    setBusy('email')
    try {
      toast((await api<{ detail: string }>('/account/verify-email/', { method: 'POST' })).detail, 'success')
    } catch (e) {
      toast(readErrors(e).detail, 'error')
    } finally { setBusy(null) }
  }

  return (
    <section className="flex flex-col gap-6 rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100 sm:flex-row sm:items-center sm:p-8">
      <div className="relative shrink-0">
        <Avatar src={data.avatar} name={name} className="size-20 text-2xl" />
        <button type="button" onClick={() => input.current?.click()} disabled={busy !== null}
          className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full bg-ink-950 text-white ring-2 ring-white hover:bg-ink-800"
          aria-label="Change profile photo">
          <Camera className="size-4" />
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/gif,image/webp" className="sr-only" tabIndex={-1} aria-hidden aria-label="Profile photo"
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xl font-bold text-ink-950">{name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-ink-600">
          <span className="truncate">{data.email}</span>
          {data.email_verified
            ? <Badge tone="brand"><BadgeCheck className="size-3.5" /> Verified</Badge>
            : <Badge tone="amber"><MailWarning className="size-3.5" /> Not verified</Badge>}
        </p>
        <p className="mt-1 text-xs text-ink-500">{data.user_type_label} · joined {formatDate(data.joined)}{busy === 'photo' && ' · uploading photo…'}</p>
        {!data.email_verified && (
          <Button size="sm" variant="secondary" className="mt-3" disabled={busy !== null} onClick={resend}>
            {busy === 'email' ? 'Sending…' : 'Send verification link'}
          </Button>
        )}
        <p className="mt-3 text-xs text-ink-500">
          To change your email address or account type, <Link to="/cms/contact/" className="font-semibold text-brand-700 hover:underline">contact us</Link>.
        </p>
      </div>
    </section>
  )
}

function Details({ data }: { data: Data }) {
  const qc = useQueryClient()
  const form = useRef<HTMLFormElement>(null)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')
  const b = data.base
  const p = data.profile ?? {}
  const v = (k: string) => (p[k] as string) || ''

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErrors({}); setDetail('')
    const body = new FormData(form.current!)
    for (const key of ['image', 'cv']) {
      const f = body.get(key)
      if (f instanceof File && f.size === 0) body.delete(key)
    }
    try {
      const r = await api<{ detail: string }>('/account/', { method: 'POST', body })
      toast(r.detail, 'success')
      qc.invalidateQueries({ queryKey: ['account'] })
    } catch (err) {
      const r = readErrors(err)
      setErrors(r.errors)
      setDetail(Object.keys(r.errors).length ? 'Please fix the highlighted fields.' : r.detail)
      focusFirstError(form.current)
    } finally { setBusy(false) }
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-6">
      <Card title="Personal details" subtitle="Only you and the StartUpRipple team see these.">
        <div className="space-y-5">
          <FormAlert>{detail}</FormAlert>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField name="first_name" label="First name" required defaultValue={b.first_name} autoComplete="given-name" error={errors.first_name} />
            <TextField name="last_name" label="Last name" required defaultValue={b.last_name} autoComplete="family-name" error={errors.last_name} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField name="phone_number" label="Phone number" type="tel" required defaultValue={b.phone_number} autoComplete="tel" error={errors.phone_number} />
            <TextField name="location" label="Location" optional placeholder="City, country" defaultValue={b.location} error={errors.location} />
          </div>
          <TextField name="address_line1" label="Address" optional placeholder="Street address" defaultValue={b.address_line1} autoComplete="address-line1" error={errors.address_line1} />
          <TextField name="address_line2" label="Address line 2" optional placeholder="Apartment, suite, building" defaultValue={b.address_line2} autoComplete="address-line2" error={errors.address_line2} />
          <div className="grid gap-5 sm:grid-cols-3">
            <TextField name="city" label="City" optional defaultValue={b.city} autoComplete="address-level2" error={errors.city} />
            <TextField name="state_province" label="State" optional defaultValue={b.state_province} autoComplete="address-level1" error={errors.state_province} />
            <TextField name="postal_code" label="Postal code" optional defaultValue={b.postal_code} autoComplete="postal-code" error={errors.postal_code} />
          </div>
          <SelectField name="country" label="Country" optional defaultValue={b.country} error={errors.country}>
            <option value="">Select a country</option>
            {data.countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </SelectField>
        </div>
      </Card>

      {data.user_type === 'founder' && (
        <Card title="Founder profile" subtitle="Shown to backers on your listings.">
          <div className="space-y-5">
            <FileField name="image" label="Public photo" accept="image/*" preview current={p.image} optional error={errors.image} />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField name="company_name" label="Company name" optional defaultValue={v('company_name')} error={errors.company_name} />
              <TextField name="industry" label="Industry" optional placeholder="e.g. AgriTech" defaultValue={v('industry')} error={errors.industry} />
            </div>
            <TextField name="website" label="Website" type="url" optional placeholder="https://" defaultValue={v('website')} error={errors.website} />
            <TextAreaField name="bio" label="Short bio" required rows={4} defaultValue={v('bio')} error={errors.bio} />
            <TextAreaField name="experience" label="Experience" optional rows={4} defaultValue={v('experience')} error={errors.experience} />
            <FileField name="cv" label="CV / résumé" accept=".pdf,.doc,.docx" optional current={p.cv} error={errors.cv} />
          </div>
        </Card>
      )}

      {data.user_type === 'investor' && (
        <Card title="Investor profile" subtitle="Helps founders understand what you look for.">
          <div className="space-y-5">
            <TextAreaField name="investment_focus" label="Investment focus" required rows={3} defaultValue={v('investment_focus')} error={errors.investment_focus} />
            <TextField name="preferred_industries" label="Preferred industries" required defaultValue={v('preferred_industries')} error={errors.preferred_industries} />
          </div>
        </Card>
      )}

      {data.links.partner_profile && (
        <Link to={data.links.partner_profile} className="flex items-center gap-4 rounded-3xl bg-ink-950 p-6 text-white hover:bg-ink-900">
          <span className="grid size-11 place-items-center rounded-2xl bg-amber-400/15 text-amber-300"><Coins className="size-5" /></span>
          <span><span className="block font-semibold">SRT partner profile</span><span className="text-sm text-ink-300">Your company, occupation and risk profile live in the partner portal.</span></span>
        </Link>
      )}

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button>
      </div>
    </form>
  )
}

function Password() {
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = e.currentTarget
    setBusy(true); setErrors({}); setDetail('')
    try {
      const r = await api<{ detail: string }>('/account/password/', { method: 'POST', json: Object.fromEntries(new FormData(f)) })
      toast(r.detail, 'success')
      f.reset()
    } catch (err) {
      const r = readErrors(err)
      setErrors(r.errors)
      setDetail(r.errors.__all__?.[0] ?? (Object.keys(r.errors).length ? '' : r.detail))
    } finally { setBusy(false) }
  }

  return (
    <Card title="Password" subtitle="You’ll stay signed in on this device.">
      <form onSubmit={submit} noValidate className="space-y-5">
        <FormAlert>{detail}</FormAlert>
        <TextField name="old_password" label="Current password" type="password" required autoComplete="current-password" error={errors.old_password} />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField name="new_password1" label="New password" type="password" required autoComplete="new-password" error={errors.new_password1} />
          <TextField name="new_password2" label="Repeat new password" type="password" required autoComplete="new-password" error={errors.new_password2} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Link to="/accounts/password_reset/" className="text-sm font-semibold text-brand-700 hover:underline">Forgot it?</Link>
          <Button type="submit" variant="secondary" disabled={busy}>{busy ? 'Changing…' : 'Change password'}</Button>
        </div>
      </form>
    </Card>
  )
}

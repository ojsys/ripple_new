import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/misc'
import { FileField, FormAlert, TextAreaField, TextField, readErrors, type FieldErrors } from '@/components/ui/form'
import { AuthHeader } from '@/components/layout/AuthLayout'

type ProfileData = {
  user_type: 'founder' | 'investor' | 'donor' | 'partner'
  user_type_label: string
  base: { first_name: string; last_name: string; phone_number: string }
  profile: Record<string, string | null>
}

export default function CompleteProfile() {
  const { data, isLoading } = useQuery({
    queryKey: ['complete-profile'], queryFn: () => api<ProfileData>('/auth/complete-profile/'),
  })
  if (isLoading || !data) return <Skeleton className="h-[32rem]" />
  return <ProfileForm data={data} />
}

function ProfileForm({ data }: { data: ProfileData }) {
  const formRef = useRef<HTMLFormElement>(null)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')
  const p = data.profile
  const v = (k: string) => (p[k] as string) || ''

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    setDetail('')
    const body = new FormData(formRef.current!)
    // Don't send empty file inputs: they would clear nothing but bloat the request.
    for (const key of ['image', 'cv']) {
      const f = body.get(key)
      if (f instanceof File && f.size === 0) body.delete(key)
    }
    try {
      const r = await api<{ redirect: string }>('/auth/complete-profile/', { method: 'POST', body })
      window.location.assign(r.redirect)
    } catch (err) {
      const r = readErrors(err)
      setErrors(r.errors)
      setDetail(Object.keys(r.errors).length ? 'Please fix the highlighted fields.' : r.detail)
      setBusy(false)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  return (
    <>
      <AuthHeader
        title="Complete your profile"
        subtitle={data.user_type === 'founder'
          ? 'Backers want to know who they are supporting. A complete profile builds trust in your listings.'
          : 'A few details so we can tailor StartUpRipple to you.'}
      />
      <form ref={formRef} onSubmit={submit} className="space-y-8" noValidate>
        <FormAlert>{detail}</FormAlert>

        <Section title="About you">
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField name="first_name" label="First name" required defaultValue={data.base.first_name} error={errors.first_name} />
            <TextField name="last_name" label="Last name" required defaultValue={data.base.last_name} error={errors.last_name} />
          </div>
          <TextField name="phone_number" label="Phone number" type="tel" required defaultValue={data.base.phone_number} error={errors.phone_number} />
        </Section>

        {data.user_type === 'founder' && (
          <Section title="Founder profile">
            <FileField name="image" label="Profile photo" accept="image/*" preview current={p.image} optional error={errors.image} />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField name="company_name" label="Company name" optional defaultValue={v('company_name')} error={errors.company_name} />
              <TextField name="industry" label="Industry" optional placeholder="e.g. AgriTech" defaultValue={v('industry')} error={errors.industry} />
            </div>
            <TextField name="website" label="Website" type="url" optional placeholder="https://" defaultValue={v('website')} error={errors.website} />
            <TextAreaField name="bio" label="Short bio" required rows={4} defaultValue={v('bio')} error={errors.bio}
              hint="Two or three sentences about you and what you're building." />
            <TextAreaField name="experience" label="Experience" optional rows={4} defaultValue={v('experience')} error={errors.experience} />
            <FileField name="cv" label="CV / résumé" accept=".pdf,.doc,.docx" optional current={p.cv} error={errors.cv} hint="PDF recommended." />
          </Section>
        )}

        {data.user_type === 'investor' && (
          <Section title="Investor profile">
            <TextAreaField name="investment_focus" label="Investment focus" required rows={3} defaultValue={v('investment_focus')} error={errors.investment_focus}
              hint="What kinds of companies and deal sizes interest you?" />
            <TextField name="preferred_industries" label="Preferred industries" required placeholder="e.g. Technology, Agriculture, Healthcare"
              defaultValue={v('preferred_industries')} error={errors.preferred_industries} />
          </Section>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Saving…' : 'Save and continue'} {!busy && <ArrowRight className="size-5" />}
        </Button>
      </form>
    </>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-5">
      <legend className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">{title}</legend>
      {children}
    </fieldset>
  )
}

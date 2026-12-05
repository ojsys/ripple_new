import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, CalendarClock, Lock } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, formatDate } from '@/lib/format'
import { Button, ButtonLink } from '@/components/ui/Button'
import { FileField, FormAlert, SelectField, TextAreaField, TextField, readErrors, type FieldErrors } from '@/components/ui/form'
import { Skeleton } from '@/components/ui/misc'
import { toast } from '@/components/ui/toast'
import { Honeypot } from '@/components/Honeypot'

type Data = {
  open: boolean; closed_reason: string | null; deadline: string | null
  stages: { value: string; label: string }[]
  prefill: { applicant_name: string; applicant_email: string; applicant_phone: string }
}

const STEPS = [
  { title: 'About you', fields: ['applicant_name', 'applicant_email', 'applicant_phone'] },
  { title: 'Your startup', fields: ['project', 'applicant_company', 'website', 'stage', 'industry'] },
  { title: 'The details', fields: ['application_text', 'traction', 'team_background', 'goals_for_program'] },
  { title: 'Funding & deck', fields: ['funding_raised', 'funding_needed', 'pitch_deck'] },
]

export default function IncubatorApply() {
  const nav = useNavigate()
  const { data } = useQuery({ queryKey: ['incubator-apply'], queryFn: () => api<Data>('/programs/incubator/apply/') })
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)

  if (!data) return <div className="container-page max-w-3xl py-16"><Skeleton className="h-[32rem] rounded-3xl" /></div>
  if (!data.open) {
    return (
      <div className="container-page max-w-xl py-24 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-ink-100 text-ink-500"><Lock className="size-6" /></span>
        <h1 className="mt-5 text-3xl font-extrabold text-ink-950">Applications are closed</h1>
        <p className="mt-3 text-ink-600">{data.closed_reason} Get in touch and we’ll let you know when the next LaunchPadi cohort opens.</p>
        <div className="mt-8 flex justify-center gap-3">
          <ButtonLink href="/incubator/" variant="secondary">About LaunchPadi</ButtonLink>
          <ButtonLink href="/cms/contact/">Contact us</ButtonLink>
        </div>
      </div>
    )
  }

  // Each step only shows its own fields, but all of them stay in the form so one submit sends everything.
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    for (const name of STEPS[step].fields) {
      const el = form.elements.namedItem(name) as HTMLInputElement | null
      if (el && !el.checkValidity()) { el.reportValidity(); return }
    }
    if (step < STEPS.length - 1) { setStep(step + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); return }
    setBusy(true); setErrors({}); setDetail('')
    try {
      const r = await api<{ detail: string; redirect: string }>('/programs/incubator/apply/', { method: 'POST', body: new FormData(form) })
      toast(r.detail, 'success')
      nav(r.redirect)
    } catch (err) {
      const { detail, errors } = readErrors(err)
      setErrors(errors); setDetail(detail)
      const first = STEPS.findIndex((s) => s.fields.some((f) => errors[f]))
      if (first >= 0) setStep(first)
      setBusy(false)
    }
  }

  const show = (i: number) => cn('space-y-5', step !== i && 'hidden')
  return (
    <div className="bg-ink-50/60">
      <div className="container-page max-w-3xl py-10 lg:py-14">
        <Link to="/incubator/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950"><ArrowLeft className="size-4" /> LaunchPadi</Link>
        <h1 className="mt-4 text-3xl font-extrabold text-ink-950 sm:text-4xl">Apply to LaunchPadi</h1>
        <p className="mt-2 flex items-center gap-2 text-ink-600">
          <CalendarClock className="size-4" /> About 20 minutes.{data.deadline && ` Applications close ${formatDate(data.deadline)}.`}
        </p>

        <ol className="mt-8 grid grid-cols-4 gap-2">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <button type="button" onClick={() => i < step && setStep(i)} disabled={i > step} className="w-full text-left">
                <div className={cn('h-1.5 rounded-full', i <= step ? 'bg-brand-600' : 'bg-ink-200')} />
                <p className={cn('mt-2 text-xs font-semibold', i === step ? 'text-ink-950' : 'text-ink-400')}>{s.title}</p>
              </button>
            </li>
          ))}
        </ol>

        <form onSubmit={submit} className="relative mt-8 rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100 sm:p-8" noValidate>
          <div className={show(0)}>
            <TextField label="Full name" name="applicant_name" required defaultValue={data.prefill.applicant_name} autoComplete="name" error={errors.applicant_name} />
            <TextField label="Email" name="applicant_email" type="email" required defaultValue={data.prefill.applicant_email} autoComplete="email" error={errors.applicant_email}
              hint="We’ll create your course login with this address if you’re accepted." />
            <TextField label="Phone" name="applicant_phone" optional defaultValue={data.prefill.applicant_phone} autoComplete="tel" placeholder="+234…" error={errors.applicant_phone} />
          </div>
          <div className={show(1)}>
            <TextField label="Startup or project name" name="project" required error={errors.project} />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Registered company name" name="applicant_company" optional error={errors.applicant_company} />
              <TextField label="Website" name="website" type="url" optional placeholder="https://" error={errors.website} />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <SelectField label="Stage" name="stage" defaultValue="idea" error={errors.stage}>
                {data.stages.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </SelectField>
              <TextField label="Industry" name="industry" required placeholder="e.g. FinTech, AgriTech" error={errors.industry} />
            </div>
          </div>
          <div className={show(2)}>
            <TextAreaField label="Describe your startup" name="application_text" rows={5} hint="What problem are you solving, for whom, and how?" error={errors.application_text} />
            <TextAreaField label="Traction and milestones" name="traction" optional rows={4} hint="Users, pilots, revenue, partnerships or awards." error={errors.traction} />
            <TextAreaField label="Your team" name="team_background" optional rows={4} hint="Who are the founders and why are you the right people?" error={errors.team_background} />
            <TextAreaField label="What do you want from the programme?" name="goals_for_program" optional rows={3} error={errors.goals_for_program} />
          </div>
          <div className={show(3)}>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Funding raised so far" name="funding_raised" optional placeholder="e.g. $10,000 in grants" error={errors.funding_raised} />
              <TextField label="Funding you’re seeking" name="funding_needed" optional placeholder="e.g. $50,000 seed" error={errors.funding_needed} />
            </div>
            <FileField label="Pitch deck" name="pitch_deck" optional accept=".pdf,.ppt,.pptx" hint="PDF or PowerPoint, up to 10 MB." error={errors.pitch_deck} />
          </div>
          <Honeypot />
          {detail && <div className="mt-6"><FormAlert>{detail}</FormAlert></div>}
          <div className="mt-8 flex items-center justify-between gap-3 border-t border-ink-100 pt-6">
            {step > 0 ? <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}><ArrowLeft className="size-4" /> Back</Button> : <span />}
            <Button type="submit" size="lg" disabled={busy}>
              {step < STEPS.length - 1 ? <>Continue <ArrowRight className="size-4" /></> : busy ? 'Submitting…' : 'Submit application'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

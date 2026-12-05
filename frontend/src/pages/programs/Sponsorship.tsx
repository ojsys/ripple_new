import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Sparkles, Users } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, richText } from '@/lib/format'
import { stock } from '@/lib/stock'
import { Button } from '@/components/ui/Button'
import { FormAlert, SelectField, TextAreaField, TextField, readErrors, type FieldErrors } from '@/components/ui/form'
import { Skeleton } from '@/components/ui/misc'
import { toast } from '@/components/ui/toast'
import { Honeypot, formJson } from '@/components/Honeypot'

type Opt = { value: string; label: string }
type Tier = { id: number; name: string; price: string; tagline: string; description: string; benefits: string; cohort_slots: number; color: string; featured: boolean }
type Data = {
  hero_title: string; hero_subtitle: string; intro: string; why: string; cta_text: string; tiers: Tier[]
  options: { organization_type: Opt[]; budget_range: Opt[]; tier: Opt[] }
}

const TIER_ACCENT: Record<string, string> = { bronze: 'text-amber-700', silver: 'text-slate-500', gold: 'text-amber-500', custom: 'text-indigo-600' }

export default function Sponsorship() {
  const nav = useNavigate()
  const { data } = useQuery({ queryKey: ['sponsorship'], queryFn: () => api<Data>('/programs/sponsorship/') })
  const formRef = useRef<HTMLDivElement>(null)
  const [tier, setTier] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)

  function choose(id: number) {
    setTier(String(id))
    formRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true); setErrors({}); setDetail('')
    try {
      const r = await api<{ detail: string; redirect: string }>('/programs/sponsorship/', { json: formJson(e.currentTarget) })
      toast(r.detail, 'success')
      nav(r.redirect)
    } catch (err) {
      const { detail, errors } = readErrors(err)
      setErrors(errors); setDetail(detail)
      setBusy(false)
    }
  }

  if (!data) return <div className="container-page space-y-6 py-16"><Skeleton className="h-80 rounded-3xl" /><Skeleton className="h-96 rounded-3xl" /></div>
  return (
    <>
      <section className="relative overflow-hidden bg-ink-950">
        <img fetchPriority="high" src={stock.team} alt="" className="absolute inset-0 size-full object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/90 to-ink-950/40" />
        <div className="container-page relative py-20 lg:py-28">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-400">Sponsorship</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight text-white sm:text-5xl">{data.hero_title}</h1>
          <p className="mt-5 max-w-2xl text-lg text-ink-300">{data.hero_subtitle}</p>
          <Button size="lg" variant="white" className="mt-8" onClick={() => formRef.current?.scrollIntoView({ behavior: 'smooth' })}>{data.cta_text} <ArrowRight className="size-4" /></Button>
        </div>
      </section>

      <section className="container-page grid gap-10 py-20 lg:grid-cols-2">
        <div className={cn(richText, 'prose-lg')} dangerouslySetInnerHTML={{ __html: data.intro }} />
        <div className="rounded-3xl bg-brand-50 p-8">
          <h2 className="flex items-center gap-2 text-xl font-bold text-ink-950"><Sparkles className="size-5 text-brand-600" /> Why sponsor</h2>
          <div className={cn(richText, 'mt-4 prose-li:marker:text-brand-500')} dangerouslySetInnerHTML={{ __html: data.why }} />
        </div>
      </section>

      {data.tiers.length > 0 && (
        <section className="bg-ink-50/60 py-20">
          <div className="container-page">
            <h2 className="text-center text-3xl font-extrabold text-ink-950">Sponsorship tiers</h2>
            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {data.tiers.map((t) => (
                <div key={t.id} className={cn('flex flex-col rounded-3xl bg-white p-7 ring-1', t.featured ? 'ring-2 ring-brand-500 shadow-card' : 'ring-ink-100')}>
                  {t.featured && <span className="mb-3 w-fit rounded-full bg-brand-600 px-3 py-1 text-xs font-semibold text-white">Most popular</span>}
                  <p className={cn('text-sm font-bold uppercase tracking-wider', TIER_ACCENT[t.color] ?? 'text-ink-600')}>{t.name}</p>
                  <p className="mt-2 font-display text-4xl font-extrabold text-ink-950">{t.price}</p>
                  <p className="mt-2 text-ink-600">{t.tagline}</p>
                  {t.cohort_slots > 0 && <p className="mt-3 flex items-center gap-2 text-sm font-medium text-ink-700"><Users className="size-4" /> {t.cohort_slots} founder slots</p>}
                  <div className={cn(richText, 'prose-sm mt-5 flex-1 prose-li:marker:text-brand-500')} dangerouslySetInnerHTML={{ __html: t.benefits }} />
                  <Button variant={t.featured ? 'primary' : 'secondary'} className="mt-6" onClick={() => choose(t.id)}>Enquire about {t.name}</Button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section ref={formRef} className="container-page max-w-3xl scroll-mt-20 py-20">
        <h2 className="text-center text-3xl font-extrabold text-ink-950">{data.cta_text}</h2>
        <p className="mt-3 text-center text-ink-600">Tell us about your organisation and what you’d like to support. We reply within two working days.</p>
        <form onSubmit={submit} className="relative mt-10 space-y-5 rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100 sm:p-8" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Organisation" name="company_name" required error={errors.company_name} />
            <SelectField label="Organisation type" name="organization_type" defaultValue="corporate" error={errors.organization_type}>
              {data.options.organization_type.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </SelectField>
            <TextField label="Your name" name="contact_name" required autoComplete="name" error={errors.contact_name} />
            <TextField label="Work email" name="contact_email" type="email" required autoComplete="email" error={errors.contact_email} />
            <TextField label="Phone" name="contact_phone" optional autoComplete="tel" error={errors.contact_phone} />
            <SelectField label="Budget" name="budget_range" defaultValue="tbd" error={errors.budget_range}>
              {data.options.budget_range.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </SelectField>
          </div>
          {data.options.tier.length > 0 && (
            <SelectField label="Tier" name="tier" optional value={tier} onChange={(e) => setTier(e.target.value)} error={errors.tier}>
              <option value="">Not sure yet</option>
              {data.options.tier.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </SelectField>
          )}
          <TextAreaField label="What would you like to support?" name="program_interest" required rows={4}
            placeholder="A sector-focused cohort, a number of founder places, a co-designed programme…" error={errors.program_interest} />
          <TextAreaField label="Anything else?" name="message" optional rows={3} error={errors.message} />
          <Honeypot />
          {detail && <FormAlert>{detail}</FormAlert>}
          <Button type="submit" size="lg" disabled={busy}>{busy ? 'Sending…' : 'Send enquiry'}</Button>
        </form>
      </section>
    </>
  )
}

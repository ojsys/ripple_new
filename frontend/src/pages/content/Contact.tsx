import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, ChevronDown, Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { FormAlert, TextAreaField, TextField, readErrors, type FieldErrors } from '@/components/ui/form'
import { Skeleton } from '@/components/ui/misc'
import { Honeypot, formJson } from '@/components/Honeypot'

type Data = {
  hero_title: string; hero_subtitle: string; email: string; phone: string; location: string; whatsapp: string | null
  form_title: string; office_hours: string | null; map_src: string | null; faqs: { question: string; answer: string }[]
}

export default function Contact() {
  const { data } = useQuery({ queryKey: ['contact'], queryFn: () => api<Data>('/content/contact/') })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [detail, setDetail] = useState('')
  const [sent, setSent] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setBusy(true); setErrors({}); setDetail('')
    try {
      const r = await api<{ detail: string }>('/content/contact/', { json: formJson(form) })
      setSent(r.detail); form.reset()
    } catch (err) {
      const { detail, errors } = readErrors(err)
      setErrors(errors); setDetail(Object.keys(errors).length ? '' : detail)
    } finally { setBusy(false) }
  }

  const channels = data ? [
    { icon: Mail, label: 'Email', value: data.email, href: `mailto:${data.email}` },
    { icon: Phone, label: 'Phone', value: data.phone, href: `tel:${data.phone.replace(/[^\d+]/g, '')}` },
    ...(data.whatsapp ? [{ icon: MessageCircle, label: 'WhatsApp', value: data.whatsapp, href: `https://wa.me/${data.whatsapp.replace(/\D/g, '')}` }] : []),
    { icon: MapPin, label: 'Office', value: data.location, href: null },
  ] : []

  return (
    <>
      <section className="relative overflow-hidden bg-ink-950">
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="container-page relative py-20 lg:py-24">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-400">Contact</p>
          <h1 className="mt-3 max-w-2xl text-4xl font-extrabold text-white sm:text-5xl">{data?.hero_title ?? 'Get in touch'}</h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-300">{data?.hero_subtitle}</p>
        </div>
      </section>

      <section className="container-page grid gap-10 py-16 lg:grid-cols-[1fr_1.3fr] lg:py-20">
        <div className="space-y-4">
          {!data && <Skeleton className="h-72 rounded-3xl" />}
          {channels.map((c) => {
            const body = (
              <>
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700"><c.icon className="size-5" /></span>
                <span><span className="block text-xs text-ink-500">{c.label}</span><span className="block font-semibold text-ink-950">{c.value}</span></span>
              </>
            )
            return c.href
              ? <a key={c.label} href={c.href} className="flex items-center gap-4 rounded-3xl bg-white p-5 ring-1 ring-ink-100 transition hover:ring-brand-200">{body}</a>
              : <div key={c.label} className="flex items-center gap-4 rounded-3xl bg-white p-5 ring-1 ring-ink-100">{body}</div>
          })}
          {data?.office_hours && <p className="flex items-center gap-2 px-2 text-sm text-ink-500"><Clock className="size-4" /> {data.office_hours}</p>}
          {data?.map_src && (
            <iframe src={data.map_src} title="Office location" loading="lazy" referrerPolicy="no-referrer-when-downgrade"
              className="h-64 w-full rounded-3xl border-0 ring-1 ring-ink-100" />
          )}
        </div>

        <div className="relative rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100 sm:p-8">
          {sent ? (
            <div className="py-12 text-center">
              <CheckCircle2 className="mx-auto size-12 text-brand-600" />
              <h2 className="mt-4 text-2xl font-bold text-ink-950">Message sent</h2>
              <p className="mt-2 text-ink-600">{sent}</p>
              <Button variant="secondary" className="mt-6" onClick={() => setSent('')}>Send another message</Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-5" noValidate>
              <h2 className="text-2xl font-bold text-ink-950">{data?.form_title ?? 'Send us a message'}</h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField label="Your name" name="name" required autoComplete="name" error={errors.name} />
                <TextField label="Email" name="email" type="email" required autoComplete="email" error={errors.email} />
              </div>
              <TextField label="Subject" name="subject" required error={errors.subject} />
              <TextAreaField label="Message" name="message" required rows={6} error={errors.message} />
              <Honeypot />
              {detail && <FormAlert>{detail}</FormAlert>}
              <Button type="submit" size="lg" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</Button>
            </form>
          )}
        </div>
      </section>

      {data && data.faqs.length > 0 && (
        <section className="bg-ink-50/60 py-16 lg:py-20">
          <div className="container-page max-w-3xl">
            <h2 className="text-center text-3xl font-extrabold text-ink-950">Frequently asked questions</h2>
            <div className="mt-10 divide-y divide-ink-200 rounded-3xl bg-white ring-1 ring-ink-100">
              {data.faqs.map((f) => (
                <details key={f.question} className="group px-6 py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink-950">
                    {f.question}<ChevronDown className="size-5 shrink-0 text-ink-400 transition group-open:rotate-180" />
                  </summary>
                  <p className="mt-3 whitespace-pre-line text-ink-600">{f.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  )
}

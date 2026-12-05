import { CheckCircle2 } from 'lucide-react'
import { ButtonLink } from '@/components/ui/Button'

const COPY = {
  incubator: {
    title: 'Application received',
    body: 'Thanks for applying to LaunchPadi. Our team reviews every application and will email you about next steps. If you’re accepted, we’ll send your course login to the address you used.',
    primary: { text: 'Back to LaunchPadi', href: '/incubator/' },
  },
  sponsorship: {
    title: 'Thanks for reaching out',
    body: 'Your enquiry is with our partnerships team. We’ll reply within two working days to set up a call.',
    primary: { text: 'Back to sponsorship', href: '/sponsorship/' },
  },
}

export default function ThankYou({ kind }: { kind: keyof typeof COPY }) {
  const c = COPY[kind]
  return (
    <div className="container-page max-w-xl py-24 text-center">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand-50 text-brand-600"><CheckCircle2 className="size-8" /></span>
      <h1 className="mt-6 text-3xl font-extrabold text-ink-950">{c.title}</h1>
      <p className="mt-3 text-lg text-ink-600">{c.body}</p>
      <div className="mt-8 flex justify-center gap-3">
        <ButtonLink href={c.primary.href} variant="secondary">{c.primary.text}</ButtonLink>
        <ButtonLink href="/">Go to the homepage</ButtonLink>
      </div>
    </div>
  )
}

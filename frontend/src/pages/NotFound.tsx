import { Compass } from 'lucide-react'
import { ButtonLink } from '@/components/ui/Button'

export default function NotFound() {
  return (
    <section className="container-page flex min-h-[60vh] flex-col items-center justify-center py-24 text-center">
      <span className="flex size-16 items-center justify-center rounded-3xl bg-brand-50 text-brand-600"><Compass className="size-8" /></span>
      <p className="mt-6 font-display text-sm font-bold uppercase tracking-[0.14em] text-brand-600">404</p>
      <h1 className="mt-2 text-4xl font-extrabold text-ink-950">We couldn't find that page</h1>
      <p className="mt-4 max-w-md text-lg text-ink-600">It may have moved, or the listing might not be public yet.</p>
      <div className="mt-8 flex gap-3">
        <ButtonLink href="/">Go home</ButtonLink>
        <ButtonLink href="/projects/" variant="secondary">Browse projects</ButtonLink>
      </div>
    </section>
  )
}

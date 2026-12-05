import { Link } from 'react-router-dom'
import { session } from '@/lib/session'
import { cn } from '@/lib/format'

/** Uses the uploaded site logo when present, otherwise a ripple wordmark. */
export function Logo({ dark, className }: { dark?: boolean; className?: string }) {
  const { logo, name } = session.site
  return (
    <Link to="/" className={cn('flex items-center gap-2.5', className)} aria-label={`${name} home`}>
      {logo ? (
        <img src={logo} alt={name} className="h-9 w-auto" />
      ) : (
        <>
          <span className="relative flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-md shadow-brand-900/20">
            <span className="absolute size-5 rounded-full border-2 border-white/40" />
            <span className="absolute size-2.5 rounded-full bg-white" />
          </span>
          <span className={cn('font-display text-xl font-extrabold tracking-tight', dark ? 'text-white' : 'text-ink-950')}>
            StartUp<span className={dark ? 'text-brand-300' : 'text-brand-600'}>Ripple</span>
          </span>
        </>
      )}
    </Link>
  )
}

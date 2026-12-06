import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, X } from 'lucide-react'
import { cn, richText } from '@/lib/format'
import { SocialIcon } from '@/components/ui/icons'

export type TeamMember = {
  id: number; name: string; position: string; bio: string; image: string | null; linkedin_url: string | null
}

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()

function Photo({ m, className, small }: { m: TeamMember; className?: string; small?: boolean }) {
  return m.image ? (
    <img src={m.image} alt="" loading="lazy" decoding="async" className={cn('size-full object-cover', className)} />
  ) : (
    <div className="relative flex size-full items-center justify-center overflow-hidden bg-gradient-to-br from-brand-600 to-brand-900">
      {!small && <span aria-hidden className="absolute size-64 rounded-full border border-white/10" />}
      {!small && <span aria-hidden className="absolute size-44 rounded-full border border-white/15" />}
      <span aria-hidden className={cn('font-display font-extrabold text-white/90', small ? 'text-lg' : 'text-5xl')}>{initials(m.name)}</span>
    </div>
  )
}

function LinkedIn({ m, className }: { m: TeamMember; className?: string }) {
  if (!m.linkedin_url) return null
  return (
    <a href={m.linkedin_url} target="_blank" rel="noopener noreferrer" aria-label={`${m.name} on LinkedIn`}
      className={cn('relative z-10 rounded-full p-2 text-ink-400 transition hover:bg-ink-50 hover:text-[#0a66c2]', className)}>
      <SocialIcon platform="linkedin" className="size-4" />
    </a>
  )
}

/**
 * Team cards; selecting one opens the member's bio in a modal. The name is the card's button and
 * its hit area is stretched over the whole card, so the LinkedIn link inside stays a separate control.
 */
export function TeamGrid({ members, columns = 4 }: { members: TeamMember[]; columns?: 3 | 4 }) {
  const [open, setOpen] = useState<TeamMember | null>(null)
  return (
    <>
      <ul className={cn('grid gap-6 sm:grid-cols-2', columns === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
        {members.map((m) => {
          const hasBio = !!m.bio.trim()
          return (
            <li key={m.id} className={cn('group relative overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100 transition',
              hasBio && 'hover:-translate-y-0.5 hover:shadow-lift focus-within:ring-2 focus-within:ring-brand-500')}>
              <div className="aspect-[4/5] overflow-hidden bg-ink-100">
                <Photo m={m} className={hasBio ? 'transition duration-500 group-hover:scale-105' : undefined} />
              </div>
              <div className="flex items-start justify-between gap-3 p-5">
                <div className="min-w-0">
                  <h3 className="font-bold text-ink-950">
                    {hasBio ? (
                      <button type="button" onClick={() => setOpen(m)} aria-haspopup="dialog"
                        className="text-left outline-none after:absolute after:inset-0 after:content-['']">
                        {m.name}
                      </button>
                    ) : m.name}
                  </h3>
                  <p className="text-sm text-ink-500">{m.position}</p>
                  {hasBio && (
                    <p aria-hidden className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
                      Read bio <ArrowUpRight className="size-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </p>
                  )}
                </div>
                <LinkedIn m={m} />
              </div>
            </li>
          )
        })}
      </ul>
      <BioModal member={open} onClose={() => setOpen(null)} />
    </>
  )
}

/** Native <dialog>: the browser traps focus, closes on Esc, and returns focus to the card's button. */
function BioModal({ member, onClose }: { member: TeamMember | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog || !member) return
    dialog.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow; if (dialog.open) dialog.close() }
  }, [member])

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="bio-title"
      // A click on the backdrop lands on the <dialog> itself; clicks inside land on its children.
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="m-auto w-[min(100%-2rem,48rem)] max-h-[calc(100dvh-2rem)] overflow-hidden rounded-3xl bg-white p-0 shadow-2xl backdrop:bg-ink-950/60 backdrop:backdrop-blur-sm open:animate-fade-up">
      {member && (
        <div className="grid max-h-[calc(100dvh-2rem)] sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="hidden bg-ink-100 sm:block"><Photo m={member} /></div>
          <div className="flex min-h-0 flex-col">
            <div className="flex items-start gap-4 border-b border-ink-100 p-6 sm:p-8 sm:pb-6">
              <div className="size-14 shrink-0 overflow-hidden rounded-2xl sm:hidden"><Photo m={member} small /></div>
              <div className="min-w-0 flex-1">
                <h2 id="bio-title" className="text-2xl font-extrabold text-ink-950">{member.name}</h2>
                <p className="mt-1 text-sm font-medium text-brand-700">{member.position}</p>
              </div>
              <button type="button" onClick={() => ref.current?.close()} aria-label="Close" autoFocus
                className="-mr-2 -mt-2 rounded-full p-2 text-ink-400 transition hover:bg-ink-50 hover:text-ink-900">
                <X className="size-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-6 sm:p-8 sm:pt-6">
              <div className={`${richText} text-ink-700`} dangerouslySetInnerHTML={{ __html: member.bio }} />
              {member.linkedin_url && (
                <a href={member.linkedin_url} target="_blank" rel="noopener noreferrer"
                  className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink-50 px-4 py-2 text-sm font-semibold text-ink-800 ring-1 ring-ink-200 transition hover:bg-ink-100">
                  <SocialIcon platform="linkedin" className="size-4 text-[#0a66c2]" /> LinkedIn profile
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </dialog>
  )
}

import { useEffect, useSyncExternalStore } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { session } from '@/lib/session'
import { cn } from '@/lib/format'

type Level = 'success' | 'error' | 'warning' | 'info'
type Toast = { id: number; level: Level; message: string }

let toasts: Toast[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function toast(message: string, level: Level = 'info') {
  const id = nextId++
  toasts = [...toasts, { id, level, message }]
  emit()
  window.setTimeout(() => dismiss(id), level === 'error' ? 9000 : 6000)
}

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id)
  emit()
}

const STYLE: Record<Level, { icon: typeof Info; tone: string }> = {
  success: { icon: CheckCircle2, tone: 'text-brand-600' },
  error: { icon: XCircle, tone: 'text-red-600' },
  warning: { icon: AlertTriangle, tone: 'text-amber-500' },
  info: { icon: Info, tone: 'text-indigo-600' },
}

/** Renders toasts, seeded with Django flash messages from the page bootstrap. */
export function Toaster() {
  const items = useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l) },
    () => toasts,
  )

  useEffect(() => {
    // Flash messages arrive once with the page; don't replay them when another layout mounts.
    const flash = session.messages.splice(0)
    for (const m of flash) {
      const level = (['success', 'error', 'warning', 'info'].includes(m.level) ? m.level : 'info') as Level
      toast(m.message, level)
    }
  }, [])

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-4 z-[100] flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6">
      {items.map((t) => {
        const { icon: Icon, tone } = STYLE[t.level]
        return (
          <div key={t.id} role={t.level === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full max-w-sm animate-fade-up items-start gap-3 rounded-2xl bg-white p-4 shadow-lift ring-1 ring-ink-100">
            <Icon className={cn('mt-0.5 size-5 shrink-0', tone)} />
            <p className="flex-1 text-sm font-medium text-ink-800">{t.message}</p>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="rounded-full p-0.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700">
              <X className="size-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}

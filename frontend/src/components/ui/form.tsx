import { forwardRef, useEffect, useId, useMemo, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { AlertCircle, Eye, EyeOff, Upload } from 'lucide-react'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/format'

export type FieldErrors = Record<string, string[]>

/** Pull `{detail, errors}` out of an API error response. */
export function readErrors(err: unknown): { detail: string; errors: FieldErrors } {
  if (err instanceof ApiError) {
    const data = (err.data || {}) as { detail?: string; errors?: FieldErrors }
    return { detail: data.detail || err.message, errors: data.errors || {} }
  }
  return { detail: 'Something went wrong. Check your connection and try again.', errors: {} }
}

export const control =
  'block w-full rounded-xl border-0 bg-white px-4 text-ink-950 shadow-sm ring-1 ring-inset ring-ink-200 transition placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-ink-50 aria-[invalid=true]:ring-red-400 aria-[invalid=true]:focus:ring-red-500'

type FieldProps = { label: ReactNode; error?: string[]; hint?: ReactNode; optional?: boolean; className?: string }

/** aria-describedby for a control: its error if it has one, else its hint. */
const describedBy = (id: string, error?: string[], hint?: ReactNode) =>
  error?.length ? `${id}-error` : hint ? `${id}-hint` : undefined

/** After a failed submit, move focus to the first field the server flagged (it may be off-screen). */
export function focusFirstError(form: HTMLFormElement | null) {
  requestAnimationFrame(() => {
    const el = form?.querySelector<HTMLElement>('[aria-invalid="true"]')
    el?.focus()
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  })
}

export function Field({ id, label, error, hint, optional, className, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-ink-800">
        <span>{label}</span>
        {optional && <span className="text-xs font-normal text-ink-400">Optional</span>}
      </label>
      {children}
      {error?.length ? (
        <p id={`${id}-error`} className="mt-1.5 flex items-start gap-1.5 text-sm text-red-600">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />{error.join(' ')}
        </p>
      ) : hint ? <p id={`${id}-hint`} className="mt-1.5 text-sm text-ink-500">{hint}</p> : null}
    </div>
  )
}

export const TextField = forwardRef<HTMLInputElement, FieldProps & InputHTMLAttributes<HTMLInputElement>>(
  function TextField({ label, error, hint, optional, className, ...input }, ref) {
    const id = useId()
    return (
      <Field id={id} label={label} error={error} hint={hint} optional={optional} className={className}>
        <input ref={ref} id={id} aria-invalid={!!error?.length} aria-describedby={describedBy(id, error, hint)}
          className={cn(control, 'h-12')} {...input} />
      </Field>
    )
  },
)

export function PasswordField({ label, error, hint, className, ...input }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  const [show, setShow] = useState(false)
  return (
    <Field id={id} label={label} error={error} hint={hint} className={className}>
      <div className="relative">
        <input id={id} type={show ? 'text' : 'password'} aria-invalid={!!error?.length} aria-describedby={describedBy(id, error, hint)}
          className={cn(control, 'h-12 pr-12')} {...input} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-ink-400 hover:text-ink-700">
          {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
        </button>
      </div>
    </Field>
  )
}

export function TextAreaField({ label, error, hint, optional, className, ...input }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId()
  return (
    <Field id={id} label={label} error={error} hint={hint} optional={optional} className={className}>
      <textarea id={id} aria-invalid={!!error?.length} aria-describedby={describedBy(id, error, hint)} className={cn(control, 'min-h-28 py-3 leading-relaxed')} {...input} />
    </Field>
  )
}

export function SelectField({ label, error, hint, optional, className, children, ...select }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId()
  return (
    <Field id={id} label={label} error={error} hint={hint} optional={optional} className={className}>
      <select id={id} aria-invalid={!!error?.length} aria-describedby={describedBy(id, error, hint)} className={cn(control, 'h-12 appearance-none bg-[url(\'data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22 fill=%22%2364748b%22><path d=%22M5.5 7.5 10 12l4.5-4.5%22 stroke=%22%2364748b%22 stroke-width=%221.5%22 fill=%22none%22/></svg>\')] bg-[length:1.25rem] bg-[right_0.9rem_center] bg-no-repeat pr-10')} {...select}>
        {children}
      </select>
    </Field>
  )
}

export function FileField({ label, error, hint, optional, className, accept, name, current, preview }: FieldProps & {
  accept?: string; name: string; current?: string | null; preview?: boolean
}) {
  const id = useId()
  const [file, setFile] = useState<File | null>(null)
  const objectUrl = useMemo(() => (file && preview ? URL.createObjectURL(file) : null), [file, preview])
  useEffect(() => () => { if (objectUrl) URL.revokeObjectURL(objectUrl) }, [objectUrl])
  const url = objectUrl ?? (preview ? current : null)
  return (
    <Field id={id} label={label} error={error} hint={hint} optional={optional} className={className}>
      <label htmlFor={id}
        className="flex cursor-pointer items-center gap-4 rounded-xl border border-dashed border-ink-300 bg-ink-50/50 p-4 transition hover:border-brand-400 hover:bg-brand-50/40">
        {url ? (
          <img src={url} alt="" className="size-14 rounded-full object-cover ring-2 ring-white" />
        ) : (
          <span className="flex size-14 items-center justify-center rounded-full bg-white text-ink-400 ring-1 ring-ink-200"><Upload className="size-5" /></span>
        )}
        <span className="min-w-0 text-sm">
          <span className="block truncate font-semibold text-ink-900">
            {file ? file.name : current ? 'Replace file' : 'Choose a file'}
          </span>
          <span className="block truncate text-ink-500">
            {file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : current && !preview ? <a href={current} target="_blank" rel="noreferrer" className="text-brand-700 underline" onClick={(e) => e.stopPropagation()}>View current file</a> : 'Click to browse'}
          </span>
        </span>
        <input id={id} name={name} type="file" accept={accept} className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
    </Field>
  )
}

export function FormAlert({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">
      <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-500" />
      <div>{children}</div>
    </div>
  )
}

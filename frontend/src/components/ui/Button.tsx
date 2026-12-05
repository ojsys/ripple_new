import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/format'
import { SmartLink } from './SmartLink'

type Variant = 'primary' | 'secondary' | 'ghost' | 'white' | 'outline-white' | 'venture' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm shadow-brand-900/10',
  secondary: 'bg-white text-ink-900 ring-1 ring-inset ring-ink-200 hover:bg-ink-50 hover:ring-ink-300',
  ghost: 'text-ink-700 hover:bg-ink-100 hover:text-ink-900',
  white: 'bg-white text-ink-950 hover:bg-brand-50',
  'outline-white': 'text-white ring-1 ring-inset ring-white/40 hover:bg-white/10 hover:ring-white/70',
  venture: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm shadow-indigo-900/10',
  danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm shadow-red-900/10',
}
const sizes: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-sm gap-1.5',
  md: 'h-11 px-5 text-sm gap-2',
  lg: 'h-13 px-7 text-base gap-2.5',
}

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra?: string) {
  return cn(
    'inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none',
    variants[variant], sizes[size], extra,
  )
}

type Common = { variant?: Variant; size?: Size; className?: string; children: ReactNode }

export function Button({ variant, size, className, ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={buttonClass(variant, size, className)} {...rest} />
}

export function ButtonLink({ variant, size, className, href, children }: Common & { href: string }) {
  return (
    <SmartLink href={href} className={buttonClass(variant, size, className)}>
      {children}
    </SmartLink>
  )
}

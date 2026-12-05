const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

export const formatUSD = (n: number | null | undefined) => usd.format(Number(n || 0))
export const formatCompactUSD = (n: number | null | undefined) => `$${compact.format(Number(n || 0))}`
export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export const titleCase = (s: string | null | undefined) =>
  (s || '').replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ')
}

/** Classes for CKEditor HTML (project descriptions, updates, CMS pages). */
export const richText =
  'prose prose-slate max-w-none prose-headings:font-display prose-headings:tracking-tight prose-a:text-brand-700 prose-img:rounded-xl'

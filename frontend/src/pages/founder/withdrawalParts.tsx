import { Badge } from '@/components/ui/misc'

export type WithdrawalRow = {
  reference: string; status: string; status_label: string; amount_usd: number; fee_usd: number; fee_percent: string
  net_usd: number; amount_ngn: number; project: { id: number; title: string }; created_at: string; completed_at: string | null
}

export const ngn = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 })

const TONE = { pending: 'amber', approved: 'venture', processing: 'venture', completed: 'brand', rejected: 'red', cancelled: 'neutral' } as const

export function WithdrawalStatus({ status, label }: { status: string; label: string }) {
  return <Badge tone={TONE[status as keyof typeof TONE] ?? 'neutral'}>{label}</Badge>
}

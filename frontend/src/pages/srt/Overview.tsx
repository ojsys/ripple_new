import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CalendarClock, Coins, Plus } from 'lucide-react'
import { api } from '@/lib/api'

import type { ProjectCard as Card } from '@/lib/types'
import { ProjectCard } from '@/components/ProjectCard'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { StatCard } from '@/components/PageParts'
import { SrtHeader, srt, type Account, type SrtInvestment, type SrtTx } from './parts'
import { InvestmentRow, TxList } from './rows'

type Data = {
  first_name: string; partner_id: string | null; account: Account
  stats: { invested: number; expected: number; active: number; earned: number }
  investments: SrtInvestment[]; maturing_soon: number; transactions: SrtTx[]; ventures: Card[]
}

export default function Overview() {
  const { data } = useQuery({ queryKey: ['srt', 'overview'], queryFn: () => api<Data>('/srt/overview/') })
  return (
    <>
      <SrtHeader
        title={data ? `Welcome back, ${data.first_name}` : 'Partner portal'}
        subtitle={data?.partner_id ? `Partner ID ${data.partner_id}` : undefined}
        account={data?.account}
        action={<ButtonLink href="/srt/buy-tokens/" className="bg-amber-400 text-ink-950 hover:bg-amber-300"><Plus className="size-4" /> Buy tokens</ButtonLink>}
      />
      <div className="container-page space-y-12 py-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total balance" value={data ? srt(data.account.balance) : null} hint={data ? `${srt(data.account.locked)} invested` : undefined} />
          <StatCard label="Active investments" value={data ? String(data.stats.active) : null} hint={data ? `${srt(data.stats.invested)} locked in` : undefined} />
          <StatCard label="Expected at maturity" value={data ? srt(data.stats.expected) : null} />
          <StatCard label="Earned so far" value={data ? srt(data.stats.earned) : null} hint="From matured investments" />
        </div>

        {data && data.maturing_soon > 0 && (
          <p className="flex items-center gap-3 rounded-2xl bg-indigo-50 p-4 text-sm text-indigo-900">
            <CalendarClock className="size-5 shrink-0" />
            {data.maturing_soon === 1 ? 'One investment matures' : `${data.maturing_soon} investments mature`} in the next 30 days.
          </p>
        )}

        <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr]">
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-ink-950">Active investments</h2>
              <Link to="/srt/investments/" className="text-sm font-semibold text-brand-700 hover:underline">View all</Link>
            </div>
            {!data && <Skeleton className="h-56 rounded-3xl" />}
            {data && data.investments.length === 0 && (
              <EmptyState icon={<Coins className="size-6" />} title="No active investments">
                {Number(data.account.spendable) > 0
                  ? <>You have {srt(data.account.spendable)} ready to invest. <Link to="/srt/invest/" className="font-semibold text-brand-700 underline">Browse ventures</Link></>
                  : <>Buy tokens, then pick a venture to back. <Link to="/srt/buy-tokens/" className="font-semibold text-brand-700 underline">Buy tokens</Link></>}
              </EmptyState>
            )}
            {data && data.investments.length > 0 && (
              <ul className="divide-y divide-ink-100 overflow-hidden rounded-3xl bg-white ring-1 ring-ink-100">
                {data.investments.map((i) => <InvestmentRow key={i.reference} inv={i} />)}
              </ul>
            )}
          </section>

          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-ink-950">Recent activity</h2>
              <Link to="/srt/transactions/" className="text-sm font-semibold text-brand-700 hover:underline">All transactions</Link>
            </div>
            {!data && <Skeleton className="h-56 rounded-3xl" />}
            {data && <TxList rows={data.transactions} compact />}
          </section>
        </div>

        {data && data.ventures.length > 0 && (
          <section>
            <div className="mb-5 flex items-end justify-between">
              <div>
                <h2 className="text-xl font-bold text-ink-950">Ventures open to SRT</h2>
                <p className="text-sm text-ink-500">Recently listed and featured ventures.</p>
              </div>
              <Link to="/srt/invest/" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">Browse all <ArrowRight className="size-4" /></Link>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {data.ventures.map((v) => <ProjectCard key={v.id} project={v} />)}
            </div>
          </section>
        )}
      </div>
    </>
  )
}

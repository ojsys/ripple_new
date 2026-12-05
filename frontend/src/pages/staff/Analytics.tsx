import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { Badge } from '@/components/ui/misc'
import { Button } from '@/components/ui/Button'
import { BarSeries, Loading, daily, Panel, RankBars, StaffHeader, Table, Td, Tile, fmt, ngnFmt, toneFor, usd } from './parts'

type Proj = { title: string; slug: string; is_venture: boolean } | null
type Data = Record<string, number> & {
  users_by_type: Record<string, number>; investments_by_status: Record<string, number>; applications_by_status: Record<string, number>
  reg_from: string; reg_to: string
  user_registration_chart: { date: string; count: number }[]
  investment_trend_chart: { date: string; count: number; amount: number }[]
  monthly_revenue_chart: { month: string; usd: number; count: number }[]
  top_projects: (NonNullable<Proj> & { raised: number; goal: number })[]
  recent_investments: { investor: string; project: Proj; amount: number; status: string; status_label: string; created_at: string; admin_url: string }[]
  recent_users: { name: string; email: string; user_type: string; joined: string; admin_url: string }[]
  recent_applications: { name: string; project: string; status: string; status_label: string; created_at: string; admin_url: string }[]
  recent_founder_withdrawals: { reference: string; founder: string; project: Proj; amount: number; status: string; status_label: string; created_at: string; admin_url: string }[]
}

const ROLE_LABELS: Record<string, string> = { founder: 'Founders', donor: 'Donors', investor: 'Investors', partner: 'Partners' }

export default function Analytics() {
  const [params, setParams] = useSearchParams()
  const qs = params.toString()
  const { data } = useQuery({
    queryKey: ['staff-analytics', qs], placeholderData: keepPreviousData,
    queryFn: () => api<Data>(`/staff/analytics/${qs ? `?${qs}` : ''}`),
  })

  return (
    <div className="min-h-screen bg-ink-50/60 pb-16">
      <StaffHeader title="Platform analytics" subtitle="Users, money in, money out and what needs attention." />
      {!data ? <Loading /> : (
        <div className="container-page space-y-6 py-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile tone={data.fwr_pending_action ? 'attention' : undefined} label="Founder payouts to act on" value={fmt(data.fwr_pending_action)}
              hint={<Link to="/funding/withdrawals/staff/" className="font-semibold text-brand-700 hover:underline">{usd(data.fwr_total_pending_amount)} in flight →</Link>} />
            <Tile tone={data.investments_by_status.pending_approval ? 'attention' : undefined} label="Investments awaiting founders" value={fmt(data.investments_by_status.pending_approval || 0)} hint="Founders approve these themselves" />
            <Tile tone={data.pending_applications ? 'attention' : undefined} label="LaunchPadi applications to review" value={fmt(data.pending_applications)}
              hint={<a href="/admin/incubator/incubatorapplication/?status__exact=pending" className="font-semibold text-brand-700 hover:underline">Review in admin →</a>} />
            <Tile tone={data.srt_pending_withdrawals ? 'attention' : undefined} label="SRT cash-outs pending" value={fmt(data.srt_pending_withdrawals)}
              hint={<a href="/admin/srt/tokenwithdrawal/?status__exact=pending" className="font-semibold text-brand-700 hover:underline">Review in admin →</a>} />
          </div>

          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-500">Platform revenue</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tile label="Total revenue" value={usd(data.total_platform_revenue_usd)} hint={ngnFmt(data.total_platform_revenue_ngn)} />
              <Tile label="Registration fees" value={usd(data.reg_revenue_usd)} hint={`${fmt(data.reg_count)} paid registrations`} />
              <Tile label="Withdrawal fees (4%)" value={usd(data.withdrawal_fee_usd_total)}
                hint={`${fmt(data.founder_wd_fee_count)} founder · ${fmt(data.partner_wd_fee_count)} partner withdrawals`} />
              <Tile label="Legacy 2% admin fee" value={usd(data.admin_fee_usd_total)} hint={`On ${usd(data.gross_investment_usd)} invested before the fee change`} />
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title="New sign-ups" className="lg:col-span-2" action={
              <form className="flex flex-wrap items-center gap-2 text-sm" onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                setParams({ reg_from: String(f.get('reg_from')), reg_to: String(f.get('reg_to')) })
              }}>
                <input type="date" name="reg_from" defaultValue={data.reg_from} aria-label="From" className="rounded-lg border-ink-200 px-2 py-1 text-sm" />
                <span className="text-ink-400">to</span>
                <input type="date" name="reg_to" defaultValue={data.reg_to} aria-label="To" className="rounded-lg border-ink-200 px-2 py-1 text-sm" />
                <Button size="sm" variant="secondary" type="submit">Apply</Button>
              </form>
            }>
              <p className="-mt-2 mb-3 text-sm text-ink-600"><span className="font-semibold text-ink-950">{fmt(data.reg_filtered_count)}</span> {data.reg_filtered_count === 1 ? 'sign-up' : 'sign-ups'} from {formatDate(data.reg_from)} to {formatDate(data.reg_to)}</p>
              <BarSeries name="Sign-ups" data={daily(data.user_registration_chart, (d) => d.date, (d) => d.count, data.reg_from, data.reg_to)} />
            </Panel>
            <Panel title="Users by role">
              <p className="-mt-2 mb-4 text-sm text-ink-600">
                <span className="font-semibold text-ink-950">{fmt(data.total_users)}</span> users · {fmt(data.new_users_7d)} this week · {fmt(data.new_users_30d)} in 30 days
              </p>
              <RankBars name="Users" data={Object.entries(data.users_by_type).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: ROLE_LABELS[k] ?? (k || 'Unknown'), value: v }))} />
              <p className="mt-4 text-xs text-ink-500">{fmt(data.investors_count)} people have invested directly or through SRT.</p>
            </Panel>
          </div>

          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-500">Funding</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tile label="Donations raised" value={usd(data.total_amount_raised)} hint={`${fmt(data.total_pledges)} pledges · ${usd(data.pledges_30d_amount)} in 30 days`} />
              <Tile label="Direct investment" value={usd(data.total_investment_amount)} hint={`${fmt(data.total_investments)} proposals · ${usd(data.investments_30d_amount)} in 30 days`} />
              <Tile label="Raised in SRT" value={usd(data.total_srt_raised)} hint={`${fmt(data.srt_active_investment_count)} active SRT investments`} />
              <Tile label="Paid out to founders" value={usd(data.fwr_total_paid_out)} hint={`${fmt(data.fwr_completed_count)} completed withdrawals`} />
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Investment proposals, last 30 days">
              <BarSeries name="Amount proposed" format={usd} data={daily(data.investment_trend_chart, (d) => d.date, (d) => d.amount)} />
            </Panel>
            <Panel title="Registration fees by month">
              <BarSeries name="Fees" format={usd} data={data.monthly_revenue_chart.map((d) => ({ label: d.month, value: d.usd }))} empty="No registration fees in the last 6 months." />
            </Panel>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Listings" value={fmt(data.total_projects)} hint={`${fmt(data.total_regular_projects)} projects · ${fmt(data.total_ventures_projects)} ventures`} />
            <Tile label="Live now" value={fmt(data.active_projects)} hint={`${fmt(data.active_ventures)} of them ventures`} />
            <Tile label="SRT partners" value={fmt(data.total_partners)} hint={`${fmt(data.verified_partners)} verified`} />
            <Tile label="Newsletter · messages" value={`${fmt(data.newsletter_subscribers)} · ${fmt(data.total_contacts)}`} hint="Subscribers · contact form messages" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Latest founder withdrawals" action={<Link to="/funding/withdrawals/staff/" className="text-sm font-semibold text-brand-700 hover:underline">All payouts</Link>}>
              <Table head={['Founder', 'Amount', 'Status', 'Requested']} empty={!data.recent_founder_withdrawals.length}>
                {data.recent_founder_withdrawals.map((w) => (
                  <tr key={w.reference}>
                    <Td><a href={w.admin_url} className="font-medium text-ink-950 hover:underline">{w.founder}</a><p className="text-xs text-ink-500">{w.project?.title}</p></Td>
                    <Td className="tabular-nums">{usd(w.amount)}</Td>
                    <Td><Badge tone={toneFor(w.status)}>{w.status_label}</Badge></Td>
                    <Td className="text-ink-500">{formatDate(w.created_at)}</Td>
                  </tr>
                ))}
              </Table>
            </Panel>
            <Panel title="Latest investment proposals">
              <Table head={['Investor', 'Amount', 'Status', 'Date']} empty={!data.recent_investments.length}>
                {data.recent_investments.map((i, n) => (
                  <tr key={n}>
                    <Td><a href={i.admin_url} className="font-medium text-ink-950 hover:underline">{i.investor}</a><p className="text-xs text-ink-500">{i.project?.title}</p></Td>
                    <Td className="tabular-nums">{usd(i.amount)}</Td>
                    <Td><Badge tone={toneFor(i.status)}>{i.status_label}</Badge></Td>
                    <Td className="text-ink-500">{formatDate(i.created_at)}</Td>
                  </tr>
                ))}
              </Table>
            </Panel>
            <Panel title="Newest users">
              <Table head={['Name', 'Role', 'Joined']} empty={!data.recent_users.length}>
                {data.recent_users.map((u) => (
                  <tr key={u.admin_url}>
                    <Td><a href={u.admin_url} className="font-medium text-ink-950 hover:underline">{u.name}</a><p className="text-xs text-ink-500">{u.email}</p></Td>
                    <Td>{u.user_type}</Td>
                    <Td className="text-ink-500">{formatDate(u.joined)}</Td>
                  </tr>
                ))}
              </Table>
            </Panel>
            <Panel title="LaunchPadi applications">
              <Table head={['Applicant', 'Status', 'Applied']} empty={!data.recent_applications.length}>
                {data.recent_applications.map((a) => (
                  <tr key={a.admin_url}>
                    <Td><a href={a.admin_url} className="font-medium text-ink-950 hover:underline">{a.name}</a><p className="text-xs text-ink-500">{a.project}</p></Td>
                    <Td><Badge tone={toneFor(a.status)}>{a.status_label}</Badge></Td>
                    <Td className="text-ink-500">{formatDate(a.created_at)}</Td>
                  </tr>
                ))}
              </Table>
            </Panel>
          </div>

          <Panel title="Top projects by donations">
            <RankBars name="Raised" format={usd} data={data.top_projects.map((p) => ({ label: p.title, value: Number(p.raised) }))} />
          </Panel>
        </div>
      )}
    </div>
  )
}

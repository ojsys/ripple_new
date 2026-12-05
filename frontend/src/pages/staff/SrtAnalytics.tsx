import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { Badge } from '@/components/ui/misc'
import { BarSeries, Loading, daily, Panel, RankBars, StaffHeader, Table, Td, Tile, fmt, ngnFmt, toneFor, tokens, usd } from './parts'

type Data = Record<string, number> & {
  investments_by_status: Record<string, { count: number; tokens: number }>
  purchase_chart: { date: string; tokens: number }[]
  investment_chart: { date: string; tokens: number }[]
  flow_chart: { label: string; value: number }[]
  tx_type_chart: { type: string; count: number }[]
  monthly_purchase_chart: { month: string; ngn: number; usd: number; count: number }[]
  top_partners: { name: string; balance: number; locked: number; invested: number; admin_url: string }[]
  top_projects_srt: { title: string; slug: string; raised: number }[]
  recent_transactions: { reference: string; partner: string; type: string; type_label: string; amount: number; target: string | null; created_at: string }[]
  recent_purchases: { reference: string; partner: string; package: string | null; tokens: number; amount_ngn: number; status: string; status_label: string; created_at: string; admin_url: string }[]
}

export default function SrtAnalytics() {
  const { data } = useQuery({ queryKey: ['staff-srt'], queryFn: () => api<Data>('/staff/srt-analytics/') })
  return (
    <div className="min-h-screen bg-ink-50/60 pb-16">
      <StaffHeader title="SRT economy" subtitle="Where every token came from and where it is now. 1 SRT = ₦2,000." />
      {!data ? <Loading /> : (
        <div className="container-page space-y-6 py-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Tokens issued" value={tokens(data.total_tokens_issued)} hint={`${fmt(data.total_tokens_purchased)} bought or granted · ${fmt(data.total_tokens_earned)} earned`} />
            <Tile label="Held by partners" value={tokens(data.tokens_in_circulation)} hint={`${fmt(data.funded_accounts)} of ${fmt(data.total_accounts)} accounts hold tokens`} />
            <Tile label="Locked in investments" value={tokens(data.tokens_locked)} hint={`${fmt(data.tokens_available)} SRT free to spend`} />
            <Tile label="Cashed out" value={tokens(Number(data.wd_completed_tokens) + Number(data.vtw_completed_tokens))} hint={`${ngnFmt(Number(data.wd_completed_ngn) + Number(data.vtw_completed_ngn))} paid`} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Paid token purchases" value={ngnFmt(data.total_purchase_ngn)} hint={`${usd(data.total_purchase_usd)} · ${fmt(data.paid_purchase_count)} purchases`} />
            <Tile tone={data.unconfirmed_intents ? 'attention' : undefined} label="Unconfirmed checkouts" value={fmt(data.unconfirmed_intents)}
              hint={<Link to="/srt/staff/pending-purchases/" className="font-semibold text-brand-700 hover:underline">Check with Paystack →</Link>} />
            <Tile tone={data.wd_pending_count ? 'attention' : undefined} label="Cash-outs pending" value={fmt(data.wd_pending_count)} hint={`${tokens(data.wd_pending_tokens)} requested`} />
            <Tile label="Withdrawal fees collected" value={tokens(Number(data.wd_fees_collected) + Number(data.vtw_fees))} />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title="Where the tokens are">
              <RankBars name="Tokens" format={tokens} data={data.flow_chart.map((d) => ({ label: d.label, value: d.value }))} />
            </Panel>
            <Panel title="Tokens bought, last 30 days" className="lg:col-span-2">
              <BarSeries name="Tokens (incl. bonus)" format={tokens} data={daily(data.purchase_chart, (d) => d.date, (d) => d.tokens)} empty="No paid purchases in the last 30 days." />
            </Panel>
          </div>

          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-500">Investments</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tile label="Invested to date" value={tokens(data.total_tokens_invested)} hint={`${fmt(data.total_investment_count)} investments by ${fmt(data.unique_investors)} partners`} />
              <Tile label="Active now" value={tokens(data.active_invested_tokens)} hint={`${fmt(data.active_investment_count)} investments`} />
              <Tile label="Interest owed if all mature" value={tokens(data.total_expected_interest)} hint={`On ${tokens(data.total_expected_return)} expected back`} />
              <Tile label="Matured" value={tokens(data.matured_actual_return)} hint={`${fmt(data.matured_count)} investments paid back`} />
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Tokens invested, last 30 days">
              <BarSeries name="Tokens invested" format={tokens} data={daily(data.investment_chart, (d) => d.date, (d) => d.tokens)} />
            </Panel>
            <Panel title="Purchase revenue by month">
              <BarSeries name="Revenue" format={ngnFmt} data={data.monthly_purchase_chart.map((d) => ({ label: d.month, value: d.ngn }))} empty="No paid purchases in the last 6 months." />
            </Panel>
            <Panel title="Investments by status">
              <RankBars name="Tokens" format={tokens} data={Object.entries(data.investments_by_status).map(([k, v]) => ({ label: `${k[0].toUpperCase()}${k.slice(1)} (${v.count})`, value: Number(v.tokens) }))} />
            </Panel>
            <Panel title="Ledger entries by type">
              <RankBars name="Entries" data={data.tx_type_chart.map((d) => ({ label: d.type, value: d.count }))} />
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Largest partner balances">
              <Table head={['Partner', 'Balance', 'Locked', 'Invested']} empty={!data.top_partners.length}>
                {data.top_partners.map((p) => (
                  <tr key={p.admin_url}>
                    <Td><a href={p.admin_url} className="font-medium text-ink-950 hover:underline">{p.name}</a></Td>
                    <Td className="tabular-nums">{fmt(p.balance)}</Td><Td className="tabular-nums">{fmt(p.locked)}</Td><Td className="tabular-nums">{fmt(p.invested)}</Td>
                  </tr>
                ))}
              </Table>
            </Panel>
            <Panel title="Listings raising SRT">
              <p className="-mt-2 mb-4 text-sm text-ink-600">{usd(data.total_srt_raised_projects)} across {fmt(data.projects_raising_srt)} listings</p>
              <RankBars name="Raised (USD)" format={usd} data={data.top_projects_srt.map((p) => ({ label: p.title, value: Number(p.raised) }))} />
            </Panel>
            <Panel title="Latest purchases">
              <Table head={['Partner', 'Tokens', 'Paid', 'Status']} empty={!data.recent_purchases.length}>
                {data.recent_purchases.map((p) => (
                  <tr key={p.reference}>
                    <Td><a href={p.admin_url} className="font-medium text-ink-950 hover:underline">{p.partner}</a><p className="text-xs text-ink-500">{p.package ?? 'Custom amount'} · {formatDate(p.created_at)}</p></Td>
                    <Td className="tabular-nums">{fmt(p.tokens)}</Td><Td className="tabular-nums">{ngnFmt(p.amount_ngn)}</Td>
                    <Td><Badge tone={toneFor(p.status)}>{p.status_label}</Badge></Td>
                  </tr>
                ))}
              </Table>
            </Panel>
            <Panel title="Latest ledger entries">
              <Table head={['Partner', 'Entry', 'Tokens', 'Date']} empty={!data.recent_transactions.length}>
                {data.recent_transactions.map((t) => (
                  <tr key={t.reference}>
                    <Td className="font-medium text-ink-950">{t.partner}</Td>
                    <Td>{t.type_label}{t.target && <p className="text-xs text-ink-500">{t.target}</p>}</Td>
                    <Td className="tabular-nums">{Number(t.amount) > 0 ? '+' : Number(t.amount) < 0 ? '−' : ''}{fmt(Math.abs(Number(t.amount)))}</Td>
                    <Td className="text-ink-500">{formatDate(t.created_at)}</Td>
                  </tr>
                ))}
              </Table>
            </Panel>
          </div>
        </div>
      )}
    </div>
  )
}

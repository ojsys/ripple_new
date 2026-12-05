import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BadgeCheck, CircleDashed, Pencil } from 'lucide-react'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { ButtonLink } from '@/components/ui/Button'
import { Avatar, Skeleton } from '@/components/ui/misc'
import { SrtHeader, ngn, srt, type Account } from './parts'

type Data = {
  name: string; email: string; phone: string | null; avatar: string | null; partner_since: string | null; email_verified: boolean
  profile: null | {
    partner_id: string; accreditation: string; accreditation_status: string; kyc_completed: boolean; risk_profile: string
    monthly_limit_ngn: number; company_name: string | null; occupation: string | null; bio: string | null
  }
  address: string[]; account: Account; edit_url: string
}

function Check({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <li className="flex items-center gap-3">
      {ok ? <BadgeCheck className="size-5 text-brand-600" /> : <CircleDashed className="size-5 text-ink-300" />}
      <span className="flex-1 text-sm text-ink-800">{label}</span>
      <span className={ok ? 'text-xs font-semibold text-brand-700' : 'text-xs text-ink-500'}>{detail}</span>
    </li>
  )
}

export default function Profile() {
  const { data } = useQuery({ queryKey: ['srt', 'profile'], queryFn: () => api<Data>('/srt/profile/') })
  const p = data?.profile
  return (
    <>
      <SrtHeader title="Partner profile" account={data?.account} />
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[1.5fr_1fr]">
        {!data ? <Skeleton className="h-96 rounded-3xl" /> : (
          <section className="rounded-3xl bg-white p-6 ring-1 ring-ink-100 sm:p-8">
            <div className="flex items-center gap-4">
              <Avatar src={data.avatar} name={data.name} className="size-16 text-xl" />
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-bold text-ink-950">{data.name}</h2>
                <p className="text-sm text-ink-500">{p?.partner_id}{data.partner_since && ` · partner since ${formatDate(data.partner_since)}`}</p>
              </div>
              <ButtonLink href={data.edit_url} variant="secondary" size="sm"><Pencil className="size-3.5" /> Edit</ButtonLink>
            </div>
            {p?.bio && <p className="mt-6 text-ink-700">{p.bio}</p>}
            <dl className="mt-6 grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {[
                ['Email', data.email], ['Phone', data.phone], ['Company', p?.company_name], ['Occupation', p?.occupation],
                ['Risk profile', p?.risk_profile], ['Monthly investment limit', p ? ngn.format(p.monthly_limit_ngn) : null],
                ['Address', data.address.join(', ')],
              ].map(([k, v]) => (
                <div key={k as string}><dt className="text-xs text-ink-500">{k}</dt><dd className="mt-0.5 text-sm font-medium text-ink-950">{v || <span className="text-ink-400">Not set</span>}</dd></div>
              ))}
            </dl>
          </section>
        )}
        <div className="space-y-6">
          <section className="rounded-3xl bg-white p-6 ring-1 ring-ink-100">
            <h2 className="font-bold text-ink-950">Verification</h2>
            {data && (
              <ul className="mt-4 space-y-3">
                <Check ok={data.email_verified} label="Email" detail={data.email_verified ? 'Verified' : 'Not verified'} />
                <Check ok={!!p?.kyc_completed} label="Identity (KYC)" detail={p?.kyc_completed ? 'Complete' : 'Pending'} />
                <Check ok={p?.accreditation_status === 'verified'} label="Accreditation" detail={p?.accreditation ?? 'Pending'} />
              </ul>
            )}
          </section>
          <section className="rounded-3xl bg-ink-950 p-6 text-white">
            <h2 className="font-bold">Tokens</h2>
            {data && (
              <dl className="mt-4 space-y-2.5 text-sm">
                {[['Available', data.account.spendable], ['Invested', data.account.locked], ['Bought in total', data.account.purchased], ['Earned in total', data.account.earned]].map(([k, v]) => (
                  <div key={k as string} className="flex justify-between"><dt className="text-ink-300">{k}</dt><dd className="font-semibold">{srt(v)}</dd></div>
                ))}
              </dl>
            )}
            <Link to="/srt/buy-tokens/" className="mt-5 inline-flex text-sm font-semibold text-amber-300 hover:underline">Buy more tokens</Link>
          </section>
        </div>
      </div>
    </>
  )
}

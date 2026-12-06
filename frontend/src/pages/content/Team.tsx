import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/PageParts'
import { TeamGrid, type TeamMember } from '@/components/TeamMembers'

export default function Team() {
  const { data } = useQuery({ queryKey: ['team'], queryFn: () => api<{ results: TeamMember[] }>('/content/team/') })
  return (
    <>
      <PageHeader eyebrow="Our team" title="The people behind StartUpRipple" subtitle="Operators, investors and founders building Africa’s startup ecosystem." />
      <div className="container-page py-14">
        <h2 className="sr-only">Team members</h2>
        {!data && <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-96 rounded-3xl" />)}</div>}
        {data && data.results.length === 0 && <p className="py-16 text-center text-ink-500">Team profiles are coming soon.</p>}
        {data && data.results.length > 0 && <TeamGrid members={data.results} columns={3} />}
      </div>
    </>
  )
}

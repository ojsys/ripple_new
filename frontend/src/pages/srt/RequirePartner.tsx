import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { session } from '@/lib/session'

export const isPartner = () => !!session.user && (session.user.user_type === 'partner' || session.user.is_srt_partner)

/** Client-side twin of the server's partner gate (spa_partner_only) for in-app navigation. */
export function RequirePartner() {
  const ok = isPartner()
  useEffect(() => {
    if (!ok) window.location.replace(session.urls.become_partner)
  }, [ok])
  return ok ? <Outlet /> : null
}

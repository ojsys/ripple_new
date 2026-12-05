import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { session } from '@/lib/session'

/** Client-side twin of spa_staff_only, for in-app navigation. */
export function RequireStaff() {
  const ok = !!session.user?.is_staff
  useEffect(() => {
    if (!ok) window.location.replace('/accounts/dashboard/')
  }, [ok])
  return ok ? <Outlet /> : null
}

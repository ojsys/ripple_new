import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { session } from '@/lib/session'

/**
 * Client-side twin of Django's @login_required for routes reached by in-app navigation
 * (the server already redirects direct page loads).
 */
export function RequireAuth() {
  const { pathname, search } = useLocation()
  useEffect(() => {
    if (!session.user) {
      window.location.replace(`${session.urls.login}?next=${encodeURIComponent(pathname + search)}`)
    }
  }, [pathname, search])
  return session.user ? <Outlet /> : null
}

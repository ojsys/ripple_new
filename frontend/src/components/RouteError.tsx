import { isRouteErrorResponse, useRouteError } from 'react-router-dom'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { Button, ButtonLink } from '@/components/ui/Button'
import NotFound from '@/pages/NotFound'

/**
 * Shown in place of a page that threw while rendering, or whose code failed to load (most often a
 * tab left open across a deploy, asking for a bundle that no longer exists). The layout stays.
 */
export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />
  console.error(error)
  return (
    <section role="alert" className="container-page flex min-h-[60vh] flex-col items-center justify-center py-24 text-center">
      <span className="flex size-16 items-center justify-center rounded-3xl bg-amber-50 text-amber-600"><TriangleAlert className="size-8" /></span>
      <h1 className="mt-6 text-3xl font-extrabold text-ink-950 sm:text-4xl">Something went wrong</h1>
      <p className="mt-4 max-w-md text-lg text-ink-600">This page hit a problem. Reloading usually fixes it; if it keeps happening, please let us know.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={() => window.location.reload()}><RefreshCw className="size-4" /> Reload page</Button>
        <ButtonLink href="/" variant="secondary">Go home</ButtonLink>
      </div>
    </section>
  )
}

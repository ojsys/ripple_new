import { useEffect, useRef, useState, type RefObject } from 'react'
import { useLocation } from 'react-router-dom'

const SITE = 'StartUpRipple'

/**
 * Client-side navigation doesn't reload the page, so browsers keep the old <title> and screen
 * readers announce nothing. After each route change, wait for the new page's <h1> (pages load
 * their data first), then update the title, announce the page and move focus to the content
 * so keyboard users start from the top of it.
 */
export function RouteAnnouncer({ target }: { target: RefObject<HTMLElement | null> }) {
  const { pathname } = useLocation()
  const first = useRef(true)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (first.current) { first.current = false; return }  // the server already set the first title
    let tries = 0
    const timer = window.setInterval(() => {
      const h1 = target.current?.querySelector('h1')
      const text = h1?.textContent?.trim()
      if (!text && ++tries < 30) return
      window.clearInterval(timer)
      const name = text || SITE
      document.title = name === SITE ? SITE : `${name} · ${SITE}`
      setMessage(name)
      target.current?.focus({ preventScroll: true })
    }, 100)
    return () => window.clearInterval(timer)
  }, [pathname, target])

  return <p aria-live="polite" aria-atomic="true" className="sr-only">{message}</p>
}

export function SkipLink() {
  return (
    <a href="#content"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-ink-950 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg">
      Skip to content
    </a>
  )
}

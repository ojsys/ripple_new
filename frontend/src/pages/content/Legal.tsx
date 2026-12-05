import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { FileText, Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, formatDate, richText } from '@/lib/format'
import { Skeleton } from '@/components/ui/misc'

type Data = {
  type: string; title: string; subtitle: string | null; content: string; effective_date: string | null; version: string
  updated_at: string; show_toc: boolean; others: { type: string; title: string; href: string }[]
}

const BY_PATH: Record<string, string> = {
  '/cms/terms-of-service/': 'terms_of_service', '/cms/investor-terms/': 'investor_terms',
  '/cms/privacy-policy/': 'privacy_policy', '/cms/cookie-policy/': 'cookie_policy',
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

export default function Legal() {
  const { pageType } = useParams()
  const { pathname } = useLocation()
  const type = pageType ?? BY_PATH[pathname]
  const { data, error } = useQuery({ queryKey: ['legal', type], queryFn: () => api<Data>(`/content/legal/${type}/`), retry: false })
  const body = useRef<HTMLDivElement>(null)
  const [toc, setToc] = useState<{ id: string; text: string }[]>([])

  // Headings come from the CMS without ids: add them so the contents list can link to each section.
  useEffect(() => {
    if (!body.current || !data) return
    const hs = Array.from(body.current.querySelectorAll('h2, h3')).filter((h) => h.tagName === 'H2' || !body.current!.querySelector('h2'))
    setToc(hs.map((h, i) => { h.id = h.id || `${slug(h.textContent || '')}-${i}`; return { id: h.id, text: h.textContent || '' } }))
  }, [data])

  // Not in the CMS: the server still has a placeholder template for some policies, so load the page from it.
  useEffect(() => { if (error) window.location.replace(pathname) }, [error, pathname])

  if (error) return null
  return (
    <>
      <div className="border-b border-ink-100 bg-ink-50/60">
        <div className="container-page py-12">
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-brand-600"><FileText className="size-4" /> Legal</p>
          {data ? <h1 className="mt-2 text-3xl font-extrabold text-ink-950 sm:text-4xl">{data.title}</h1> : <Skeleton className="mt-3 h-10 w-80" />}
          {data?.subtitle && <p className="mt-2 max-w-2xl text-ink-600">{data.subtitle}</p>}
          {data && (
            <p className="mt-4 text-sm text-ink-500">
              {data.effective_date && <>Effective {formatDate(data.effective_date)} · </>}Version {data.version} · Last updated {formatDate(data.updated_at)}
            </p>
          )}
        </div>
      </div>
      <div className="container-page grid gap-12 py-12 lg:grid-cols-[16rem_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-8 text-sm">
            {data?.show_toc && toc.length > 1 && (
              <nav aria-label="On this page">
                <p className="mb-3 font-semibold text-ink-950">On this page</p>
                <ol className="space-y-2 border-l border-ink-200">
                  {toc.map((t) => <li key={t.id}><a href={`#${t.id}`} className="-ml-px block border-l border-transparent pl-4 text-ink-600 hover:border-brand-500 hover:text-ink-950">{t.text}</a></li>)}
                </ol>
              </nav>
            )}
            {data && data.others.length > 0 && (
              <nav aria-label="Other policies">
                <p className="mb-3 font-semibold text-ink-950">Other policies</p>
                <ul className="space-y-2">{data.others.map((o) => <li key={o.type}><Link to={o.href} className="text-ink-600 hover:text-brand-700">{o.title}</Link></li>)}</ul>
              </nav>
            )}
          </div>
        </aside>
        <article className="min-w-0">
          {!data ? <div className="space-y-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div> : (
            <>
              <div ref={body} className={cn(richText, 'max-w-3xl prose-h2:scroll-mt-24 prose-h3:scroll-mt-24')} dangerouslySetInnerHTML={{ __html: data.content }} />
              <button onClick={() => window.print()} className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-ink-600 hover:text-ink-950 print:hidden"><Printer className="size-4" /> Print this page</button>
            </>
          )}
        </article>
      </div>
    </>
  )
}

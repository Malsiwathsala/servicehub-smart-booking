import { useEffect, useRef } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import SkipLink from '@/components/SkipLink'
import BrandLink from '@/components/BrandLink'
import NavigationLink from '@/components/NavigationLink'
import { Container } from '@/components/ui'
import AccountLinks from '@/features/auth/AccountLinks'

export default function DashboardLayout({ title, links, preview = true }) {
  const { pathname } = useLocation()
  const previousPath = useRef(pathname)
  const mainRef = useRef(null)
  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    mainRef.current?.focus()
  }, [pathname])
  return (
    <div className="min-h-screen bg-canvas text-foreground">
      <SkipLink />
      <header className="border-b border-line bg-surface">
        <Container className="flex flex-wrap items-center justify-between gap-4 py-4">
          <BrandLink />
          <Link to="/" className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-primary">
            Back to public home
          </Link>
          <div className="flex flex-wrap items-center gap-2"><AccountLinks dashboard={false} /></div>
        </Container>
      </header>
      <Container className="py-8 md:grid md:grid-cols-[14rem_minmax(0,1fr)] md:gap-8">
        <aside className="mb-8 border-b border-line pb-5 md:mb-0 md:border-b-0 md:border-r md:pb-0 md:pr-5">
          <p className="type-label mb-3">{title} {preview ? 'preview' : 'workspace'}</p>
          <nav aria-label={title + ' navigation'} className="flex flex-wrap gap-1 md:flex-col">
            {links.map(({ to, label, end }) => (
              <NavigationLink key={to} to={to} end={end}>
                {label}
              </NavigationLink>
            ))}
          </nav>
        </aside>
        <main id="main-content" ref={mainRef} tabIndex={-1} className="min-w-0">
          <Outlet />
        </main>
      </Container>
    </div>
  )
}

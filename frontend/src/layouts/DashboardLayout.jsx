import { Link, Outlet } from 'react-router'
import BrandLink from '@/components/BrandLink'
import NavigationLink from '@/components/NavigationLink'
import { Alert, Container } from '@/components/ui'

export default function DashboardLayout({ title, links }) {
  return (
    <div className="min-h-screen bg-canvas text-foreground">
      <header className="border-b border-line bg-surface">
        <Container className="flex flex-wrap items-center justify-between gap-4 py-4">
          <BrandLink />
          <Link to="/" className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-primary">
            Back to public home
          </Link>
        </Container>
      </header>
      <Container className="py-8 md:grid md:grid-cols-[14rem_minmax(0,1fr)] md:gap-8">
        <aside className="mb-8 border-b border-line pb-5 md:mb-0 md:border-b-0 md:border-r md:pb-0 md:pr-5">
          <h2 className="type-label mb-3">{title} preview</h2>
          <nav aria-label={title + ' navigation'} className="flex flex-wrap gap-1 md:flex-col">
            {links.map(({ to, label }) => (
              <NavigationLink key={to} to={to}>
                {label}
              </NavigationLink>
            ))}
          </nav>
        </aside>
        <main className="min-w-0">
          <Alert className="mb-5" variant="info">
            Routing preview. Sign-in and access checks will be added in milestone 5.5.
          </Alert>
          <Outlet />
        </main>
      </Container>
    </div>
  )
}

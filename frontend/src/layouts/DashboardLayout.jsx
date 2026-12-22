import { Link, Outlet } from 'react-router'
import BrandLink from '@/components/BrandLink'
import NavigationLink from '@/components/NavigationLink'

export default function DashboardLayout({ title, links }) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <BrandLink />
          <Link to="/" className="text-sm font-medium text-slate-300 hover:text-teal-300">
            Back to public home
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 md:grid md:grid-cols-[14rem_minmax(0,1fr)] md:gap-8">
        <aside className="mb-8 border-b border-slate-800 pb-5 md:mb-0 md:border-b-0 md:border-r md:pb-0 md:pr-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-200">{title} preview</h2>
          <nav aria-label={title + ' navigation'} className="flex flex-wrap gap-1 md:flex-col">
            {links.map(({ to, label }) => (
              <NavigationLink key={to} to={to}>
                {label}
              </NavigationLink>
            ))}
          </nav>
        </aside>
        <main className="min-w-0">
          <p className="mb-5 rounded-md border border-amber-900/70 bg-amber-950/30 px-4 py-3 text-sm text-amber-200">
            Routing preview. Sign-in and access checks will be added in milestone 5.5.
          </p>
          <Outlet />
        </main>
      </div>
    </div>
  )
}

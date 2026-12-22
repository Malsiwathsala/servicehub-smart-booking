import { Outlet } from 'react-router'
import BrandLink from '@/components/BrandLink'
import NavigationLink from '@/components/NavigationLink'

export default function PublicLayout() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <BrandLink />
          <nav aria-label="Public navigation" className="flex flex-wrap gap-1">
            <NavigationLink to="/" end>
              Home
            </NavigationLink>
            <NavigationLink to="/services">Services</NavigationLink>
            <NavigationLink to="/login">Log in</NavigationLink>
            <NavigationLink to="/register">Register</NavigationLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <Outlet />
      </main>
    </div>
  )
}

import { Outlet } from 'react-router'
import BrandLink from '@/components/BrandLink'
import NavigationLink from '@/components/NavigationLink'
import Container from '@/components/ui/Container'

export default function PublicLayout() {
  return (
    <div className="min-h-screen bg-canvas text-foreground">
      <header className="border-b border-line bg-surface">
        <Container className="flex flex-wrap items-center justify-between gap-4 py-4">
          <BrandLink />
          <nav aria-label="Public navigation" className="flex flex-wrap gap-1">
            <NavigationLink to="/" end>
              Home
            </NavigationLink>
            <NavigationLink to="/services">Services</NavigationLink>
            <NavigationLink to="/login">Log in</NavigationLink>
            <NavigationLink to="/register">Register</NavigationLink>
            {import.meta.env.DEV && <NavigationLink to="/design-system">UI preview</NavigationLink>}
          </nav>
        </Container>
      </header>
      <Container as="main" className="py-10 sm:py-14">
        <Outlet />
      </Container>
    </div>
  )
}

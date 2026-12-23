import { Link } from 'react-router'
import BrandLink from '@/components/BrandLink'
import { Container, Divider } from '@/components/ui'

const exploreLinks = [
  { to: '/', label: 'Home' },
  { to: '/services', label: 'Find services' },
]

const accountLinks = [
  { to: '/login', label: 'Log in' },
  { to: '/register', label: 'Create account' },
]

function FooterLinks({ title, links }) {
  return (
    <nav aria-label={title}>
      <h2 className="type-label">{title}</h2>
      <ul className="mt-2 space-y-1">
        {links.map(({ to, label }) => (
          <li key={to}>
            <Link
              to={to}
              className="inline-flex min-h-11 items-center rounded-control text-sm text-muted transition-colors duration-ui hover:text-primary hover:underline motion-reduce:transition-none"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export default function PublicFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <Container className="py-9 sm:py-11">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
          <div className="sm:col-span-2 lg:col-span-1">
            <BrandLink showTagline />
            <p className="type-secondary mt-4 max-w-xs">
              Discover local services and arrange appointments with service providers in one place.
            </p>
          </div>
          <FooterLinks title="Explore" links={exploreLinks} />
          <FooterLinks title="Account" links={accountLinks} />
        </div>
        <Divider className="mb-5 mt-8" />
        <p className="type-caption">&copy; {new Date().getFullYear()} Serviva. All rights reserved.</p>
      </Container>
    </footer>
  )
}

import { Link } from 'react-router'
import { ArrowRight, Check } from 'lucide-react'

const capabilities = [
  'Publish and manage your services',
  'Set working hours and availability',
  'Manage customer appointments',
]

export default function ProviderCTASection() {
  return (
    <section
      aria-labelledby="provider-heading"
      className="rounded-panel bg-secondary px-6 py-9 text-surface sm:px-10 sm:py-12"
    >
      <div className="grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:gap-10">
        <div className="min-w-0">
          <h2 id="provider-heading" className="type-page">Offer your services on Serviva</h2>
          <p className="type-body mt-3 max-w-reading text-primary-light">
            Bring your expertise online and manage your service business in one place.
          </p>
          <ul className="mt-5 space-y-2 text-sm text-primary-light">
            {capabilities.map((capability) => (
              <li key={capability} className="flex items-start gap-2">
                <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                {capability}
              </li>
            ))}
          </ul>
        </div>
        <Link
          to={{ pathname: '/register', search: '?role=PROVIDER' }}
          className="inline-flex min-h-12 w-fit max-w-full items-center justify-center gap-2 rounded-control bg-surface px-5 py-3 text-sm font-semibold text-primary transition-colors duration-ui hover:bg-primary-light focus-visible:outline-surface motion-reduce:transition-none"
        >
          Become a provider <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
        </Link>
      </div>
    </section>
  )
}

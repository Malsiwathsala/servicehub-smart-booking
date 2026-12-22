import { Link } from 'react-router'

const previews = [
  { to: '/customer/dashboard', label: 'Customer' },
  { to: '/provider/dashboard', label: 'Provider' },
  { to: '/admin/dashboard', label: 'Administrator' },
]

export default function HomePage() {
  return (
    <div className="max-w-reading">
      <section className="border-l-4 border-primary pl-6">
        <h1 className="type-display">
          Better services. Easier life.
        </h1>
        <p className="type-body mt-4 text-muted">
          Serviva is a smart service booking platform. The frontend routes are ready for the next
          development milestones.
        </p>
        <Link
          to="/services"
          className="mt-6 inline-flex min-h-11 items-center rounded-control bg-primary px-4 py-2.5 text-sm font-semibold text-surface hover:bg-primary-hover"
        >
          Explore services
        </Link>
      </section>
      <section className="mt-10 border-t border-line pt-6">
        <h2 className="type-section">Workspace previews</h2>
        <p className="type-secondary mt-2">These routes currently display placeholders.</p>
        <nav aria-label="Workspace previews" className="mt-4 flex flex-wrap gap-3">
          {previews.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              className="inline-flex min-h-11 items-center rounded-control border border-control-border bg-surface px-4 py-2 text-sm font-medium text-foreground hover:border-primary hover:text-primary"
            >
              {label}
            </Link>
          ))}
        </nav>
      </section>
    </div>
  )
}

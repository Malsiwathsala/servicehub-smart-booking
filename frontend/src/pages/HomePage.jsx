import { Link } from 'react-router'

const previews = [
  { to: '/customer/dashboard', label: 'Customer' },
  { to: '/provider/dashboard', label: 'Provider' },
  { to: '/admin/dashboard', label: 'Administrator' },
]

export default function HomePage() {
  return (
    <div className="max-w-2xl">
      <section className="border-l-4 border-teal-400 pl-6">
        <h1 className="text-4xl font-bold tracking-tight text-slate-100 sm:text-5xl">
          Better services. Easier life.
        </h1>
        <p className="mt-4 text-slate-300">
          Serviva is a smart service booking platform. The frontend routes are ready for the next
          development milestones.
        </p>
        <Link
          to="/services"
          className="mt-6 inline-block rounded-md bg-teal-400 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-teal-300"
        >
          Explore services
        </Link>
      </section>
      <section className="mt-10 border-t border-slate-800 pt-6">
        <h2 className="text-lg font-semibold text-slate-100">Workspace previews</h2>
        <p className="mt-2 text-sm text-slate-400">These routes currently display placeholders.</p>
        <nav aria-label="Workspace previews" className="mt-4 flex flex-wrap gap-3">
          {previews.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              className="rounded-md border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:border-teal-400 hover:text-teal-300"
            >
              {label}
            </Link>
          ))}
        </nav>
      </section>
    </div>
  )
}

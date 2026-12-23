import illustration from '@/assets/serviva-service-illustration.svg'

export default function AuthLayout({ title, description, children }) {
  return (
    <section className="mx-auto grid max-w-5xl overflow-hidden rounded-panel border border-line bg-surface lg:grid-cols-[0.85fr_1fr]">
      <div className="hidden flex-col justify-center gap-10 bg-primary-light p-10 lg:flex">
        <div className="space-y-4">
          <span className="text-xl font-bold text-primary">Serviva</span>
          <h2 className="text-3xl font-semibold leading-tight text-secondary">Better services.<br />Easier life.</h2>
          <p className="type-body text-muted">Discover local services, arrange appointments and manage your schedule in one place.</p>
        </div>
        <img src={illustration} alt="" className="w-full" />
      </div>
      <div className="mx-auto w-full max-w-xl self-center px-5 py-8 sm:px-10 sm:py-12">
        <div className="mb-7 space-y-2">
          <h1 className="type-page">{title}</h1>
          <p className="type-secondary">{description}</p>
        </div>
        {children}
      </div>
    </section>
  )
}

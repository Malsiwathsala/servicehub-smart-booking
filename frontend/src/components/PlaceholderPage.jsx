export default function PlaceholderPage({ title, description, children }) {
  return (
    <section className="max-w-2xl rounded-lg border border-slate-800 bg-slate-900/50 p-6 sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-100 sm:text-3xl">{title}</h1>
      <p className="mt-3 text-sm leading-6 text-slate-300">{description}</p>
      {children && <div className="mt-5">{children}</div>}
    </section>
  )
}

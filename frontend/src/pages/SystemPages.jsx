import { Link, useRouteError, isRouteErrorResponse } from 'react-router'

function SystemPage({ title, description }) {
  return (
    <section className="max-w-xl py-4">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-100">{title}</h1>
      <p className="mt-3 text-slate-300">{description}</p>
      <Link
        to="/"
        className="mt-6 inline-block rounded-md bg-teal-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-teal-300"
      >
        Return to home
      </Link>
    </section>
  )
}

export function ForbiddenPage() {
  return (
    <SystemPage
      title="403 - Access denied"
      description="You do not have permission to view this page."
    />
  )
}

export function NotFoundPage() {
  return (
    <SystemPage
      title="404 - Page not found"
      description="The requested page could not be found."
    />
  )
}

export function RouteErrorPage() {
  const error = useRouteError()
  const status = isRouteErrorResponse(error) ? error.status : null

  return (
    <main className="min-h-screen bg-slate-950 px-5 py-12 text-slate-100 sm:px-8">
      <div className="mx-auto max-w-6xl">
        {status === 403 ? (
          <ForbiddenPage />
        ) : status === 404 ? (
          <NotFoundPage />
        ) : (
          <SystemPage
            title="Something went wrong"
            description="The page could not be displayed. Return home and try again."
          />
        )}
      </div>
    </main>
  )
}

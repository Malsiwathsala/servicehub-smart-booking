import { Link, useRouteError, isRouteErrorResponse } from 'react-router'
import Container from '@/components/ui/Container'

function SystemPage({ title, description }) {
  return (
    <section className="max-w-xl py-4">
      <h1 className="type-page">{title}</h1>
      <p className="type-secondary mt-3">{description}</p>
      <Link
        to="/"
        className="mt-6 inline-flex min-h-11 items-center rounded-control bg-primary px-4 py-2 text-sm font-semibold text-surface hover:bg-primary-hover"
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
    <main className="min-h-screen bg-canvas py-12 text-foreground">
      <Container>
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
      </Container>
    </main>
  )
}

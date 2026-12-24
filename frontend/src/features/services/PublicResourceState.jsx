import { Link } from 'react-router'
import { Alert, Button, Skeleton } from '@/components/ui'
import CatalogBreadcrumbs from './CatalogBreadcrumbs'

export function PublicResourceSkeleton({ label, service = false }) {
  return (
    <div role="status" aria-label={label} className="space-y-6">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-6 w-48 max-w-full" />
      <div className={service ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]' : 'space-y-6'}>
        <div className="space-y-5 rounded-panel border border-line bg-surface p-5 sm:p-8">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-24" />
          <Skeleton className="h-12" />
        </div>
        <div className="space-y-4 rounded-panel border border-line bg-surface p-5 sm:p-6">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-10" />
          <Skeleton className="h-12" />
        </div>
      </div>
    </div>
  )
}

export function PublicResourceFailure({ kind, resource }) {
  const missing = resource.error?.status === 404
  const title = missing ? kind + ' not found' : 'Unable to load ' + kind.toLowerCase()
  return (
    <section className="space-y-5">
      <CatalogBreadcrumbs current={kind} />
      <h1 className="type-page">{title}</h1>
      <div className="space-y-4 rounded-panel border border-line bg-surface p-5 sm:p-6">
        <Alert variant={missing ? 'info' : 'error'}>
          {missing ? 'This public resource may have been removed or is no longer publicly visible.' : 'Check your connection and try again.'}
        </Alert>
        <div className="flex flex-wrap items-center gap-4">
          {!missing && <Button onClick={resource.retry}>Try again</Button>}
          <Link to="/services" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">Browse services</Link>
        </div>
      </div>
    </section>
  )
}

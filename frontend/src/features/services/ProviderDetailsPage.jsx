import { ArrowRight, Building2, Mail, MapPin, Phone } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { Button, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import PublicReviews from '@/features/reviews/PublicReviews'
import CatalogBreadcrumbs from './CatalogBreadcrumbs'
import { PublicResourceFailure, PublicResourceSkeleton } from './PublicResourceState'
import ServiceCard from './ServiceCard'
import { loadProviderProfile, loadProviderServices, PROVIDER_PREVIEW_SIZE } from './servicesApi'
import useDiscoveryResource from './useDiscoveryResource'

function ProviderServicesSection({ providerId }) {
  const services = useDiscoveryResource(providerId, loadProviderServices)
  const discoveryPath = '/services?' + new URLSearchParams({ providerId }).toString()
  return (
    <section aria-labelledby="provider-services-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="provider-services-heading" className="type-section">Services</h2>
          {services.data && <p role="status" className="type-secondary">{services.data.totalItems} public {services.data.totalItems === 1 ? 'service' : 'services'}{services.data.totalItems > services.data.items.length ? ', showing ' + services.data.items.length : ''}</p>}
        </div>
        <Link to={discoveryPath} className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline">View all services <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
      </div>
      {services.status === 'loading' && (
        <div role="status" aria-label="Loading provider services" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: PROVIDER_PREVIEW_SIZE }, (_, index) => <div key={index} aria-hidden="true" className="space-y-4 rounded-panel border border-line bg-surface p-5"><Skeleton className="h-20" /><Skeleton className="h-6 w-3/4" /><Skeleton className="h-12" /><Skeleton className="h-11" /></div>)}
        </div>
      )}
      {services.status === 'error' && <ErrorState title="Unable to load provider services" description="Try again to see this provider's public services." action={<Button onClick={services.retry}>Retry services</Button>} />}
      {services.data && (services.data.items.length
        ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{services.data.items.map(service => <ServiceCard key={service.id} service={service} />)}</div>
        : <EmptyState title="No public services yet" description="This provider has not published any currently visible services." action={<Link to="/services" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">Explore all services</Link>} />)}
    </section>
  )
}

export default function ProviderDetailsPage() {
  const { providerId } = useParams()
  const resource = useDiscoveryResource(providerId, loadProviderProfile)
  if (resource.status === 'loading') return <PublicResourceSkeleton label="Loading provider profile" />
  if (resource.status === 'error') return <PublicResourceFailure kind="Provider" resource={resource} />
  const profile = resource.data
  return (
    <section className="space-y-6">
      <CatalogBreadcrumbs current={profile.businessName} />
      <div className="overflow-hidden rounded-panel border border-line bg-surface">
        <div className="flex flex-col items-start gap-4 bg-primary-light p-5 sm:flex-row sm:items-center sm:p-8">
          <span className="rounded-panel border border-line bg-surface p-4 text-primary"><Building2 className="h-10 w-10" aria-hidden="true" /></span>
          <div className="min-w-0 w-full flex-1 space-y-2 sm:w-auto">
            <p className="type-label text-primary">Service provider</p>
            <h1 className="type-display break-words text-secondary">{profile.businessName}</h1>
            {profile.city && <p className="flex items-center gap-2 text-sm text-muted"><MapPin className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="break-words">{profile.city}</span></p>}
          </div>
        </div>
        <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="min-w-0 space-y-3">
            <h2 className="type-section">About this provider</h2>
            {profile.description && <p className="whitespace-pre-line break-words text-base leading-7 text-muted">{profile.description}</p>}
          </div>
          <div className="min-w-0 space-y-3">
            <h2 className="type-section">Public information</h2>
            <dl className="space-y-3 text-sm">
              {profile.serviceLocation && <div className="min-w-0"><dt className="flex items-center gap-2 text-muted"><MapPin className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />Service area</dt><dd className="ml-7 break-words font-medium">{profile.serviceLocation}</dd></div>}
              {profile.publicEmail && <div className="min-w-0"><dt className="flex items-center gap-2 text-muted"><Mail className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />Public email</dt><dd className="ml-7 break-all font-medium">{profile.publicEmail}</dd></div>}
              {profile.publicPhone && <div className="min-w-0"><dt className="flex items-center gap-2 text-muted"><Phone className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />Public phone</dt><dd className="ml-7 break-words font-medium">{profile.publicPhone}</dd></div>}
            </dl>
          </div>
        </div>
      </div>
      <ProviderServicesSection key={providerId} providerId={providerId} />
      <PublicReviews key={`reviews-${providerId}`} resource="providers" id={providerId} />
    </section>
  )
}

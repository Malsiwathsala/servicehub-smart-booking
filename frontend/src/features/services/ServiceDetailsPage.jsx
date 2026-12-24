import { ArrowLeft, ArrowRight, Building2, CalendarDays, Clock3, MapPin } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams, useNavigate, useSearchParams } from 'react-router'
import { Alert, Button, ErrorState, Skeleton } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import PublicReviews from '@/features/reviews/PublicReviews'
import { startBookingDraft } from '@/features/bookings/bookingFlowStore'
import AppointmentAvailability from '@/features/availability/AppointmentAvailability'
import CatalogBreadcrumbs from './CatalogBreadcrumbs'
import { PublicResourceFailure, PublicResourceSkeleton } from './PublicResourceState'
import { formatDuration, formatPrice, serviceCategoryIcon, serviceLocation } from './servicePresentation'
import { loadProviderProfile, loadServiceDetails } from './servicesApi'
import useDiscoveryResource from './useDiscoveryResource'

function BookingSummary({ service }) {
  const price = formatPrice(service.price, service.currency)
  const duration = formatDuration(service.durationMinutes)
  const location = serviceLocation(service)
  return (
    <aside aria-labelledby="booking-summary-heading" className="min-w-0 space-y-5 rounded-panel border border-line bg-surface p-5 sm:p-6 lg:sticky lg:top-28 lg:col-start-2 lg:row-start-1 lg:row-span-2">
      <h2 id="booking-summary-heading" className="type-section">Booking summary</h2>
      {price && <div><p className="type-caption">Service price</p><p className="break-words text-3xl font-semibold tracking-tight text-secondary">{price}</p></div>}
      <dl className="space-y-3 border-y border-line py-4 text-sm">
        {duration && <div className="flex items-center justify-between gap-3"><dt className="flex items-center gap-2 text-muted"><Clock3 className="h-4 w-4" aria-hidden="true" />Duration</dt><dd className="font-semibold">{duration}</dd></div>}
        {location && <div className="flex items-start justify-between gap-3"><dt className="flex shrink-0 items-center gap-2 text-muted"><MapPin className="h-4 w-4" aria-hidden="true" />Location</dt><dd className="min-w-0 break-words text-right font-semibold">{location}</dd></div>}
      </dl>
      <a href="#appointment-availability" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-center font-semibold text-surface hover:bg-primary-hover"><CalendarDays className="h-5 w-5 shrink-0" aria-hidden="true" />Check availability</a>
      <p className="type-secondary">Explore appointment times. Selecting a time does not reserve capacity.</p>
    </aside>
  )
}

function ProviderSummary({ providerId, providerName }) {
  const resource = useDiscoveryResource(providerId, loadProviderProfile)
  const profile = resource.data
  return (
    <section aria-labelledby="service-provider-heading" className="min-w-0 space-y-4 rounded-panel border border-line bg-surface p-5 sm:p-6 lg:col-start-1 lg:row-start-2">
      <h2 id="service-provider-heading" className="type-section">Service provider</h2>
      {resource.status === 'loading' && <div role="status" aria-label="Loading provider information" className="space-y-3"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-10" /></div>}
      {resource.status === 'error' && (
        resource.error.status === 404 ? <p role="status" className="type-secondary">The provider profile is no longer publicly available.</p> :
          <ErrorState title="Unable to load provider information" description="You can try again." action={<Button onClick={resource.retry}>Retry provider</Button>} />
      )}
      {profile && (
        <>
          <div className="flex items-start gap-3">
            <span className="shrink-0 rounded-panel bg-primary-light p-3 text-primary"><Building2 className="h-6 w-6" aria-hidden="true" /></span>
            <div className="min-w-0">
              <h3 className="type-card break-words">{profile.businessName || providerName}</h3>
              {profile.city && <p className="type-secondary break-words">{profile.city}</p>}
              {profile.serviceLocation && profile.serviceLocation !== profile.city && <p className="type-secondary break-words">{profile.serviceLocation}</p>}
            </div>
          </div>
          {profile.description && <p className="line-clamp-3 break-words text-sm leading-6 text-muted">{profile.description}</p>}
          <Link to={'/providers/' + providerId} className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline">View provider profile <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </>
      )}
    </section>
  )
}

export default function ServiceDetailsPage() {
  const { serviceId } = useParams()
  const auth = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [bookingError, setBookingError] = useState(null)
  useEffect(() => { setBookingError(null) }, [serviceId])
  function continueBooking(selection) {
    if (auth.status === 'initializing' || (auth.status === 'authenticated' && auth.role !== 'CUSTOMER')) return
    try {
      startBookingDraft(service, selection, auth.status === 'authenticated' ? auth.user.id : null)
      navigate('/customer/booking/review')
    } catch (error) {
      setBookingError(error.code === 'UNRESOLVED_BOOKING' ? 'unresolved' : 'storage')
    }
  }
  const resource = useDiscoveryResource(serviceId, loadServiceDetails)
  if (resource.status === 'loading') return <PublicResourceSkeleton label="Loading service details" service />
  if (resource.status === 'error') return <PublicResourceFailure kind="Service" resource={resource} />
  const service = resource.data
  const Icon = serviceCategoryIcon(service.categorySlug)
  const duration = formatDuration(service.durationMinutes)
  const location = serviceLocation(service)
  const delivery = { ON_SITE: 'At your location', AT_PROVIDER: 'At provider location', ONLINE: 'Online service' }[service.deliveryMode]
  return (
    <section className="space-y-5">
      <CatalogBreadcrumbs current={service.name} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section className="min-w-0 overflow-hidden rounded-panel border border-line bg-surface lg:col-start-1 lg:row-start-1">
          <div className="flex flex-col items-start gap-4 bg-primary-light p-5 sm:flex-row sm:items-center sm:p-8">
            <span className="rounded-panel border border-line bg-surface p-4 text-primary"><Icon className="h-10 w-10" aria-hidden="true" /></span>
            <div className="min-w-0 w-full flex-1 space-y-2 sm:w-auto">
              {service.categoryName && <p className="type-label break-words text-primary">{service.categoryName}</p>}
              <h1 className="type-display break-words text-secondary">{service.name}</h1>
              {service.providerName && <p className="type-secondary break-words">{service.providerName}</p>}
            </div>
          </div>
          <div className="space-y-6 p-5 sm:p-8">
            <dl className="grid gap-4 sm:grid-cols-2">
              {duration && <div><dt className="type-caption flex items-center gap-2"><Clock3 className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />Duration</dt><dd className="ml-7 font-semibold">{duration}</dd></div>}
              {location && <div className="min-w-0"><dt className="type-caption flex items-center gap-2"><MapPin className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />Service location</dt><dd className="ml-7 break-words font-semibold">{location}</dd></div>}
              {delivery && <div><dt className="type-caption">Delivery mode</dt><dd className="font-semibold">{delivery}</dd></div>}
            </dl>
            {service.description && <div className="space-y-3 border-t border-line pt-5"><h2 className="type-section">About this service</h2><p className="whitespace-pre-line break-words text-base leading-7 text-muted">{service.description}</p></div>}
          </div>
        </section>
        <BookingSummary service={service} />
        {service.providerId && <ProviderSummary key={service.providerId} providerId={service.providerId} providerName={service.providerName} />}

      </div>
            {bookingError && <Alert variant="error">{bookingError === 'unresolved' ? <>A previous appointment request needs recovery. <Link to="/customer/booking/review" className="font-semibold underline">Recover request</Link>.</> : 'Unable to save the appointment selection. Refresh your availability or allow temporary browser storage.'}</Alert>}
      <AppointmentAvailability key={service.id + ':' + service.providerId} service={service} requestedDate={params.get('date')} onContinue={auth.status === 'initializing' ? undefined : continueBooking} bookingRole={auth.role} />
      <PublicReviews key={service.id} resource="services" id={service.id} />
      <Link to="/services" className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to services</Link>
    </section>
  )
}

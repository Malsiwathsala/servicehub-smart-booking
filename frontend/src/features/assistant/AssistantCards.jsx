import { Link } from 'react-router'
import { Calendar, Clock, MapPin, Star, Store } from 'lucide-react'
import { Badge, Card } from '@/components/ui'
import { formatDuration, formatPrice } from '@/features/services/servicePresentation'
import { formatTimestamp } from './assistantApi'

const bookingTone = {
  PENDING: 'warning',
  CONFIRMED: 'success',
  COMPLETED: 'info',
  CANCELLED: 'error',
  REJECTED: 'error',
  EXPIRED: 'neutral',
}

function DeliveryLabel(mode) {
  if (mode === 'ONLINE') return 'Online'
  if (mode === 'ON_SITE') return 'At your location'
  if (mode === 'AT_PROVIDER') return 'At provider location'
  return mode
}

function RatingText({ rating, reviewCount }) {
  if (rating == null || !reviewCount) {
    return <span className="text-xs text-muted">Unrated</span>
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
      <Star aria-hidden="true" className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
      <span>{Number(rating).toFixed(2)}</span>
      <span className="text-muted">({reviewCount})</span>
    </span>
  )
}

function ServiceItemCard({ service }) {
  if (!service?.id) return null
  const price = formatPrice(service.price, service.currency)
  const duration = formatDuration(service.duration)
  return (
    <Card className="min-w-0 p-3.5 shadow-none">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
        <div className="min-w-0 flex-1">
          <Link
            to={`/services/${service.id}`}
            className="break-words text-sm font-semibold text-primary hover:underline focus-visible:underline"
          >
            {service.name}
          </Link>
          {service.providerName && (
            <p className="mt-0.5 break-words text-xs text-muted">
              by{' '}
              {service.providerId ? (
                <Link to={`/providers/${service.providerId}`} className="font-medium text-foreground hover:text-primary hover:underline">
                  {service.providerName}
                </Link>
              ) : service.providerName}
            </p>
          )}
        </div>
        {price && <span className="shrink-0 text-sm font-semibold text-foreground">{price}</span>}
      </div>
      {service.description && (
        <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted">{service.description}</p>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <RatingText rating={service.rating} reviewCount={service.reviewCount} />
        {duration && (
          <span className="inline-flex items-center gap-1">
            <Clock aria-hidden="true" className="h-3.5 w-3.5" />
            {duration}
          </span>
        )}
        {(service.delivery || service.location) && (
          <span className="inline-flex items-center gap-1">
            <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
            {service.delivery === 'ONLINE' ? 'Online' : (service.location || DeliveryLabel(service.delivery))}
          </span>
        )}
      </div>
    </Card>
  )
}

function AvailabilityCard({ data }) {
  if (!data || !Array.isArray(data.slots)) return null
  return (
    <Card className="p-3.5 shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Calendar aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
          Available slots
        </span>
        {data.timeZone && <span className="text-xs text-muted">{data.timeZone}</span>}
      </div>
      {data.slots.length === 0 ? (
        <p className="mt-2 text-xs text-muted">No open slots were returned for this date range.</p>
      ) : (
        <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Available appointment slots">
          {data.slots.map(slot => (
            <li
              key={slot.startsAt}
              className="rounded-control border border-line bg-canvas px-2 py-1 text-xs font-medium text-foreground"
            >
              {formatTimestamp(slot.startsAt, data.timeZone)}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-muted">
        {data.more ? 'More slots are available on the service page. ' : ''}
        Availability is a snapshot and not a reservation.
      </p>
      {data.serviceId && (
        <Link to={`/services/${data.serviceId}`} className="mt-1.5 inline-block text-xs font-medium text-primary hover:underline">
          View full calendar
        </Link>
      )}
    </Card>
  )
}

function ProviderCard({ provider }) {
  if (!provider?.id) return null
  const ratings = provider.ratings
  return (
    <Card className="p-3.5 shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <Link
            to={`/providers/${provider.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <Store aria-hidden="true" className="h-4 w-4 shrink-0" />
            {provider.business}
          </Link>
          {(provider.city || provider.location) && (
            <p className="mt-0.5 text-xs text-muted">
              {[provider.city, provider.location].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        {ratings && <RatingText rating={ratings.averageRating} reviewCount={ratings.reviewCount} />}
      </div>
      {Array.isArray(provider.services) && provider.services.length > 0 && (
        <div className="mt-3 space-y-2">
          {provider.services.map(service => <ServiceItemCard key={service.id} service={service} />)}
        </div>
      )}
    </Card>
  )
}

function BookingItemCard({ booking }) {
  if (!booking) return null
  const tone = bookingTone[booking.status] || 'neutral'
  return (
    <Card className="p-3.5 shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{booking.service || 'Appointment'}</p>
          {booking.reference && <p className="text-xs text-muted">Ref: {booking.reference}</p>}
        </div>
        {booking.status && <Badge variant={tone}>{booking.status}</Badge>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        {booking.start && (
          <span className="inline-flex items-center gap-1">
            <Calendar aria-hidden="true" className="h-3.5 w-3.5" />
            {formatTimestamp(booking.start)}
          </span>
        )}
        {booking.end && <span>to {formatTimestamp(booking.end)}</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
        <Link to="/customer/bookings" className="font-medium text-primary hover:underline">
          Open My appointments
        </Link>
        {booking.serviceId && (
          <Link to={`/services/${booking.serviceId}`} className="font-medium text-muted hover:text-primary hover:underline">
            View service
          </Link>
        )}
      </div>
    </Card>
  )
}

function ComparisonGrid({ rows }) {
  if (!Array.isArray(rows) || rows.length === 0) return null
  return (
    <div className="grid gap-2.5" aria-label="Service comparison">
      {rows.map((row, index) => (
        <div key={row?.service?.id || index} className="space-y-2">
          <ServiceItemCard service={row?.service} />
          {row?.availability && <AvailabilityCard data={row.availability} />}
        </div>
      ))}
    </div>
  )
}

export default function AssistantCards({ facts }) {
  if (!Array.isArray(facts) || facts.length === 0) return null
  return (
    <div className="mt-3 w-full space-y-2.5" aria-label="Platform details">
      {facts.map((fact, index) => {
        if (!fact?.type || fact.data == null) return null
        if (fact.type === 'SERVICES' && Array.isArray(fact.data)) {
          if (fact.data.length === 0) return null
          return (
            <div key={`services-${index}`} className="grid gap-2">
              {fact.data.map(service => <ServiceItemCard key={service.id} service={service} />)}
            </div>
          )
        }
        if (fact.type === 'SERVICE') return <ServiceItemCard key={`service-${index}`} service={fact.data} />
        if (fact.type === 'PROVIDER') return <ProviderCard key={`provider-${index}`} provider={fact.data} />
        if (fact.type === 'AVAILABILITY') return <AvailabilityCard key={`avail-${index}`} data={fact.data} />
        if (fact.type === 'COMPARISON') return <ComparisonGrid key={`cmp-${index}`} rows={fact.data} />
        if (fact.type === 'BOOKINGS' && Array.isArray(fact.data)) {
          if (fact.data.length === 0) return null
          return (
            <div key={`bookings-${index}`} className="grid gap-2">
              {fact.data.map((booking, bookingIndex) => (
                <BookingItemCard key={booking.reference || bookingIndex} booking={booking} />
              ))}
            </div>
          )
        }
        if (fact.type === 'BOOKING') return <BookingItemCard key={`booking-${index}`} booking={fact.data} />
        return null
      })}
    </div>
  )
}

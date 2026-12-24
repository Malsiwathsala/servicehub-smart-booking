import { ArrowRight, CalendarDays, Clock3 } from 'lucide-react'
import { Link } from 'react-router'
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { formatAppointmentTime, formatCalendarDate, dateInTimeZone } from '@/features/availability/appointmentDateUtils'
import { formatDuration, formatPrice, serviceLocation } from '@/features/services/servicePresentation'
import { loadProviderProfile } from '@/features/services/servicesApi'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'

export const appointmentLink = 'inline-flex min-h-11 items-center gap-2 rounded-control font-semibold text-primary hover:underline'

const variants = { PENDING: 'warning', CONFIRMED: 'success', COMPLETED: 'success', CANCELLED: 'neutral', REJECTED: 'error' }
export const statusLabel = status => status ? status[0] + status.slice(1).toLowerCase() : 'Unknown'

export function AppointmentBadge({ booking }) {
  const stale = booking.status === 'PENDING' && Date.parse(booking.pendingExpiresAt) <= Date.now()
  return <Badge variant={variants[booking.status]}>{stale ? 'Pending · hold elapsed' : statusLabel(booking.status)}</Badge>
}

export function AppointmentSchedule({ booking, timeZone = 'UTC' }) {
  const startDate = dateInTimeZone(booking.startsAt, timeZone)
  const endDate = dateInTimeZone(booking.endsAt, timeZone)
  return (
    <>
      <p>{formatCalendarDate(startDate)}</p>
      <p className="type-secondary break-words">
        <time dateTime={booking.startsAt}>{formatAppointmentTime(booking.startsAt, timeZone)}</time>
        {' – '}
        <time dateTime={booking.endsAt}>{formatAppointmentTime(booking.endsAt, timeZone)}</time>
        {endDate !== startDate && ` (${formatCalendarDate(endDate)})`}
        {' · ' + timeZone}
      </p>
    </>
  )
}

function AppointmentListItem({ booking, provider }) {
  return (
    <li className="flex min-w-0 flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
      <div className="min-w-0 flex-1 basis-52 space-y-1">
        <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{booking.serviceName}</p><AppointmentBadge booking={booking} /></div>
        <p className="type-secondary">{provider || 'Provider information available in details'}</p>
        <div className="flex gap-2 text-sm"><CalendarDays aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div><AppointmentSchedule booking={booking} /></div></div>
        <p className="type-secondary flex items-start gap-2"><Clock3 aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" /><span>{formatDuration(booking.durationMinutes)} · {serviceLocation(booking) || 'Delivery details in appointment'}</span></p>
        <p className="type-caption break-all">Reference {booking.id}</p>
      </div>
      <div className="min-w-0 sm:text-right">
        <p className="font-semibold">{formatPrice(booking.price, booking.currency)}</p>
        <Link to={`/customer/bookings/${booking.id}`} aria-label={`View details for ${booking.serviceName}, reference ${booking.id}`} className={appointmentLink}>View details <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
      </div>
    </li>
  )
}

async function loadProviderNames(key, signal) {
  const ids = JSON.parse(key)
  const profiles = await Promise.allSettled(ids.map(id => loadProviderProfile(id, signal)))
  return Object.fromEntries(ids.map((id, index) => [id, profiles[index].value?.businessName]))
}

export function AppointmentList({ items }) {
  const ids = [...new Set(items.map(booking => booking.providerId))].sort()
  const providers = useDiscoveryResource(ids.length ? JSON.stringify(ids) : null, loadProviderNames)
  if (!items.length) return <EmptyState title="No appointments found" description="Try changing your filters or browse services to book an appointment." action={<Link className={appointmentLink} to="/services">Browse services</Link>} />
  return <ul className="divide-y divide-line rounded-panel border border-line bg-surface">{items.map(booking => <AppointmentListItem key={booking.id} booking={booking} provider={providers.data?.[booking.providerId]} />)}</ul>
}

export function AppointmentResource({ resource, label, children }) {
  if (resource.status === 'loading') return <div role="status" className="space-y-3 rounded-panel border border-line bg-surface p-5"><span className="sr-only">Loading {label}</span><Skeleton className="h-6 w-2/3" /><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
  if (resource.status === 'error') {
    const missing = resource.error.status === 404
    return <ErrorState title={missing ? 'Appointment not found' : `Unable to load ${label}`} description={missing ? 'This appointment is unavailable to your account.' : 'Try again to retrieve your current information.'} action={missing ? <Link to="/customer/bookings" className={appointmentLink}>Back to appointments</Link> : <Button onClick={resource.retry}>Try again</Button>} />
  }
  return children(resource.data)
}

import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'
import { Alert, Badge, Button, Spinner } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { getAvailability } from '@/features/availability/availabilityApi'
import { dateInTimeZone, formatCalendarDate, formatAppointmentTime } from '@/features/availability/appointmentDateUtils'
import { loadProviderProfile } from '@/features/services/servicesApi'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import BookingSummary from './BookingSummary'
import { loadBookingResult } from './bookingApi'
import { matchingContext, readBookingFlow } from './bookingFlowStore'

const statusDetails = {
  PENDING: { label: 'Pending provider confirmation', variant: 'warning', description: 'Your appointment request has been received. Wait for the provider to confirm or decline it.' },
  CONFIRMED: { label: 'Confirmed', variant: 'success', description: 'The provider has confirmed this appointment.' },
  COMPLETED: { label: 'Completed', variant: 'success', description: 'This appointment has been completed.' },
  CANCELLED: { label: 'Cancelled', variant: 'neutral', description: 'This appointment is cancelled and no longer reserves capacity.' },
  REJECTED: { label: 'Rejected', variant: 'error', description: 'The provider has declined this appointment.' },
}

function storedContext(booking, ownerId) {
  try { return matchingContext(readBookingFlow(), booking, ownerId) } catch { return null }
}

async function loadResultZone(key, signal) {
  const [serviceId, instant] = JSON.parse(key)
  const date = dateInTimeZone(instant, 'UTC')
  return (await getAvailability(serviceId, date, date, signal)).timeZone
}

function BookingResultDetails({ booking, ownerId }) {
  const heading = useRef(null)
  useEffect(() => {
    const focused = document.activeElement
    if (focused === document.body || focused?.id === 'main-content') heading.current?.focus()
  }, [booking.id])
  const context = storedContext(booking, ownerId)
  const provider = useDiscoveryResource(booking.providerId, loadProviderProfile)
  const zone = useDiscoveryResource(context ? null : JSON.stringify([booking.serviceId, booking.startsAt]), loadResultZone)
  const timeZone = context?.timeZone || zone.data || 'UTC'
  const snapshot = {
    name: booking.serviceName, providerName: provider.data?.businessName,
    price: booking.price, currency: booking.currency, durationMinutes: booking.durationMinutes,
    deliveryMode: booking.deliveryMode, serviceLocation: booking.serviceLocation,
  }
  const selection = { startsAt: booking.startsAt, endsAt: booking.endsAt, timeZone, date: dateInTimeZone(booking.startsAt, timeZone) }
  const status = statusDetails[booking.status]
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-3 rounded-panel border border-line bg-surface p-5 sm:p-8">
        <Badge variant={status.variant}>{status.label}</Badge>
        <h1 ref={heading} tabIndex={-1} className="type-page">{booking.status === 'PENDING' ? 'Appointment request received' : 'Appointment booking details'}</h1>
        <p className="type-body text-muted">{status.description}</p>
        <div><p className="type-secondary">Booking reference</p><p className="break-all text-sm font-semibold">{booking.id}</p></div>
        {booking.status === 'PENDING' && booking.pendingExpiresAt && Number.isFinite(Date.parse(booking.pendingExpiresAt)) && (
          <Alert variant="info">Pending request expires {formatCalendarDate(dateInTimeZone(booking.pendingExpiresAt, timeZone))} at {formatAppointmentTime(booking.pendingExpiresAt, timeZone)}.</Alert>
        )}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <BookingSummary selection={selection} snapshot={snapshot} title="Booked appointment" />
        <aside className="min-w-0 space-y-4 rounded-panel border border-line bg-surface p-5 sm:p-6">
          <h2 className="type-section">What happens next?</h2>
          <p className="type-secondary">{status.description}</p>
          {provider.status === 'loading' && <Spinner label="Loading provider information" />}
          {provider.status === 'error' && <p className="type-secondary">The public provider profile is currently unavailable.</p>}
          {provider.data && <Link to={'/providers/' + booking.providerId} className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">View provider profile</Link>}
          {zone.status === 'loading' && <p role="status" className="type-secondary">Retrieving scheduling timezone. Times are currently shown in UTC.</p>}
          {zone.status === 'error' && <p className="type-secondary">The scheduling timezone is unavailable. Appointment times are shown in UTC.</p>}
          <Link to="/services" className="flex min-h-12 items-center justify-center rounded-control bg-primary px-4 py-3 text-center font-semibold text-surface hover:bg-primary-hover">Browse more services</Link>
        </aside>
      </div>
    </section>
  )
}

export default function BookingResultPage() {
  const { bookingId } = useParams()
  const { user } = useAuth()
  const result = useDiscoveryResource(JSON.stringify([bookingId, user.id]), loadBookingResult)
  if (result.status === 'loading') return <Spinner label="Loading booking result" />
  if (result.status === 'error') return (
    <section className="mx-auto max-w-reading space-y-4">
      <h1 className="type-page">{result.error.status === 404 ? 'Booking not found' : 'Unable to load booking'}</h1>
      <Alert variant="error">{result.error.status === 404 ? 'This booking is unavailable to your account.' : 'Your booking result could not be retrieved. Retry to check it.'}</Alert>
      {result.error.status !== 404 && <Button onClick={result.retry}>Retry result</Button>}
      <Link to="/services" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">Browse services</Link>
    </section>
  )
  return <BookingResultDetails key={result.data.id} booking={result.data} ownerId={user.id} />
}

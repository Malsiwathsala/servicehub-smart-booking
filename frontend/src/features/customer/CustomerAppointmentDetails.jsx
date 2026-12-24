import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CalendarClock, CalendarX } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { Alert, Button, Dialog, ErrorState, Spinner, Textarea } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { BookingReviewEntry } from '@/features/reviews/CustomerReviews'
import AppointmentAvailability from '@/features/availability/AppointmentAvailability'
import { dateInTimeZone } from '@/features/availability/appointmentDateUtils'
import { getAvailability } from '@/features/availability/availabilityApi'
import { loadBookingReview, sameTerms } from '@/features/bookings/bookingApi'
import { serviceSnapshot } from '@/features/bookings/bookingFlowStore'
import { formatDuration, formatPrice, serviceLocation } from '@/features/services/servicePresentation'
import { loadProviderProfile, loadServiceDetails } from '@/features/services/servicesApi'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import { AppointmentBadge, AppointmentResource, AppointmentSchedule, appointmentLink, statusLabel } from './CustomerAppointmentList'
import { canChangeAppointment, loadAppointment, updateAppointment } from './customerBookingsApi'

const eventLabels = { CREATED: 'Appointment requested', STATUS_CHANGED: 'Status changed', RESCHEDULED: 'Appointment rescheduled', EXPIRED: 'Pending hold expired' }
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
const dateLabel = value => Number.isFinite(Date.parse(value)) ? `${dateTime.format(new Date(value))} UTC` : 'Unavailable'

async function loadTimezone(serviceId, signal) {
  const today = dateInTimeZone(Date.now(), 'UTC')
  return (await getAvailability(serviceId, today, today, signal)).timeZone
}

function BookingFacts({ booking, provider, zone }) {
  return (
    <div className="space-y-4 rounded-panel border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="type-section">Appointment information</h2><AppointmentBadge booking={booking} /></div>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div><dt className="type-secondary">Service at booking</dt><dd className="font-semibold">{booking.serviceName}</dd></div>
        <div><dt className="type-secondary">Provider</dt><dd>{provider ? <Link className={appointmentLink} to={`/providers/${booking.providerId}`}>{provider}</Link> : 'Public profile unavailable'}</dd></div>
        <div><dt className="type-secondary">Schedule{zone ? ' in current provider time zone' : ' (UTC)'}</dt><dd><AppointmentSchedule booking={booking} timeZone={zone} /></dd></div>
        <div><dt className="type-secondary">Price and duration at booking</dt><dd>{formatPrice(booking.price, booking.currency)} · {formatDuration(booking.durationMinutes)}</dd></div>
        <div><dt className="type-secondary">Service location or delivery</dt><dd>{serviceLocation(booking) || 'Unavailable'}</dd></div>
        <div><dt className="type-secondary">Requested</dt><dd>{dateLabel(booking.createdAt)}</dd></div>
        {booking.status === 'PENDING' && booking.pendingExpiresAt && <div><dt className="type-secondary">Pending hold ends</dt><dd>{dateLabel(booking.pendingExpiresAt)}</dd></div>}
        {booking.customerAddress && <div><dt className="type-secondary">Appointment address</dt><dd className="whitespace-pre-wrap">{booking.customerAddress}</dd></div>}
        {booking.customerNotes && <div><dt className="type-secondary">Appointment notes</dt><dd className="whitespace-pre-wrap">{booking.customerNotes}</dd></div>}
        {booking.reason && <div><dt className="type-secondary">Status reason</dt><dd className="whitespace-pre-wrap">{booking.reason}</dd></div>}
      </dl>
    </div>
  )
}

function ReplacementCalendar({ booking, onChoose, onClose }) {
  const service = useDiscoveryResource(booking.serviceId, loadServiceDetails)
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus() }, [])
  return (
    <section id="replacement-calendar" aria-labelledby="replacement-heading" className="space-y-4 rounded-panel border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="replacement-heading" ref={heading} tabIndex={-1} className="type-section">Choose a replacement time</h2><Button variant="ghost" onClick={onClose}>Close calendar</Button></div>
      <p className="type-secondary">Your original appointment stays in place until a change is confirmed. Available times use the current service duration.</p>
      {service.status === 'loading' && <Spinner label="Loading current service" />}
      {service.status === 'error' && <ErrorState title="Replacement times unavailable" description="The service may no longer be bookable. Your appointment has not changed." action={<Button onClick={service.retry}>Try again</Button>} />}
      {service.data && <AppointmentAvailability service={service.data} replacement onContinue={selection => onChoose({ selection, terms: serviceSnapshot(service.data) })} />}
    </section>
  )
}

function ManagedAppointment({ detail, ownerId, reload }) {
  const [current, setCurrent] = useState(detail)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [replacement, setReplacement] = useState(null)
  const [input, setInput] = useState('')
  const [inputError, setInputError] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)
  const [needsRead, setNeedsRead] = useState(false)
  const inFlight = useRef(false)
  const calendarButton = useRef(null)
  const feedbackRef = useRef(null)
  useEffect(() => {
    if (feedback && !dialog) feedbackRef.current?.focus()
  }, [feedback, dialog])
  const { booking, events } = current
  const key = JSON.stringify([ownerId, booking.id])
  const provider = useDiscoveryResource(booking.providerId, loadProviderProfile)
  const zone = useDiscoveryResource(booking.serviceId, loadTimezone)
  const eligible = canChangeAppointment(booking)

  function openCancel() {
    setInput('')
    setInputError('')
    setDialog('cancel')
  }

  function chooseReplacement(candidate) {
    setReplacement(candidate)
    setInput(booking.customerAddress || '')
    setInputError('')
    setDialog('reschedule')
  }

  function closeCalendar() {
    setCalendarOpen(false)
    calendarButton.current?.focus()
  }

  async function reconcile() {
    try {
      const fresh = await loadAppointment(key, AbortSignal.timeout(15000))
      setCurrent(fresh)
      setNeedsRead(false)
      return fresh
    } catch {
      setNeedsRead(true)
      return null
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (inFlight.current || needsRead || !canChangeAppointment(booking) || !dialog) return
    const value = input.trim()
    const needsAddress = dialog === 'reschedule' && replacement.terms.deliveryMode === 'ON_SITE'
    if ((!value && (dialog === 'cancel' || needsAddress)) || input.length > 500) {
      setInputError(input.length > 500 ? 'Use no more than 500 characters.' : dialog === 'cancel' ? 'Enter a cancellation reason.' : 'Enter the appointment address.')
      event.currentTarget.elements.namedItem('appointment-input')?.focus()
      return
    }
    inFlight.current = true
    setBusy(true)
    setInputError('')
    setFeedback(null)
    let sent = false
    try {
      const fresh = await loadAppointment(key, AbortSignal.timeout(15000))
      if (!canChangeAppointment(fresh.booking) || fresh.booking.updatedAt !== booking.updatedAt ||
          fresh.booking.status !== booking.status || fresh.booking.startsAt !== booking.startsAt) {
        setCurrent(fresh)
        setCalendarOpen(false)
        setFeedback({ variant: 'warning', text: 'The appointment changed. Review its current details before trying again.' })
        return
      }
      const body = dialog === 'cancel' ? { reason: value } : { startsAt: replacement.selection.startsAt }
      if (dialog === 'reschedule') {
        const terms = await loadBookingReview(JSON.stringify(replacement.selection), AbortSignal.timeout(15000))
        if (!sameTerms(terms, replacement.terms)) {
          setCalendarOpen(false)
          setFeedback({ variant: 'warning', text: 'The service details changed. Open the calendar again to review the current terms.' })
          return
        }
        if (needsAddress) body.customerAddress = value
      }
      sent = true
      const result = await updateAppointment({ ownerId, bookingId: booking.id, action: dialog, body, signal: AbortSignal.timeout(20000) })
      if (dialog === 'cancel' ? result.booking.status !== 'CANCELLED' :
          Date.parse(result.booking.startsAt) !== Date.parse(body.startsAt)) throw new Error('Unexpected appointment state')
      setCurrent(result)
      setCalendarOpen(false)
      setFeedback({ variant: 'success', text: dialog === 'cancel' ? 'Appointment cancelled.' : `Appointment rescheduled. Current status: ${statusLabel(result.booking.status)}.` })
    } catch (error) {
      if (sent) {
        const actual = await reconcile()
        setCalendarOpen(false)
        let text = 'The change could not be verified. Check the booking status before attempting another change.'
        if (actual) {
          text = dialog === 'reschedule' && error.status === 409 && actual.booking.startsAt === booking.startsAt
            ? 'That time is no longer available. The original appointment time is unchanged. Choose a different replacement time.'
            : 'The appointment below reflects the latest server record. Review it before trying again.'
        }
        setFeedback({ variant: 'warning', text })
      } else {
        setCalendarOpen(false)
        setFeedback({ variant: 'warning', text: error.status === 409 || error.status === 404
          ? 'The replacement time or service is unavailable. No change was sent. Choose a new time if the service is still available.'
          : 'The appointment could not be rechecked. No change was sent. Refresh the appointment and try again.' })
      }
    } finally {
      inFlight.current = false
      setBusy(false)
      setDialog(null)
      setReplacement(null)
      setInput('')
    }
  }

  async function checkStatus() {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    const actual = await reconcile()
    setFeedback({ variant: actual ? 'info' : 'warning', text: actual ? 'Current appointment status retrieved. Review the details before making another change.' : 'The status could not be checked. Try checking again before making another change.' })
    inFlight.current = false
    setBusy(false)
  }

  return (
    <div className="space-y-5">
      <p className="type-secondary break-all">Reference {booking.id}</p>
      {feedback && <div ref={feedbackRef} tabIndex={-1}><Alert variant={feedback.variant}>{feedback.text}</Alert></div>}
      <BookingFacts booking={booking} provider={provider.data?.businessName} zone={zone.data} />
      <section aria-labelledby="booking-actions" className="space-y-3 rounded-panel border border-line bg-surface p-5">
        <h2 id="booking-actions" className="type-section">Manage appointment</h2>
        {needsRead ? <Button loading={busy} onClick={checkStatus}>Check booking status</Button> : eligible ? (
          <div className="flex flex-wrap gap-3">
            <Button ref={calendarButton} variant="outline" leadingIcon={CalendarClock} aria-expanded={calendarOpen} aria-controls={calendarOpen ? 'replacement-calendar' : undefined} onClick={() => setCalendarOpen(open => !open)}>Reschedule</Button>
            <Button variant="outline" leadingIcon={CalendarX} onClick={openCancel}>Cancel appointment</Button>
          </div>
        ) : <p className="type-secondary">Only future confirmed appointments and pending appointments with an active hold can be changed.</p>}
        {!needsRead && <Button variant="ghost" onClick={reload}>Refresh details</Button>}
      </section>
      {calendarOpen && eligible && <ReplacementCalendar booking={booking} onChoose={chooseReplacement} onClose={closeCalendar} />}
      {booking.status === 'COMPLETED' ? <BookingReviewEntry bookingId={booking.id} userId={ownerId} />
        : <p className="type-secondary">Reviews become available after an appointment is completed.</p>}
      <section aria-labelledby="booking-history" className="space-y-3 rounded-panel border border-line bg-surface p-5">
        <h2 id="booking-history" className="type-section">Booking history</h2>
        {events.length ? <ol className="divide-y divide-line">{events.map(event => <li className="space-y-1 py-3" key={event.id}>
          <p className="font-semibold">{eventLabels[event.eventType] || 'Booking updated'}</p>
          <p className="type-secondary">{dateLabel(event.occurredAt)}{event.newStatus ? ` · ${statusLabel(event.newStatus)}` : ''}</p>
          {event.reason && <p className="type-secondary whitespace-pre-wrap">{event.reason}</p>}
        </li>)}</ol> : <p className="type-secondary">No events are available for this appointment.</p>}
      </section>
      <Dialog open={Boolean(dialog)} onOpenChange={open => { if (!open && !inFlight.current) setDialog(null) }} title={dialog === 'cancel' ? 'Cancel appointment?' : 'Confirm replacement time'}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <p className="font-semibold">{booking.serviceName}</p>
          <div><p className="type-secondary">Original appointment</p><AppointmentSchedule booking={booking} timeZone={zone.data} /></div>
          {dialog === 'reschedule' && replacement && <>
            <div><p className="type-secondary">Replacement appointment</p><AppointmentSchedule booking={replacement.selection} timeZone={replacement.selection.timeZone} /></div>
            <p>{formatPrice(replacement.terms.price, replacement.terms.currency)} · {formatDuration(replacement.selection.durationMinutes)} · {serviceLocation(replacement.terms) || replacement.terms.deliveryMode}</p>
            <p className="type-secondary">Changing the appointment will require provider confirmation again.</p>
          </>}
          {(dialog === 'cancel' || replacement?.terms.deliveryMode === 'ON_SITE') && <Textarea name="appointment-input" label={dialog === 'cancel' ? 'Cancellation reason' : 'Appointment address'} value={input} onChange={event => { setInput(event.target.value); setInputError('') }} maxLength={500} required error={inputError} disabled={busy} />}
          <div className="flex flex-wrap justify-end gap-3"><Button variant="outline" disabled={busy} onClick={() => setDialog(null)}>Go back</Button><Button type="submit" variant={dialog === 'cancel' ? 'destructive' : 'primary'} loading={busy}>{busy ? 'Saving change…' : dialog === 'cancel' ? 'Confirm cancellation' : 'Confirm reschedule'}</Button></div>
        </form>
      </Dialog>
    </div>
  )
}

export default function CustomerAppointmentDetails() {
  const { user } = useAuth()
  const { bookingId } = useParams()
  const key = JSON.stringify([user.id, bookingId])
  const resource = useDiscoveryResource(key, loadAppointment)
  return <div className="space-y-4"><Link to="/customer/bookings" className={appointmentLink}><ArrowLeft aria-hidden="true" className="h-4 w-4" /> Back to appointments</Link><h1 className="type-page">Booking details</h1><AppointmentResource resource={resource} label="booking details">{detail => <ManagedAppointment key={key} detail={detail} ownerId={user.id} reload={resource.retry} />}</AppointmentResource></div>
}

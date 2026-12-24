import { useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Alert, Button, Dialog, Input, Select, Textarea } from '@/components/ui'
import { addDays, isCalendarDate } from '@/features/availability/appointmentDateUtils'
import { statuses } from '@/features/bookings/bookingApi'
import { AppointmentBadge, AppointmentSchedule, appointmentLink, statusLabel } from '@/features/customer/CustomerAppointmentList'
import { formatDuration, formatPrice, serviceLocation } from '@/features/services/servicePresentation'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import { checkAppointment, eligibleActions, loadProviderAppointment, loadProviderPage, loadSchedule, owned } from './providerApi'
import { Notice, Pager, ProviderReady, Resource, panel, useProvider, useProviderWrite } from './ProviderWorkspace'

const actions = { confirm: 'Confirmed', reject: 'Rejected', cancel: 'Cancelled', complete: 'Completed' }
const actionLabels = { confirm: 'Confirm', reject: 'Reject', cancel: 'Cancel', complete: 'Complete' }
const eventNames = { CREATED: 'Appointment requested', STATUS_CHANGED: 'Status changed', RESCHEDULED: 'Appointment rescheduled', EXPIRED: 'Pending hold expired' }
const sorts = { soonest: ['startsAt', 'asc'], latest: ['startsAt', 'desc'], updated: ['updatedAt', 'desc'], created: ['createdAt', 'desc'] }
const utcDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
const utcLabel = value => Number.isFinite(Date.parse(value)) ? `${utcDate.format(new Date(value))} UTC` : 'Unavailable'

export function ProviderBookingList({ items, timeZone }) {
  if (!items.length) return <p className={panel}>No appointments to display.</p>
  return <ul className="divide-y divide-line rounded-panel border border-line bg-surface">
    {items.map(booking => <li key={booking.id} className="flex flex-wrap items-start justify-between gap-4 p-4">
      <div className="min-w-0 flex-1 basis-52 space-y-2"><p className="font-semibold">{booking.serviceName}</p><AppointmentBadge booking={booking} /><AppointmentSchedule booking={booking} timeZone={timeZone} /><p className="type-secondary">{formatPrice(booking.price, booking.currency)} · {formatDuration(booking.durationMinutes)} · {serviceLocation(booking) || 'Location in appointment details'}</p><p className="type-caption break-all">Reference {booking.id}</p></div>
      <Link className={appointmentLink} to={`/provider/bookings/${booking.id}`} aria-label={`View appointment ${booking.serviceName}, reference ${booking.id}`}>View appointment</Link>
    </li>)}
  </ul>
}

function AppointmentList({ providerId }) {
  const { user } = useProvider()
  const [params, setParams] = useSearchParams()
  const [error, setError] = useState('')
  const heading = useRef(null)
  const status = statuses.includes(params.get('status')) ? params.get('status') : ''
  const upcoming = params.get('view') === 'upcoming'
  const order = Object.hasOwn(sorts, params.get('order')) ? params.get('order') : 'soonest'
  const [sort, direction] = sorts[order]
  const from = isCalendarDate(params.get('from')) ? params.get('from') : ''
  const through = isCalendarDate(params.get('through')) && params.get('through') !== '9999-12-31' && params.get('through') >= from ? params.get('through') : ''
  const page = /^\d{1,8}$/.test(params.get('page') || '') ? Number(params.get('page')) : 0
  const query = { page, size: 10, sort, direction, upcoming: upcoming || undefined, status: status || undefined,
    from: from ? `${from}T00:00:00Z` : undefined, to: through ? `${addDays(through, 1)}T00:00:00Z` : undefined }
  const list = useDiscoveryResource(JSON.stringify([user.id, providerId, 'bookings', query]), loadProviderPage)
  const schedule = useDiscoveryResource(user.id, loadSchedule)
  function filter(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    if ((values.from && !isCalendarDate(values.from)) || (values.through && (!isCalendarDate(values.through) || values.through === '9999-12-31' || values.from > values.through))) {
      setError('Enter a valid date range with the end date on or after the start date.')
      return
    }
    setError('')
    setParams(Object.fromEntries(Object.entries(values).filter(([, value]) => value)))
    heading.current?.focus()
  }
  function paginate(next) {
    setParams(previous => { const values = new URLSearchParams(previous); values.set('page', String(next)); return values })
    heading.current?.focus()
  }
  return <section className="space-y-5">
    <h1 className="type-page">Provider appointments</h1>
    <form key={JSON.stringify([status, upcoming, order, from, through])} aria-label="Provider appointment filters" className={panel} onSubmit={filter}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Select name="view" label="Appointment view" defaultValue={upcoming ? 'upcoming' : ''}><option value="">All appointments</option><option value="upcoming">Upcoming</option></Select>
        <Select name="status" label="Status" defaultValue={status}><option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}</Select>
        <Select name="order" label="Sort appointments" defaultValue={order}><option value="soonest">Earliest start</option><option value="latest">Latest start</option><option value="updated">Recently updated</option><option value="created">Recently booked</option></Select>
        <Input name="from" label="From date (UTC)" type="date" defaultValue={from} /><Input name="through" label="Through date (UTC)" type="date" defaultValue={through} />
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      <Button type="submit">Apply appointment filters</Button>
    </form>
    <h2 className="type-section" tabIndex={-1} ref={heading}>Appointment results</h2>
    <Resource resource={list} label="appointments">{data => <><p role="status" className="type-secondary">{data.totalItems} appointments</p><ProviderBookingList items={data.items} timeZone={schedule.data?.timeZone} /><Pager {...{ data, page }} onPage={paginate} /></>}</Resource>
  </section>
}

export default function ProviderAppointmentsPage() {
  return <ProviderReady>{profile => <AppointmentList providerId={profile.id} />}</ProviderReady>
}

function BookingDetails({ initial, resourceKey, providerId, userId, reload }) {
  const [detail, setDetail] = useState(initial)
  const [action, setAction] = useState(null)
  const [blocked, setBlocked] = useState(false)
  const feedback = useRef(null)
  const write = useProviderWrite()
  const schedule = useDiscoveryResource(userId, loadSchedule)
  const { booking, events } = detail
  const options = eligibleActions(booking)

  function submit(event) {
    event.preventDefault()
    if (blocked || !eligibleActions(booking).includes(action)) return
    const reasonRequired = action === 'reject' || action === 'cancel'
    const field = event.currentTarget.elements.namedItem('reason')
    const reason = field?.value.trim()
    if (reasonRequired && !reason) { field.setCustomValidity('Enter a reason.'); field.reportValidity(); return }
    void write.run(async () => {
      const current = await loadProviderAppointment(resourceKey, AbortSignal.timeout(15000))
      if (current.booking.updatedAt !== booking.updatedAt || current.booking.status !== booking.status || !eligibleActions(current.booking).includes(action)) {
        setDetail(current)
        throw Object.assign(new Error('The appointment changed.'), { status: 409 })
      }
      const data = await owned('patch', `bookings/${booking.id}/${action}`, userId, { body: reasonRequired ? { reason } : undefined, signal: AbortSignal.timeout(20000) })
      const verified = checkAppointment(data, providerId, booking.id)
      if (verified.booking.status !== actions[action].toUpperCase()) throw new Error('Unexpected status')
      setDetail(verified)
      setAction(null)
      requestAnimationFrame(() => feedback.current?.focus())
    }, `Appointment ${actions[action].toLowerCase()}.`, async () => {
      setAction(null)
      try {
        setDetail(await loadProviderAppointment(resourceKey, AbortSignal.timeout(15000)))
        return 'The change could not be confirmed from the response. Review the latest server record below before making another change.'
      } catch {
        setBlocked(true)
        return 'The current status could not be checked. Refresh successfully before making another change.'
      } finally { requestAnimationFrame(() => feedback.current?.focus()) }
    })
  }

  return <div className="space-y-5">
    {write.notice && <div ref={feedback} tabIndex={-1}><Notice notice={write.notice} /></div>}
    <section className={panel} aria-labelledby="provider-booking-facts"><div className="flex flex-wrap justify-between gap-3"><h2 id="provider-booking-facts" className="type-section">{booking.serviceName}</h2><AppointmentBadge booking={booking} /></div>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div><dt className="type-secondary">Reference</dt><dd className="break-all">{booking.id}</dd></div>
        <div><dt className="type-secondary">Appointment schedule</dt><dd><AppointmentSchedule booking={booking} timeZone={schedule.data?.timeZone} /></dd></div>
        <div><dt className="type-secondary">Price and duration at booking</dt><dd>{formatPrice(booking.price, booking.currency)} · {formatDuration(booking.durationMinutes)}</dd></div>
        <div><dt className="type-secondary">Booked on</dt><dd>{utcLabel(booking.createdAt)}</dd></div>
        {booking.status === 'PENDING' && <div><dt className="type-secondary">Pending hold expires</dt><dd>{utcLabel(booking.pendingExpiresAt)}</dd></div>}
        <div><dt className="type-secondary">Service area or delivery</dt><dd>{serviceLocation(booking) || booking.deliveryMode}</dd></div>
        {booking.customerAddress && <div><dt className="type-secondary">Customer appointment address</dt><dd className="whitespace-pre-wrap">{booking.customerAddress}</dd></div>}
        {booking.customerNotes && <div><dt className="type-secondary">Customer notes</dt><dd className="whitespace-pre-wrap">{booking.customerNotes}</dd></div>}
        {booking.reason && <div><dt className="type-secondary">Status reason</dt><dd className="whitespace-pre-wrap">{booking.reason}</dd></div>}
      </dl>
    </section>
    <section className={panel} aria-labelledby="provider-booking-actions"><h2 id="provider-booking-actions" className="type-section">Manage appointment</h2>
      {!blocked && options.length ? <div className="flex flex-wrap gap-3">{options.map(item => <Button key={item} variant={item === 'cancel' ? 'destructive' : 'outline'} disabled={write.busy} onClick={() => setAction(item)}>{actionLabels[item]} appointment</Button>)}</div> : <p className="type-secondary">{blocked ? 'Refresh details to verify this appointment before taking action.' : 'No changes are available for the current status and appointment time.'}</p>}
      <Button variant="ghost" disabled={write.busy} onClick={reload}>Refresh details</Button>
    </section>
    <section className={panel} aria-labelledby="provider-booking-events"><h2 id="provider-booking-events" className="type-section">Booking history</h2>
      {events.length ? <ol className="divide-y divide-line">{events.map(event => <li key={event.id} className="space-y-1 py-3"><p className="font-semibold">{eventNames[event.eventType] || 'Appointment updated'}</p><p className="type-secondary">{utcLabel(event.occurredAt)} · {statusLabel(event.newStatus)}{event.actorRole && ` · ${statusLabel(event.actorRole)}`}</p>{event.reason && <p className="whitespace-pre-wrap">{event.reason}</p>}</li>)}</ol> : <p className="type-secondary">No events recorded.</p>}
    </section>
    <Dialog open={Boolean(action)} onOpenChange={open => { if (!open && !write.busy) setAction(null) }} title={`${actionLabels[action] || 'Update'} appointment?`}>
      {action && <form className="space-y-4" onSubmit={submit}><p className="font-medium">{booking.serviceName}</p><AppointmentSchedule booking={booking} timeZone={schedule.data?.timeZone} />
        {(action === 'reject' || action === 'cancel') && <Textarea name="reason" label="Reason" required maxLength={500} onChange={event => event.currentTarget.setCustomValidity('')} />}
        <div className="flex flex-wrap justify-end gap-3"><Button variant="outline" disabled={write.busy} onClick={() => setAction(null)}>Go back</Button><Button loading={write.busy} type="submit" variant={action === 'cancel' ? 'destructive' : 'primary'}>Apply {action === 'complete' ? 'completion' : action === 'confirm' ? 'confirmation' : action === 'reject' ? 'rejection' : 'cancellation'}</Button></div>
      </form>}
    </Dialog>
  </div>
}

function AppointmentDetail({ providerId }) {
  const { user } = useProvider()
  const { bookingId } = useParams()
  const key = JSON.stringify([user.id, providerId, bookingId])
  const resource = useDiscoveryResource(key, loadProviderAppointment)
  return <section className="space-y-4"><Link className={appointmentLink} to="/provider/bookings">Back to appointments</Link><h1 className="type-page">Appointment details</h1>
    <Resource resource={resource} label="appointment">{data => <BookingDetails key={key} initial={data} resourceKey={key} providerId={providerId} userId={user.id} reload={resource.retry} />}</Resource>
  </section>
}

export function ProviderAppointmentPage() {
  return <ProviderReady>{profile => <AppointmentDetail providerId={profile.id} />}</ProviderReady>
}

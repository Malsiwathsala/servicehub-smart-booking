import { useEffect, useId, useState } from 'react'
import { CalendarDays, Check, Clock3, RefreshCw } from 'lucide-react'
import { Alert, Button, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { formatDuration, formatPrice } from '@/features/services/servicePresentation'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import { loadPageAvailability } from './availabilityApi'
import { formatCalendarDate, formatSlotRange } from './appointmentDateUtils'
import AppointmentCalendar from './AppointmentCalendar'
import useAppointmentAvailability from './useAppointmentAvailability'

function AvailabilityError({ error, retry }) {
  const title = error?.status === 404 ? 'Service unavailable' : error?.status === 400 || error?.code === 'INVALID_DATE_RANGE'
    ? 'Unable to check this date' : 'Unable to load available times'
  return <ErrorState title={title} description={error?.status === 404 ? 'This service may no longer be publicly available.' : 'Try again or choose a different date.'} action={<Button onClick={retry}>Retry availability</Button>} />
}

function SlotLoading() {
  return (
    <div role="status" aria-label="Loading available times" className="grid gap-3 sm:grid-cols-2">
      <span className="sr-only">Loading available times</span>
      {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-14" />)}
    </div>
  )
}

function AppointmentSelectionSummary({ service, selection, onContinue, bookingRole, replacement }) {
  if (!selection) return null
  const price = formatPrice(service.price, service.currency)
  return (
    <section aria-labelledby="selection-heading" className="space-y-4 rounded-panel border border-primary bg-primary-light p-5 sm:p-6">
      <div className="flex items-center gap-2 text-secondary">
        <CalendarDays className="h-5 w-5 shrink-0" aria-hidden="true" />
        <h3 id="selection-heading" className="type-section">Selected appointment</h3>
      </div>
      <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div className="min-w-0"><dt className="text-muted">Service</dt><dd className="break-words font-semibold">{service.name}</dd></div>
        {service.providerName && <div className="min-w-0"><dt className="text-muted">Provider</dt><dd className="break-words font-semibold">{service.providerName}</dd></div>}
        <div><dt className="text-muted">Date</dt><dd className="font-semibold">{formatCalendarDate(selection.date)}</dd></div>
        <div className="min-w-0"><dt className="text-muted">Appointment time</dt><dd className="break-words font-semibold">{formatSlotRange(selection, selection.timeZone)}</dd></div>
        <div><dt className="text-muted">Duration</dt><dd className="font-semibold">{formatDuration(selection.durationMinutes)}</dd></div>
        <div className="min-w-0"><dt className="text-muted">Scheduling timezone</dt><dd className="break-words font-semibold">{selection.timeZone}</dd></div>
        {price && <div><dt className="text-muted">Service price</dt><dd className="break-words font-semibold">{price}</dd></div>}
      </dl>
      <p role="status" className="text-sm leading-6 text-secondary">{replacement ? 'Selecting a time leaves your current appointment unchanged. Availability is checked again when you confirm the change.' : 'Selecting a time does not create a booking or reserve capacity. Availability will be checked again when a booking is submitted.'}</p>
      {onContinue && (bookingRole && bookingRole !== 'CUSTOMER'
        ? <Alert variant="info">Only customer accounts can request appointments. Sign in with a customer account to continue.</Alert>
        : <Button onClick={() => onContinue(selection)} size="lg">{replacement ? 'Review replacement time' : 'Continue to review'}</Button>)}
    </section>
  )
}

function AvailabilitySelector({ service, initial, onContinue, bookingRole, replacement }) {
  const availability = useAppointmentAvailability(service, initial)
  const { date, month, today, timeZone, slots, status, error, selection, notice } = availability
  const [focusedSlot, setFocusedSlot] = useState(null)
  const slotHelpId = useId()
  const slotFocus = slots.find(slot => slot.startsAt === focusedSlot) || slots.find(slot => slot.startsAt === selection?.startsAt) || slots[0]

  function moveSlotFocus(event, index) {
    const destination = { ArrowLeft: index - 1, ArrowUp: index - 1, ArrowRight: index + 1, ArrowDown: index + 1, Home: 0, End: slots.length - 1 }[event.key]
    if (destination === undefined) return
    event.preventDefault()
    const target = Math.max(0, Math.min(slots.length - 1, destination))
    event.currentTarget.parentElement.querySelectorAll('button')[target]?.focus()
  }
  return (
    <>
      <p className="type-secondary break-words">Scheduling timezone: <strong className="text-foreground">{timeZone}</strong></p>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <div className="min-w-0 space-y-4 rounded-panel border border-line bg-surface p-3 sm:p-5">
          <h3 className="type-card">Choose a date</h3>
          <AppointmentCalendar month={month} today={today} selected={date} onDateChange={availability.chooseDate} onMonthChange={availability.changeMonth} />
        </div>
        <div className="min-w-0 space-y-4 rounded-panel border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="type-card">Available times</h3>
              {date && <p aria-live="polite" className="type-secondary">{formatCalendarDate(date)}</p>}
            </div>
            <Button variant="outline" leadingIcon={RefreshCw} disabled={!date || status === 'loading'} onClick={availability.refresh}>Refresh</Button>
          </div>
          {notice && <Alert variant="warning">{notice}</Alert>}
          {status === 'idle' && <EmptyState title="Choose a date" description="Select a date in the calendar to see the available appointment times." icon={CalendarDays} />}
          {status === 'loading' && <SlotLoading />}
          {status === 'error' && <AvailabilityError error={error} retry={availability.refresh} />}
          {status === 'success' && (slots.length === 0 ?
            <EmptyState title="No available times" description="Try another date or refresh availability." icon={Clock3} /> :
            <>
              <p role="status" className="type-secondary">{slots.length} available {slots.length === 1 ? 'time' : 'times'}</p>
              <p id={slotHelpId} className="type-caption">Use arrow keys to move between times and Enter or Space to select.</p>
              <div role="group" aria-label="Available time slots" aria-describedby={slotHelpId} className="grid max-h-96 gap-2 overflow-y-auto p-1 sm:grid-cols-2">
                {slots.map((slot, index) => {
                  const active = selection?.startsAt === slot.startsAt && selection?.endsAt === slot.endsAt
                  return <Button key={slot.startsAt + slot.endsAt} variant={active ? 'primary' : 'outline'} aria-pressed={active} tabIndex={slot === slotFocus ? 0 : -1} onFocus={() => setFocusedSlot(slot.startsAt)} onKeyDown={event => moveSlotFocus(event, index)} onClick={() => availability.chooseSlot(slot)} className="min-h-14 min-w-0 whitespace-normal text-center">{active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}<span className="min-w-0">{formatSlotRange(slot, timeZone)}</span>{active && <span className="sr-only">, selected</span>}</Button>
                })}
              </div>
              <p className="type-caption">Times reflect the latest availability response. Refresh before making a booking decision.</p>
            </>)}
        </div>
      </div>
      <AppointmentSelectionSummary service={service} selection={selection} onContinue={onContinue} bookingRole={bookingRole} replacement={replacement} />
    </>
  )
}

export default function AppointmentAvailability({ service, requestedDate, onContinue, bookingRole, replacement = false }) {
  const initial = useDiscoveryResource(JSON.stringify([service.id, requestedDate || null]), loadPageAvailability)
  useEffect(() => {
    if (requestedDate && window.location.hash === '#appointment-availability') {
      const target = document.getElementById('availability-heading')
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'start' })
    }
  }, [requestedDate])
  return (
    <section id="appointment-availability" aria-labelledby="availability-heading" className="space-y-5 scroll-mt-24 rounded-panel border border-line bg-surface p-3 sm:p-6">
      <div className="space-y-2">
        <h2 id="availability-heading" tabIndex={-1} className="type-page">Appointment availability</h2>
        <p className="type-secondary">Choose a date and select a suitable appointment time.</p>
      </div>
      {initial.status === 'loading' && <SlotLoading />}
      {initial.status === 'error' && <AvailabilityError error={initial.error} retry={initial.retry} />}
      {initial.status === 'success' && <AvailabilitySelector key={JSON.stringify([service.id, requestedDate])} service={service} initial={initial.data} onContinue={onContinue} bookingRole={bookingRole} replacement={replacement} />}
    </section>
  )
}

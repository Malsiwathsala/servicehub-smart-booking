import { CalendarDays, Clock3, MapPin } from 'lucide-react'
import { formatDuration, formatPrice } from '@/features/services/servicePresentation'
import { formatCalendarDate, formatSlotRange } from '@/features/availability/appointmentDateUtils'

export default function BookingSummary({ selection, snapshot, title = 'Appointment details' }) {
  const delivery = { ON_SITE: 'At your location', AT_PROVIDER: 'At provider location', ONLINE: 'Online' }[snapshot.deliveryMode]
  const price = formatPrice(snapshot.price, snapshot.currency)
  return (
    <section className="min-w-0 space-y-5 rounded-panel border border-line bg-surface p-5 sm:p-6">
      <h2 className="type-section">{title}</h2>
      <div className="space-y-1 rounded-panel bg-primary-light p-4">
        <h3 className="type-section break-words text-secondary">{snapshot.name}</h3>
        {snapshot.providerName && <p className="type-secondary break-words">{snapshot.providerName}</p>}
      </div>
      <dl className="space-y-4 text-sm">
        <div className="flex items-start gap-3"><CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><div className="min-w-0"><dt className="text-muted">Date and time</dt><dd className="break-words font-semibold">{formatCalendarDate(selection.date)}</dd><dd className="break-words">{formatSlotRange(selection, selection.timeZone)}</dd><dd className="break-words text-muted">{selection.timeZone}</dd></div></div>
        <div className="flex items-start gap-3"><Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><div><dt className="text-muted">Duration</dt><dd className="font-semibold">{formatDuration(snapshot.durationMinutes)}</dd></div></div>
        {(snapshot.serviceLocation || delivery) && <div className="flex items-start gap-3"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><div className="min-w-0"><dt className="text-muted">Delivery and service area</dt><dd className="break-words font-semibold">{delivery}</dd>{snapshot.serviceLocation && <dd className="break-words">{snapshot.serviceLocation}</dd>}</div></div>}
      </dl>
      {price && <div className="space-y-1 border-t border-line pt-4"><p className="type-secondary">Service price</p><p className="break-words text-2xl font-semibold text-secondary">{price}</p></div>}
    </section>
  )
}

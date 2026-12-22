import { Link, useParams } from 'react-router'
import PlaceholderPage from '@/components/PlaceholderPage'

export function CustomerBookingsPage() {
  return <PlaceholderPage title="My bookings" description="Customer appointments will appear here in a later milestone." />
}

export function CustomerBookingDetailsPage() {
  const { bookingId } = useParams()

  return (
    <PlaceholderPage title="Booking details" description="Appointment information and eligible booking actions will appear here.">
      <p className="break-all text-sm text-muted">Booking reference: {bookingId}</p>
      <Link to="/customer/bookings" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
        Back to my bookings
      </Link>
    </PlaceholderPage>
  )
}

export function ProviderBookingsPage() {
  return <PlaceholderPage title="Provider bookings" description="Provider appointment management will be implemented in a later milestone." />
}

export function AdminBookingsPage() {
  return <PlaceholderPage title="Administrator bookings" description="Read-only booking management will be implemented in a later milestone." />
}

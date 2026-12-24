import { ArrowRight, CalendarCheck, CalendarClock, CheckCircle2, Clock3 } from 'lucide-react'
import { Link } from 'react-router'
import { useAuth } from '@/features/auth/AuthContext'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import { AppointmentList, AppointmentResource, appointmentLink } from './CustomerAppointmentList'
import { loadOverview } from './customerBookingsApi'

const metrics = [
  ['Upcoming', 'upcoming', CalendarClock, '?view=upcoming'],
  ['Pending', 'pending', Clock3, '?status=PENDING'],
  ['Confirmed', 'confirmed', CalendarCheck, '?status=CONFIRMED'],
  ['Completed', 'completed', CheckCircle2, '?status=COMPLETED'],
]

export default function CustomerDashboardPage() {
  const { user } = useAuth()
  const overview = useDiscoveryResource(user.id, loadOverview)
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-line bg-surface p-5 sm:p-7">
        <div className="min-w-0 space-y-2">
          <h1 className="type-page">Welcome, {user.displayName}</h1>
          <p className="type-secondary">Review upcoming appointments and manage your bookings.</p>
        </div>
        <Link to="/services" className="inline-flex min-h-11 items-center gap-2 rounded-control bg-primary px-4 font-semibold text-white hover:bg-primary-hover">Browse services <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
      </header>
      <AppointmentResource resource={overview} label="appointment overview">
        {data => <>
          <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {metrics.map(([label, key, Icon, query]) => <li key={key} className="min-w-0"><Link to={'/customer/bookings' + query} className="block h-full rounded-panel border border-line bg-surface p-4 hover:border-primary"><Icon aria-hidden="true" className="mb-3 h-5 w-5 text-primary" /><p className="text-2xl font-semibold tabular-nums">{data[key].totalItems}</p><p className="type-secondary">{label}</p></Link></li>)}
          </ul>
          <section aria-labelledby="next-appointment" className="space-y-3">
            <h2 id="next-appointment" className="type-section">Next upcoming appointment</h2>
            <AppointmentList items={data.upcoming.items} />
          </section>
          <section aria-labelledby="recent-appointments" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="recent-appointments" className="type-section">Recent booking activity</h2><Link className={appointmentLink} to="/customer/bookings">Manage appointments</Link></div>
            <AppointmentList items={data.recent.items} />
          </section>
        </>}
      </AppointmentResource>
    </div>
  )
}

import { CalendarCheck, CalendarClock, CheckCircle2, Clock3, Store } from 'lucide-react'
import { Link } from 'react-router'
import { Badge } from '@/components/ui'
import { appointmentLink, statusLabel } from '@/features/customer/CustomerAppointmentList'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import { ProviderBookingList } from './ProviderAppointmentsPage'
import { loadProviderOverview } from './providerApi'
import { Resource, panel, useProvider } from './ProviderWorkspace'

const metrics = [
  ['Services', 'services', Store, '/provider/services'],
  ['Upcoming', 'upcoming', CalendarClock, '/provider/bookings?view=upcoming'],
  ['Pending', 'pending', Clock3, '/provider/bookings?status=PENDING'],
  ['Confirmed', 'confirmed', CalendarCheck, '/provider/bookings?status=CONFIRMED'],
  ['Completed', 'completed', CheckCircle2, '/provider/bookings?status=COMPLETED'],
]

function Onboarding({ profile, overview }) {
  return <section className={panel} aria-labelledby="provider-onboarding"><h2 id="provider-onboarding" className="type-section">Set up your workspace</h2>
    <ol className="list-decimal space-y-2 pl-5 text-sm">
      <li><Link to="/provider/profile" className={appointmentLink}>{profile ? 'Manage business profile' : 'Create business profile'}</Link>{profile && <span> · Complete</span>}</li>
      <li>{profile ? <Link to="/provider/services/new" className={appointmentLink}>Add a service</Link> : 'Add a service'}{overview?.services.totalItems > 0 && <span> · Complete</span>}</li>
      <li>{profile ? <Link to="/provider/availability" className={appointmentLink}>Set working hours</Link> : 'Set working hours'}{overview?.schedule.periods.length > 0 && <span> · Hours configured</span>}</li>
      <li>{profile ? <Link to="/provider/bookings" className={appointmentLink}>Manage appointments</Link> : 'Manage appointments after setup'}</li>
    </ol>
  </section>
}

function BusinessOverview({ profile, userId }) {
  const resource = useDiscoveryResource(JSON.stringify([userId, profile.id]), loadProviderOverview)
  return <>
    <section className={panel} aria-labelledby="business-identity"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="business-identity" className="type-section">{profile.businessName}</h2><Badge variant={profile.status === 'ACTIVE' ? 'success' : 'neutral'}>{statusLabel(profile.status)}</Badge></div><p className="type-secondary">{profile.city} · {profile.serviceLocation}</p><div className="flex flex-wrap gap-4"><Link className={appointmentLink} to="/provider/services/new">Add service</Link><Link className={appointmentLink} to="/provider/availability">Manage availability</Link>{profile.status === 'ACTIVE' && <Link className={appointmentLink} to={`/providers/${profile.id}`}>View public profile</Link>}</div></section>
    <Resource resource={resource} label="business overview">{data => <>
      {(!data.services.totalItems || !data.schedule.periods.length) && <Onboarding {...{ profile }} overview={data} />}
      <section aria-labelledby="business-insights" className="space-y-3"><h2 id="business-insights" className="type-section">Business insights</h2>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">{metrics.map(([label, key, Icon, path]) => <li key={key} className="min-w-0"><Link to={path} className="block h-full rounded-panel border border-line bg-surface p-4 hover:border-primary"><Icon aria-hidden="true" className="mb-3 h-5 w-5 text-primary" /><p className="text-2xl font-semibold tabular-nums">{data[key].totalItems}</p><p className="type-secondary">{label}</p></Link></li>)}</ul>
        {data.services.items.length > 0 && <p className="type-secondary">Among the {data.services.items.length} newest services: {data.services.items.filter(service => service.status === 'ACTIVE').length} active, {data.services.items.filter(service => service.status === 'INACTIVE').length} inactive.</p>}
      </section>
      <section aria-labelledby="provider-next" className="space-y-3"><h2 id="provider-next" className="type-section">Next scheduled appointment</h2><ProviderBookingList items={data.upcoming.items} timeZone={data.schedule.timeZone} /></section>
      <section aria-labelledby="provider-recent" className="space-y-3"><h2 id="provider-recent" className="type-section">Recent appointment activity</h2><ProviderBookingList items={data.recent.items} timeZone={data.schedule.timeZone} /></section>
    </>}</Resource>
  </>
}

export default function ProviderDashboardPage() {
  const { user, profile } = useProvider()
  return <div className="space-y-6"><header className={panel}><h1 className="type-page">Welcome, {user.displayName}</h1><p className="type-secondary">Manage your business, working hours and appointments.</p></header>
    <Resource resource={profile} label="business profile">{data => data ? <BusinessOverview profile={data} userId={user.id} /> : <Onboarding />}</Resource>
  </div>
}

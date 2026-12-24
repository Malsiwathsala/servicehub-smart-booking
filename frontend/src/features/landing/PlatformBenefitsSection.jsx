import { Search, CalendarClock, CalendarCheck, UsersRound } from 'lucide-react'

const benefits = [
  {
    title: 'Convenient discovery',
    description: 'Find active services by category, location and price.',
    icon: Search,
  },
  {
    title: 'Provider availability',
    description: 'Appointment times reflect provider working hours and days off.',
    icon: CalendarClock,
  },
  {
    title: 'Manage appointments',
    description: 'Create booking requests and cancel or reschedule eligible appointments.',
    icon: CalendarCheck,
  },
  {
    title: 'Customer and provider accounts',
    description: 'Separate account roles support customer bookings and provider service management.',
    icon: UsersRound,
  },
]

export default function PlatformBenefitsSection() {
  return (
    <section
      aria-labelledby="benefits-heading"
      className="grid gap-7 rounded-panel border border-line bg-primary-light px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-10 lg:px-10"
    >
      <div className="min-w-0">
        <h2 id="benefits-heading" className="type-page">Built around your everyday needs</h2>
        <p className="type-body mt-4 text-muted">
          Serviva brings the essential parts of service discovery and appointment management
          together in one platform.
        </p>
        <p className="type-secondary mt-4">
          These capabilities are implemented in the backend. Live discovery, account and booking
          screens are being connected in upcoming frontend milestones.
        </p>
      </div>
      <dl className="grid gap-x-6 gap-y-7 sm:grid-cols-2">
        {benefits.map(({ title, description, icon: Icon }) => (
          <div key={title} className="min-w-0">
            <Icon aria-hidden="true" className="mb-3 h-6 w-6 text-primary" />
            <dt className="type-card">{title}</dt>
            <dd className="type-secondary mt-2">{description}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

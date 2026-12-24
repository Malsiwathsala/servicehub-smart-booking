import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Input } from '@/components/ui'
import { AdminResource, AdminStatus, DataTable, Details, Heading, instant, link, money, panel, useAdministrator, useAdminResource } from './AdminWorkspace'

const metrics = [
  ['users', 'Registered users', '/admin/users'], ['customers', 'Customer accounts', '/admin/users?role=CUSTOMER'],
  ['providers', 'Provider accounts', '/admin/users?role=PROVIDER'], ['activeUsers', 'Active accounts', '/admin/users?status=ACTIVE'],
  ['activeProfiles', 'Public provider profiles', '/admin/providers?visible=true'],
  ['services', 'Service records', '/admin/services'], ['activeServices', 'Active service records', '/admin/services?status=ACTIVE'],
  ['categories', 'Categories', '/admin/categories'], ['appointments', 'Appointments', '/admin/bookings'],
  ['pending', 'Pending appointments', '/admin/bookings?status=PENDING'], ['confirmed', 'Confirmed appointments', '/admin/bookings?status=CONFIRMED'],
  ['completed', 'Completed appointments', '/admin/bookings?status=COMPLETED'], ['cancelled', 'Cancelled appointments', '/admin/bookings?status=CANCELLED'],
]

function Activity({ records }) {
  return <DataTable label="Administrative actions" columns={['Action and status', 'Actor and target', 'Recorded (UTC)']}
    rows={records.map(item => [item.id, <>{item.action.replaceAll('_', ' ')}{item.afterStatus && <><br />{item.beforeStatus ? `${item.beforeStatus} → ` : ''}{item.afterStatus}</>}
      {item.reason && <><br />{item.reason}</>}</>, <>Actor {item.actorId}<br />{item.targetType} {item.targetId}</>, instant(item.occurredAt)])} />
}

export function AdminDashboardPage() {
  const state = useAdminResource('dashboard')
  const recent = useAdminResource('bookings/monitor', { size: 5, sort: 'createdAt' })
  return <section className="space-y-6">
    <Heading title="Administrator overview" description="Monitor account access, public catalog visibility, and appointments across Serviva." />
    <AdminResource state={state} label="platform overview">{data => <>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{metrics.map(([key, label, to]) =>
        <li key={key}><Link to={to} className={`${panel} block h-full hover:border-primary`}><span className="block text-2xl font-semibold tabular-nums">{data[key]}</span><span className="type-secondary block">{label}</span></Link></li>)}</ul>
      <p className="type-secondary">Service totals include archived records. Active service status is independent of public eligibility. Appointment status totals reflect stored booking records.</p>
      <h2 className="type-section">Recent administrative activity</h2><Activity records={data.activity} />
    </>}</AdminResource>
    <h2 className="type-section">Recently created appointments</h2>
    <AdminResource state={recent} label="recent appointments">{data =>
      <DataTable label="Recent appointments" columns={['Service', 'Status', 'Created (UTC)']} rows={data.items.map(item => [
        item.id, <Link className={link} to={`/admin/bookings/${item.id}`}>{item.serviceName}</Link>,
        <AdminStatus value={item.status} />, instant(item.createdAt),
      ])} />
    }</AdminResource>
  </section>
}

function Distribution({ title, data }) {
  const maximum = Math.max(1, ...data.map(item => item.count))
  return <section className={panel}><h2 className="type-section">{title}</h2>
    {data.length ? <ul className="space-y-3">{data.map((item, index) => <li key={`${item.label}-${index}`}>
      <div className="flex justify-between gap-4 text-sm"><span className="[overflow-wrap:anywhere]">{item.label}</span><span className="tabular-nums">{item.count}</span></div>
      <div aria-hidden="true" className="mt-1 h-2 rounded-control bg-line"><div className="h-full rounded-control bg-primary" style={{ width: `${100 * item.count / maximum}%` }} /></div>
    </li>)}</ul> : <p className="type-secondary">No data for this view.</p>}
  </section>
}

export function AdminAnalyticsPage() {
  const [query, setQuery] = useState({})
  const state = useAdminResource('analytics', query)
  return <section className="space-y-6">
    <Heading title="Platform analytics" description="Daily activity uses UTC and the record creation date. Choose up to 90 days." />
    <form className={panel} onSubmit={event => {
      event.preventDefault()
      setQuery(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value)))
    }}>
      <div className="grid gap-3 sm:grid-cols-2"><Input type="date" name="from" label="From date (UTC)" /><Input type="date" name="to" label="Through date (UTC)" /></div>
      <Button type="submit">Apply date range</Button>
    </form>
    <AdminResource state={state} label="analytics">{data => <>
      <p role="status" className="type-secondary">{data.from} through {data.to} (UTC). Role and service distributions cover all records. Appointment distributions cover bookings created in this range.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <Distribution title="Users by role" data={data.roles} /><Distribution title="Services by status" data={data.serviceStatuses} />
        <Distribution title="Top categories by service count" data={data.categories} /><Distribution title="Appointments by current status" data={data.bookingStatuses} />
      </div>
      <h2 className="type-section">Daily activity</h2>
      <DataTable label="Daily activity" columns={['UTC date', 'New users', 'New profiles', 'New bookings']}
        rows={data.trends.map(item => [item.day, item.day, item.registrations, item.providers, item.appointments])} />
      <h2 className="type-section">Completed booking value</h2>
      <p className="type-secondary">Snapshot value for completed bookings created in the selected dates, grouped by currency.</p>
      <DataTable label="Completed booking values" columns={['Currency', 'Bookings', 'Snapshot value']}
        rows={data.completedValues.map(item => [item.currency, item.currency, item.count, money(item.bookingValue, item.currency)])} />
    </>}</AdminResource>
  </section>
}

export function AdminAccountPage() {
  const user = useAdministrator()
  return <section className="space-y-5">
    <Heading title="My account" description="Review the identity used for administrator actions." />
    <Details rows={[[ 'Display name', user.displayName], ['Email', user.email], ['Role', 'Administrator'],
      ['User ID', user.id], ['Registered', instant(user.createdAt)]]} />
    <Link className={link} to="/admin/dashboard">Back to overview</Link>
  </section>
}

import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Alert, Button, Input, Select } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { statuses } from '@/features/bookings/bookingApi'
import { addDays, isCalendarDate } from '@/features/availability/appointmentDateUtils'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import { AppointmentList, AppointmentResource, appointmentLink, statusLabel } from './CustomerAppointmentList'
import { loadAppointments } from './customerBookingsApi'

const sorts = { newest: ['startsAt', 'desc'], soonest: ['startsAt', 'asc'], created: ['createdAt', 'desc'], updated: ['updatedAt', 'desc'] }
const size = 8

function AppointmentFilters({ status, order, from, through, apply }) {
  const [error, setError] = useState('')
  function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    if ((values.from && !isCalendarDate(values.from)) || (values.through && (!isCalendarDate(values.through) || values.through === '9999-12-31')) ||
        (values.from && values.through && values.from > values.through)) {
      setError('Enter a valid date range with the end date on or after the start date.')
      return
    }
    setError('')
    apply(values)
  }
  return (
    <form onSubmit={submit} className="space-y-4 rounded-panel border border-line bg-surface p-4" aria-label="Appointment filters">
      <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Select name="status" label="Status" defaultValue={status}><option value="">All statuses</option>{statuses.map(value => <option value={value} key={value}>{statusLabel(value)}</option>)}</Select>
        <Select name="order" label="Sort by" defaultValue={order}><option value="newest">Appointment date, latest first</option><option value="soonest">Appointment date, earliest first</option><option value="created">Recently booked</option><option value="updated">Recently updated</option></Select>
        <Input type="date" name="from" label="From date (UTC)" defaultValue={from} />
        <Input type="date" name="through" label="Through date (UTC)" defaultValue={through} />
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      <Button type="submit">Apply filters</Button>
    </form>
  )
}

export default function CustomerAppointmentsPage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [historyCutoff] = useState(() => new Date().toISOString())
  const resultsHeading = useRef(null)
  const view = ['upcoming', 'history'].includes(params.get('view')) ? params.get('view') : ''
  const status = statuses.includes(params.get('status')) ? params.get('status') : ''
  const requestedOrder = params.get('order')
  const order = Object.hasOwn(sorts, requestedOrder) ? requestedOrder : view === 'upcoming' ? 'soonest' : 'newest'
  const from = isCalendarDate(params.get('from')) ? params.get('from') : ''
  const through = isCalendarDate(params.get('through')) && params.get('through') !== '9999-12-31' && params.get('through') >= from ? params.get('through') : ''
  const page = /^\d{1,8}$/.test(params.get('page') || '') ? Number(params.get('page')) : 0
  const [sort, direction] = sorts[order]
  const query = { size, page, sort, direction }
  if (view === 'upcoming') query.upcoming = true
  if (status) query.status = status
  if (from) query.from = `${from}T00:00:00Z`
  if (through) query.to = `${addDays(through, 1)}T00:00:00Z`
  if (view === 'history' && (!query.to || query.to > historyCutoff)) query.to = historyCutoff
  const emptyRange = query.from && query.to && query.from >= query.to
  const resource = useDiscoveryResource(emptyRange ? null : JSON.stringify([user.id, query]), loadAppointments)
  const results = emptyRange ? { status: 'success', data: { totalItems: 0, totalPages: 0, items: [] } } : resource

  function apply(values) {
    setParams(Object.fromEntries(Object.entries({ view, ...values }).filter(([, value]) => value)))
    resultsHeading.current?.focus()
  }

  function turnPage(next) {
    setParams(previous => { const updated = new URLSearchParams(previous); updated.set('page', String(next)); return updated })
    resultsHeading.current?.focus()
  }

  return (
    <section className="space-y-5">
      <header className="space-y-2"><h1 className="type-page">My appointments</h1><p className="type-secondary">Browse upcoming appointments and booking history. List times are shown in UTC.</p></header>
      <nav aria-label="Appointment views" className="flex flex-wrap gap-4 border-b border-line">
        {[['', 'All appointments'], ['upcoming', 'Upcoming'], ['history', 'Past appointments']].map(([value, label]) => <Link key={label} to={value ? `?view=${value}` : '/customer/bookings'} aria-current={view === value ? 'page' : undefined} className={`${appointmentLink} ${view === value ? 'underline underline-offset-4' : ''}`}>{label}</Link>)}
      </nav>
      <AppointmentFilters key={JSON.stringify([view, status, order, from, through])} {...{ status, order, from, through, apply }} />
      <h2 ref={resultsHeading} tabIndex={-1} className="type-section">Appointment results</h2>
      <AppointmentResource resource={results} label="appointments">
        {data => <>
          <p role="status" className="type-secondary">{data.totalItems} {data.totalItems === 1 ? 'appointment' : 'appointments'}{data.totalPages > 0 && page < data.totalPages ? ` · Page ${page + 1} of ${data.totalPages}` : ''}</p>
          <AppointmentList items={data.items} />
          {(page > 0 || data.totalPages > 1) && <nav aria-label="Appointment pagination" className="flex flex-wrap gap-3"><Button variant="outline" disabled={page === 0} onClick={() => turnPage(page - 1)}>Previous</Button><Button variant="outline" disabled={page + 1 >= data.totalPages} onClick={() => turnPage(page + 1)}>Next</Button>{page >= data.totalPages && <Button variant="ghost" onClick={() => turnPage(0)}>First page</Button>}</nav>}
        </>}
      </AppointmentResource>
    </section>
  )
}

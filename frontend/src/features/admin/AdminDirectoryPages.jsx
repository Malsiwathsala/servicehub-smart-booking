import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Alert, Button, Dialog, Input, Select, Textarea } from '@/components/ui'
import { isResourceId } from '@/features/services/serviceQueryParams'
import {
  AdminResource, AdminStatus, DataTable, Details, Heading, MutationFeedback, instant, link, money, panel,
  useAdminMutation, useAdminResource,
} from './AdminWorkspace'

const statuses = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED']
const detailLink = (path, text) => <Link className={link} to={path}>{text}</Link>
const choice = (value, label = value.toLowerCase()) => [value, label]
const options = values => values.map(value => choice(value))
const status = value => <AdminStatus value={value} />
const paths = {
  users: {
    title: 'Users', description: 'Search registered accounts and review account access.',
    fields: [['q', 'Name or email'], ['role', 'Role', options(['CUSTOMER', 'PROVIDER', 'ADMIN'])], ['status', 'Account status', options(['ACTIVE', 'DISABLED'])]],
    sorts: [['createdAt', 'Registration date'], ['name', 'Name'], ['email', 'Email']],
    columns: ['Name and email', 'Role', 'Status'],
    row: item => [item.id, <>{detailLink(item.id, item.displayName)}<br />{item.email}</>, item.role, status(item.status)],
  },
  providers: {
    title: 'Providers', description: 'Review provider profiles and public catalog restrictions.',
    fields: [['q', 'Business name or city'], ['status', 'Profile status', options(['ACTIVE', 'INACTIVE'])], ['restricted', 'Restriction', [['false', 'Unrestricted'], ['true', 'Restricted']]],
      ['visible', 'Public visibility', [['true', 'Visible'], ['false', 'Hidden']]]],
    sorts: [['createdAt', 'Profile creation date'], ['name', 'Business name']],
    columns: ['Business', 'Profile status', 'Visibility'],
    row: item => [item.id, <>{detailLink(item.id, item.businessName)}<br />{item.city}</>, status(item.status), status(item.restricted ? 'RESTRICTED' : item.publiclyVisible ? 'PUBLIC' : 'HIDDEN')],
  },
  services: {
    title: 'Services', description: 'Monitor service listings across providers. Provider and category links can open a filtered list.',
    fields: [['q', 'Service or business name'], ['categoryId', 'Category ID'], ['providerId', 'Provider ID'], ['status', 'Service status', options(['ACTIVE', 'INACTIVE', 'ARCHIVED'])]],
    sorts: [['createdAt', 'Creation date'], ['name', 'Service name'], ['price', 'Price']],
    columns: ['Service', 'Provider', 'Status'],
    row: item => [item.id, <>{detailLink(item.id, item.name)}<br />{item.categoryName}</>, detailLink(`/admin/providers/${item.providerId}`, item.businessName), status(item.status)],
  },
  bookings: {
    endpoint: 'bookings/monitor', title: 'Appointments', description: 'Monitor appointment snapshots and booking history. The “Before” date is excluded. Both date filters use UTC.',
    fields: [['reference', 'Booking reference'], ['providerId', 'Provider ID'], ['serviceId', 'Service ID'], ['status', 'Booking status', options(statuses)], ['from', 'From date (UTC)', 'date'], ['to', 'Before date (UTC)', 'date']],
    sorts: [['startsAt', 'Appointment start'], ['createdAt', 'Booking creation'], ['updatedAt', 'Last update']],
    columns: ['Appointment', 'Starts (provider time)', 'Status'],
    row: item => [item.id, <>{detailLink(item.id, item.serviceName)}<br />{item.businessName}</>, instant(item.startsAt, item.timeZone || 'UTC'), status(item.status)],
  },
}

export function DirectoryFilters({ fields, sorts, values, onApply }) {
  function apply(event) {
    event.preventDefault()
    onApply(Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]).filter(([, value]) => value)))
  }
  return <form className={panel} onSubmit={apply}>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map(([name, label, kind]) => Array.isArray(kind)
        ? <Select name={name} label={label} key={name} defaultValue={values.get(name) || ''}><option value="">All</option>{kind.map(([value, text]) => <option value={value} key={value}>{text}</option>)}</Select>
        : <Input key={name} label={label} name={name} type={kind || 'text'} maxLength={name === 'q' ? 100 : 36} defaultValue={values.get(name) || ''} />)}
      {sorts && <>
        <Select name="sort" label="Sort by" defaultValue={values.get('sort') || sorts[0][0]}>{sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>
        <Select name="direction" label="Order" defaultValue={values.get('direction') || 'desc'}><option value="desc">Descending</option><option value="asc">Ascending</option></Select>
      </>}
    </div>
    <div className="flex flex-wrap gap-2"><Button type="submit">Apply filters</Button><Button variant="outline" onClick={event => { event.currentTarget.form.reset(); onApply({}) }}>Clear filters</Button></div>
  </form>
}

export function DirectoryPageControls({ data, values, update }) {
  const navigate = page => update({ ...Object.fromEntries(values), page }, { preventScrollReset: true })
  return <nav aria-label="Result pages" className="flex flex-wrap items-center gap-3">
    <span role="status" className="type-secondary">{data.totalItems} results · Page {data.page + 1} of {data.totalPages || 1}</span>
    <Button variant="outline" disabled={data.page === 0} onClick={() => navigate(data.page - 1)}>Previous</Button>
    <Button variant="outline" disabled={data.page + 1 >= data.totalPages} onClick={() => navigate(data.page + 1)}>Next</Button>
  </nav>
}

export function DirectoryPage({ resource }) {
  const config = paths[resource]
  const [values, setValues] = useSearchParams()
  const query = Object.fromEntries([...config.fields.map(([name,, type]) => [name, type === 'date' && values.get(name) ? `${values.get(name)}T00:00:00Z` : values.get(name)]),
    ...['page', 'sort', 'direction'].map(name => [name, values.get(name)])].filter(([, value]) => value))
  const state = useAdminResource(config.endpoint || resource, query)
  return <section className="space-y-5">
    <Heading title={config.title} description={config.description} />
    <DirectoryFilters key={JSON.stringify([...values].filter(([key]) => key !== 'page'))} fields={config.fields} sorts={config.sorts} values={values} onApply={setValues} />
    <AdminResource state={state} label={config.title.toLowerCase()}>{data => <>
      <DataTable label={config.title} columns={config.columns} rows={data.items.map(config.row)} />
      <DirectoryPageControls data={data} values={values} update={setValues} />
    </>}</AdminResource>
  </section>
}

function StatusEditor({ action, description, build, current, onRecord }) {
  const [open, setOpen] = useState(false)
  const write = useAdminMutation(onRecord)
  async function submit(event) {
    event.preventDefault()
    const field = event.currentTarget.elements.namedItem('reason')
    const reason = field.value.trim()
    if (!reason) {
      field.setCustomValidity('Enter a reason for this change.')
      field.reportValidity()
      return
    }
    setOpen(false)
    await write.run(build(reason))
  }
  return <div className={panel}>
    <MutationFeedback write={write} />
    <Button variant={current ? 'outline' : 'destructive'} disabled={write.busy || write.blocked} onClick={() => setOpen(true)}>{action}</Button>
    <Dialog open={open} onOpenChange={setOpen} title={`${action}?`} description={description}>
      {open && <form className="space-y-4" onSubmit={submit}>
        <Textarea name="reason" label="Administrative reason" required maxLength={300} helperText="Use an operational reason without private information."
          onChange={event => event.currentTarget.setCustomValidity('')} />
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Go back</Button><Button type="submit" variant={current ? 'primary' : 'destructive'}>Confirm change</Button></div>
      </form>}
    </Dialog>
  </div>
}

function UserRecord({ initial }) {
  const [user, setUser] = useState(initial)
  const disabled = user.status === 'DISABLED'
  return <>
    <Details rows={[[ 'Name', user.displayName], ['Email', user.email], ['User ID', user.id], ['Role', user.role], ['Account status', status(user.status)],
      ['Registered', instant(user.createdAt)], ['Last updated', instant(user.updatedAt)]]} />
    {user.role === 'ADMIN' ? <p className="type-secondary">Administrator access is managed by the database operator.</p>
      : <StatusEditor current={disabled} action={disabled ? 'Enable account' : 'Disable account'} onRecord={setUser}
        description={disabled ? 'The user will need to sign in again.' : 'This revokes the account’s active sessions and prevents sign-in.'}
        build={reason => ({ method: 'patch', path: `users/${user.id}/status`, read: `users/${user.id}`,
          body: { status: disabled ? 'ACTIVE' : 'DISABLED', reason }, success: disabled ? 'Account enabled.' : 'Account disabled.' })} />}
  </>
}

function ProviderRecord({ initial }) {
  const [record, setRecord] = useState(initial)
  const item = record.profile
  return <>
    <Details rows={[[ 'Business', item.businessName], ['Description', item.description], ['City', item.city], ['Service area', item.serviceLocation],
      ['Profile status', status(item.status)], ['Account status', status(item.accountStatus)], ['Restriction', status(item.restricted ? 'RESTRICTED' : 'UNRESTRICTED')],
      ['Account', detailLink(`/admin/users/${item.userId}`, item.userId)], ['Profile ID', item.id], ['Created', instant(item.createdAt)],
      ['Services', record.services], ['Active service records', record.activeServices], ['Appointments', record.appointments], ['Completed appointments', record.completedAppointments]]} />
    <div className="flex flex-wrap gap-4">
      {detailLink(`/admin/services?providerId=${item.id}`, 'View provider services')}
      {detailLink(`/admin/bookings?providerId=${item.id}`, 'View provider appointments')}
      {item.publiclyVisible && detailLink(`/providers/${item.id}`, 'Open public profile')}
    </div>
    <StatusEditor current={item.restricted} action={item.restricted ? 'Remove restriction' : 'Restrict public visibility'} onRecord={setRecord}
      description={item.restricted ? 'The profile and eligible services can return to the catalog if the normal visibility requirements are met.' : 'Hides the profile and services and prevents new bookings. Existing appointments remain available to their owners.'}
      build={reason => ({ method: 'patch', path: `providers/${item.id}/restriction`, read: `providers/${item.id}`,
        body: { restricted: !item.restricted, reason }, success: item.restricted ? 'Restriction removed.' : 'Public visibility restricted.' })} />
  </>
}

function ServiceRecord({ item }) {
  return <><Details rows={[[ 'Service', item.name], ['Description', item.description], ['Service ID', item.id],
    ['Provider', detailLink(`/admin/providers/${item.providerId}`, item.businessName)], ['Category', item.categoryName], ['Status', status(item.status)],
    ['Public visibility', item.publiclyVisible ? 'Visible' : 'Hidden'], ['Price', money(item.price, item.currency)],
    ['Duration', `${item.durationMinutes} minutes`], ['Delivery', item.deliveryMode.replaceAll('_', ' ')], ['Created', instant(item.createdAt)]]} />
    {item.publiclyVisible && detailLink(`/services/${item.id}`, 'Open public service')}
    {detailLink(`/admin/bookings?serviceId=${item.id}`, 'View service appointments')}
  </>
}

function BookingRecord({ data }) {
  const { booking: item, events } = data
  const zone = item.timeZone || 'UTC'
  return <>
    <Details rows={[[ 'Booking reference', item.id], ['Status', status(item.status)], ['Customer account', detailLink(`/admin/users/${item.customerId}`, item.customerId)],
      ['Provider', detailLink(`/admin/providers/${item.providerId}`, item.businessName)], ['Service at booking', item.serviceName],
      ['Current service record', detailLink(`/admin/services/${item.serviceId}`, item.serviceId)], ['Start (current provider time zone)', instant(item.startsAt, zone)],
      ['End (current provider time zone)', instant(item.endsAt, zone)], ['Booked price', money(item.price, item.currency)],
      ['Booked duration', `${item.durationMinutes} minutes`], ['Booked delivery', item.deliveryMode.replaceAll('_', ' ')], ['Created (UTC)', instant(item.createdAt)]]} />
    <h2 className="type-section">Booking lifecycle</h2>
    <p className="type-secondary">Up to 100 latest events. Appointments are read-only in this workspace.</p>
    <DataTable label="Booking events" columns={['Event and actor', 'Status change', 'Recorded (UTC)']}
      rows={events.map(event => [event.id, `${event.eventType.replaceAll('_', ' ')} · ${event.actorRole}`,
        `${event.previousStatus ? `${event.previousStatus} → ` : ''}${event.newStatus}`, instant(event.occurredAt)])} />
  </>
}

const detail = {
  users: ['User details', initial => <UserRecord key={initial.id} initial={initial} />],
  providers: ['Provider details', initial => <ProviderRecord key={initial.profile.id} initial={initial} />],
  services: ['Service details', item => <ServiceRecord item={item} />],
  bookings: ['Appointment details', data => <BookingRecord data={data} />],
}

export function DirectoryDetail({ resource }) {
  const { id } = useParams()
  const valid = isResourceId(id)
  const state = useAdminResource(valid ? `${resource}/${id}` : null)
  const [title, render] = detail[resource]
  return <section className="space-y-5"><Heading title={title} parent={[`/admin/${resource}`, paths[resource].title]} />
    {valid ? <AdminResource state={state} label={title.toLowerCase()}>{render}</AdminResource>
      : <Alert variant="error">This record identifier is invalid.</Alert>}
  </section>
}

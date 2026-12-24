import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Badge, Button, Dialog, Input, Select, Textarea } from '@/components/ui'
import { appointmentLink, statusLabel } from '@/features/customer/CustomerAppointmentList'
import { formatDuration, formatPrice } from '@/features/services/servicePresentation'
import { loadCategories } from '@/features/services/servicesApi'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import { loadOwnedService, loadProviderPage, owned } from './providerApi'
import { Notice, Pager, ProviderReady, Resource, panel, useProvider, useProviderWrite, useUnsavedWarning } from './ProviderWorkspace'

const deliveryNames = { ON_SITE: 'At the customer address', AT_PROVIDER: 'At your location', ONLINE: 'Online' }
const badge = { ACTIVE: 'success', INACTIVE: 'neutral', ARCHIVED: 'warning' }

function ServiceList({ providerId }) {
  const { user } = useProvider()
  const [page, setPage] = useState(0)
  const [order, setOrder] = useState('createdAt:desc')
  const [sort, direction] = order.split(':')
  const resource = useDiscoveryResource(JSON.stringify([user.id, providerId, 'services', { page, size: 10, sort, direction }]), loadProviderPage)
  return <section className="space-y-5">
    <header className="flex flex-wrap justify-between gap-3"><h1 className="type-page">My services</h1><Link className={appointmentLink} to="/provider/services/new">Add service</Link></header>
    <div className="max-w-xs"><Select label="Sort services" value={order} onChange={event => { setOrder(event.target.value); setPage(0) }}><option value="createdAt:desc">Newest first</option><option value="name:asc">Name A–Z</option><option value="price:asc">Lowest price first</option><option value="price:desc">Highest price first</option></Select></div>
    <Resource resource={resource} label="services">{data => <>
      <p className="type-secondary" role="status">{data.totalItems} total services</p>
      {data.items.length ? <ul className="divide-y divide-line rounded-panel border border-line bg-surface">{data.items.map(service => <li key={service.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0"><p className="font-semibold">{service.name}</p><p className="type-secondary">{formatPrice(service.price, service.currency)} · {formatDuration(service.durationMinutes)} · {deliveryNames[service.deliveryMode]}</p></div>
        <div className="flex flex-wrap items-center gap-3"><Badge variant={badge[service.status]}>{statusLabel(service.status)}</Badge><Link className={appointmentLink} to={`/provider/services/${service.id}`} aria-label={`View service ${service.name}`}>View service</Link></div>
      </li>)}</ul> : <p className={panel}>{page ? 'There are no services on this page.' : 'No services yet. Add your first service to get started.'}</p>}
      <Pager {...{ data, page }} onPage={setPage} />
    </>}</Resource>
  </section>
}

export default function ProviderServicesPage() {
  return <ProviderReady>{profile => <ServiceList providerId={profile.id} />}</ProviderReady>
}

function ServiceEditor({ userId, initial }) {
  const navigate = useNavigate()
  const [record, setRecord] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [mode, setMode] = useState(initial?.deliveryMode || 'AT_PROVIDER')
  const [confirm, setConfirm] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const categories = useDiscoveryResource(userId, loadCategories)
  const write = useProviderWrite()
  useUnsavedWarning(dirty)
  const archived = record?.status === 'ARCHIVED'
  const mutable = !archived && !uncertain

  function submit(event) {
    event.preventDefault()
    if (!mutable) return
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, value.trim()]))
    if (!fields.name || !fields.description || !/^\d{1,10}(?:\.\d{1,2})?$/.test(fields.price) || Number(fields.price) <= 0 ||
        !/^[A-Z]{3}$/.test(fields.currency) || (fields.deliveryMode !== 'ONLINE' && !fields.serviceLocation)) {
      write.setNotice({ variant: 'error', text: 'Check the name, description, positive price with up to two decimals, three-letter currency and in-person location.' })
      return
    }
    const body = { ...fields, price: Number(fields.price), durationMinutes: Number(fields.durationMinutes), serviceLocation: fields.serviceLocation || null }
    void write.run(async () => {
      const saved = await owned(record ? 'put' : 'post', record ? `services/${record.id}` : 'services', userId, { body, signal: AbortSignal.timeout(20000) })
      setDirty(false)
      if (initial) setRecord(saved)
      else navigate(`/provider/services/${saved.id}`, { replace: true })
    }, record ? 'Service saved.' : 'Service created as inactive.', error => {
      if (!error.status || error.status >= 500) setUncertain(true)
    })
  }

  function changeStatus() {
    const action = confirm
    setConfirm('')
    void write.run(async () => {
      const path = `services/${record.id}`
      if (action === 'ARCHIVED') {
        await owned('delete', path, userId, { signal: AbortSignal.timeout(20000) })
        setRecord(await owned('get', path, userId))
      } else setRecord(await owned('patch', `${path}/status`, userId, { body: { status: action }, signal: AbortSignal.timeout(20000) }))
    }, 'Service status updated.', error => {
      if (!error.status || error.status >= 500 || error.code === 'SERVICE_ARCHIVED') setUncertain(true)
    })
  }

  return <section className="space-y-5">
    <Link className={appointmentLink} to="/provider/services">Back to my services</Link>
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="type-page">{record?.name || 'Add service'}</h1>{record && <Badge variant={badge[record.status]}>{statusLabel(record.status)}</Badge>}</header>
    <Notice notice={write.notice} />
    {uncertain && <p className="type-secondary">Return to your services and open the current record before making another change.</p>}
    {archived && <p className="type-secondary">Archived services are read-only. Historical bookings retain their saved service information.</p>}
    <Resource resource={categories} label="categories">{items => <form className={panel} onSubmit={submit} onChange={() => setDirty(true)} aria-label="Service information">
      <fieldset disabled={!mutable || write.busy} className="min-w-0 space-y-4">
        <Input name="name" label="Service name" required maxLength={150} defaultValue={record?.name || ''} />
        <Textarea name="description" label="Service description" required maxLength={2000} defaultValue={record?.description || ''} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Category" name="categoryId" required defaultValue={record?.categoryId || ''}><option value="">Choose a category</option>{record && !items.some(item => item.id === record.categoryId) && <option value={record.categoryId} disabled>Unavailable category</option>}{items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
          <Select label="Delivery mode" name="deliveryMode" value={mode} onChange={event => setMode(event.target.value)}>{Object.entries(deliveryNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>
          <Input label="Price" name="price" inputMode="decimal" required defaultValue={record?.price ?? ''} />
          <Input label="Currency (ISO code)" name="currency" required maxLength={3} defaultValue={record?.currency || 'LKR'} />
          <Input label="Duration (minutes)" name="durationMinutes" type="number" required min={1} max={1440} defaultValue={record?.durationMinutes || 60} />
          <Input label="Service location or area" name="serviceLocation" required={mode !== 'ONLINE'} maxLength={200} defaultValue={record?.serviceLocation || ''} />
        </div>
      </fieldset>
      {mutable && <Button type="submit" loading={write.busy}>{record ? 'Save service' : 'Create service'}</Button>}
    </form>}</Resource>
    {record && mutable && <div className="flex flex-wrap gap-3">
      <Button variant="outline" disabled={write.busy || dirty} onClick={() => setConfirm(record.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE')}>{record.status === 'ACTIVE' ? 'Deactivate service' : 'Activate service'}</Button>
      <Button variant="destructive" disabled={write.busy || dirty} onClick={() => setConfirm('ARCHIVED')}>Archive service</Button>
      {dirty && <p className="type-secondary">Save edits before changing service status.</p>}
    </div>}
    <Dialog open={Boolean(confirm)} onOpenChange={open => { if (!open) setConfirm('') }} title={confirm === 'ARCHIVED' ? 'Archive service?' : 'Change service status?'} footer={<><Button variant="outline" onClick={() => setConfirm('')}>Go back</Button><Button variant={confirm === 'ARCHIVED' ? 'destructive' : 'primary'} onClick={changeStatus}>Confirm {confirm === 'ARCHIVED' ? 'archive' : 'status change'}</Button></>}>
      <p>{record?.name}</p><p className="type-secondary">{confirm === 'ARCHIVED' ? 'Archiving is permanent and removes the service from public discovery. Existing bookings remain in the system.' : `Set this service to ${statusLabel(confirm).toLowerCase()}. Existing bookings remain in the system.`}</p>
    </Dialog>
  </section>
}

function EditService({ providerId }) {
  const { user } = useProvider()
  const { serviceId } = useParams()
  const key = JSON.stringify([user.id, providerId, serviceId])
  const resource = useDiscoveryResource(key, loadOwnedService)
  return <Resource resource={resource} label="service">{service => <ServiceEditor key={key} userId={user.id} initial={service} />}</Resource>
}

export function ProviderServicePage({ create = false }) {
  const { user } = useProvider()
  return <ProviderReady>{profile => create ? <ServiceEditor key={user.id} userId={user.id} /> : <EditService providerId={profile.id} />}</ProviderReady>
}

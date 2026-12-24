import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router'
import { api } from '@/features/auth/authSession'
import RequireRole from '@/routes/RequireRole'
import AdminWorkspace from './AdminWorkspace'
import { DirectoryDetail, DirectoryPage } from './AdminDirectoryPages'
import AdminCategoriesPage from './AdminCategoriesPage'
import { AdminAnalyticsPage, AdminDashboardPage } from './AdminReportingPages'

const { auth } = vi.hoisted(() => ({ auth: { current: null } }))
vi.mock('@/features/auth/AuthContext', () => ({ useAuth: () => auth.current }))
vi.mock('@/features/auth/authSession', () => ({ api: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), put: vi.fn() } }))

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const admin = { id: id(1), displayName: 'Admin fixture' }
const customer = { id: id(2), displayName: 'Fixture customer', email: 'fixture@example.test', role: 'CUSTOMER', status: 'ACTIVE' }
const category = { id: id(3), name: 'Cleaning', slug: 'cleaning', description: 'Cleaning services', active: true }
const provider = { id: id(4), userId: id(5), businessName: 'Fixture business', status: 'ACTIVE', accountStatus: 'ACTIVE', restricted: false, publiclyVisible: true }
const service = { id: id(6), name: 'Fixture service', categoryName: category.name, providerId: provider.id, businessName: provider.businessName,
  durationMinutes: 60, price: 321.50, currency: 'LKR', deliveryMode: 'AT_PROVIDER', status: 'ACTIVE', publiclyVisible: true }
const booking = { id: id(7), customerId: customer.id, providerId: provider.id, serviceId: service.id, status: 'COMPLETED',
  businessName: provider.businessName, serviceName: 'Historical service', startsAt: '2032-01-01T10:00:00Z',
  endsAt: '2032-01-01T11:00:00Z', price: 321.50, currency: 'LKR', durationMinutes: 60, deliveryMode: 'AT_PROVIDER' }
const providerDetail = { profile: provider, services: 30, activeServices: 26, appointments: 70, completedAppointments: 24 }
const date = '2032-01-01'
const list = (items, page = 0, totalPages = 1) => ({ items, page, totalPages, totalItems: items.length })
const account = (current, role = 'ADMIN') => ({ status: 'authenticated', user: current, role })

let readUser, dialogMethods

beforeEach(() => {
  vi.resetAllMocks()
  auth.current = account(admin)
  readUser = customer
  dialogMethods = [HTMLDialogElement.prototype.showModal, HTMLDialogElement.prototype.close]
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
  api.get.mockImplementation(async (path, { query } = {}) => {
    switch (path) {
      case 'admin/dashboard': return { users: 248, customers: 140, providers: 107, activeUsers: 200, activeProfiles: 40,
        services: 200, activeServices: 160, categories: 7, appointments: 128, pending: 6, confirmed: 19,
        completed: 100, cancelled: 3, activity: [{ id: 8, actorId: admin.id, action: 'CHANGE_STATUS', targetType: 'USER',
          targetId: customer.id, beforeStatus: 'ACTIVE', afterStatus: 'DISABLED' }] }
      case 'admin/users': return list(query?.page ? [] : [customer], Number(query?.page || 0), 2)
      case `admin/users/${customer.id}`: return readUser
      case 'admin/providers': return list([provider])
      case `admin/providers/${provider.id}`: return providerDetail
      case 'admin/services': return list([service])
      case `admin/services/${service.id}`: return service
      case 'admin/bookings/monitor': return list([booking])
      case `admin/bookings/${booking.id}`: return { booking, events: [{ id: 12, eventType: 'STATUS_CHANGED', actorRole: 'PROVIDER', previousStatus: 'CONFIRMED', newStatus: 'COMPLETED' }] }
      case 'admin/categories': return list([category])
      case 'admin/analytics': return { from: date, to: date, roles: [{ label: 'CUSTOMER', count: 140 }],
        categories: [], serviceStatuses: [], bookingStatuses: [], trends: [{ day: date, registrations: 7, providers: 3, appointments: 5 }],
        completedValues: [{ currency: 'LKR', count: 1, bookingValue: 321.5 }] }
      default: throw new Error('Unexpected request')
    }
  })
})

afterEach(() => {
  cleanup()
  ;[HTMLDialogElement.prototype.showModal, HTMLDialogElement.prototype.close] = dialogMethods
})

function mount(path) {
  const view = () => <MemoryRouter initialEntries={[`/admin/${path}`]}><Routes>
    <Route path="/403" element={<h1>Forbidden</h1>} />
    <Route path="/login" element={<h1>Sign in</h1>} />
    <Route element={<RequireRole role="ADMIN" />}><Route path="/admin" element={<AdminWorkspace />}>
      <Route path="dashboard" element={<AdminDashboardPage />} />
      <Route path="categories" element={<AdminCategoriesPage />} />
      <Route path="analytics" element={<AdminAnalyticsPage />} />
      {['users', 'providers', 'services', 'bookings'].map(resource => <Route key={resource} path={resource}>
        <Route index element={<DirectoryPage resource={resource} />} />
        <Route path=":id" element={<DirectoryDetail resource={resource} />} />
      </Route>)}
    </Route></Route>
  </Routes></MemoryRouter>
  const result = render(view())
  return () => result.rerender(view())
}

it.each(['CUSTOMER', 'PROVIDER'])('keeps %s outside administrator routes and data', async role => {
  auth.current = account(customer, role)
  mount('dashboard')
  expect(await screen.findByRole('heading', { name: 'Forbidden' })).toBeTruthy()
  expect(api.get).not.toHaveBeenCalled()
})

it('requires a session before requesting an administrator route', async () => {
  auth.current = { status: 'anonymous' }
  mount('users')
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy()
  expect(api.get).not.toHaveBeenCalled()
})

it('renders server totals and a separate administrative audit view', async () => {
  mount('dashboard')
  expect(await screen.findByRole('link', { name: '248 Registered users' })).toBeTruthy()
  expect(screen.getByRole('table', { name: 'Administrative actions' })).toBeTruthy()
  expect(screen.getByText(/ACTIVE → DISABLED/)).toBeTruthy()
})

it('sends directory search and sort to the server and paginates to a labeled empty state', async () => {
  mount('users')
  expect(await screen.findByRole('link', { name: customer.displayName })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Name or email'), { target: { value: 'fixture' } })
  fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'CUSTOMER' } })
  fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }))
  await screen.findByRole('link', { name: customer.displayName })
  expect(api.get).toHaveBeenLastCalledWith('admin/users', expect.objectContaining({
    expectedUserId: admin.id, query: { q: 'fixture', role: 'CUSTOMER', sort: 'createdAt', direction: 'desc' },
  }))
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(await screen.findByText('No users found.')).toBeTruthy()
  expect(screen.getByText('0 results · Page 2 of 2')).toBeTruthy()
})

async function openChange(name, reason = 'Policy test') {
  fireEvent.click(await screen.findByRole('button', { name }))
  const dialog = screen.getByRole('dialog', { name: `${name}?` })
  expect(api.patch).not.toHaveBeenCalled()
  fireEvent.change(within(dialog).getByLabelText(/Administrative reason/), { target: { value: reason } })
  return within(dialog).getByRole('button', { name: 'Confirm change' })
}

it('requires an explicit account status confirmation and prevents duplicate submissions', async () => {
  let finish
  api.patch.mockImplementation(() => new Promise(resolve => { finish = resolve }))
  mount(`users/${customer.id}`)
  const confirm = await openChange('Disable account')
  fireEvent.click(confirm)
  fireEvent.click(confirm)
  expect(api.patch).toHaveBeenCalledExactlyOnceWith(`admin/users/${customer.id}/status`, expect.objectContaining({
    body: { status: 'DISABLED', reason: 'Policy test' }, expectedUserId: admin.id,
  }))
  finish({ ...customer, status: 'DISABLED' })
  expect(await screen.findByText('Account disabled.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Enable account' })).toBeTruthy()
})

it('uses authorized reads to reconcile interrupted writes and blocks until a read succeeds', async () => {
  mount(`users/${customer.id}`)
  api.patch.mockRejectedValueOnce(new Error('Interrupted'))
  let confirm = await openChange('Disable account')
  api.get.mockRejectedValueOnce({ status: 401 })
  fireEvent.click(confirm)
  expect(await screen.findByText(/server state could not be checked/)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Disable account' }).disabled).toBe(true)
  readUser = { ...customer, status: 'DISABLED' }
  fireEvent.click(screen.getByRole('button', { name: 'Check server record' }))
  await screen.findByText(/Review the current server record/)
  expect(screen.getByRole('button', { name: 'Enable account' })).toBeTruthy()
  expect(api.patch).toHaveBeenCalledTimes(1)
})

it('shows server refusal without displaying a successful provider restriction', async () => {
  mount(`providers/${provider.id}`)
  api.patch.mockRejectedValueOnce({ status: 403 })
  fireEvent.click(await openChange('Restrict public visibility'))
  expect(await screen.findByText(/server rejected the change/)).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Open public profile' })).toBeTruthy()
})

it('confirms category visibility changes through the existing category API', async () => {
  api.patch.mockResolvedValue({ ...category, active: false })
  mount('categories')
  fireEvent.click(await screen.findByRole('button', { name: 'Hide Cleaning' }))
  expect(api.patch).not.toHaveBeenCalled()
  const dialog = screen.getByRole('dialog', { name: 'Hide category?' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm visibility' }))
  expect(await screen.findByText('Category visibility saved.')).toBeTruthy()
  expect(api.patch).toHaveBeenCalledExactlyOnceWith(`admin/categories/${category.id}/status`, expect.objectContaining({ body: { active: false } }))
})

it('creates a category and reports the explicit server result', async () => {
  api.post.mockResolvedValue(category)
  mount('categories')
  fireEvent.click(screen.getByRole('button', { name: 'Add category' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Create category' }))
  for (const [label, value] of [['Category name', category.name], ['Category slug', category.slug], ['Category description', category.description]]) {
    fireEvent.change(dialog.getByLabelText(new RegExp(label)), { target: { value } })
  }
  fireEvent.click(dialog.getByRole('button', { name: 'Save category' }))
  expect(await dialog.findByText('Category saved.')).toBeTruthy()
  expect(api.post).toHaveBeenCalledExactlyOnceWith('admin/categories', expect.objectContaining({ body: {
    name: category.name, slug: category.slug, description: category.description,
  } }))
})

it('shows service ownership and public visibility', async () => {
  mount(`services/${service.id}`)
  expect(await screen.findByRole('link', { name: provider.businessName })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Open public service' }).getAttribute('href')).toBe(`/services/${service.id}`)
})

it('shows a read-only historical booking and its events', async () => {
  mount(`bookings/${booking.id}`)
  expect(await screen.findByText(booking.serviceName)).toBeTruthy()
  expect(screen.getByRole('table', { name: 'Booking events' })).toBeTruthy()
  expect(screen.getByText('CONFIRMED → COMPLETED')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /cancel|complete|reschedule/i })).toBeNull()
})

it('renders accessible aggregates, daily trends and currency-separated booking values', async () => {
  mount('analytics')
  expect(await screen.findByRole('heading', { name: 'Users by role' })).toBeTruthy()
  expect(within(screen.getByRole('table', { name: 'Daily activity' })).getByText(date)).toBeTruthy()
  expect(within(screen.getByRole('table', { name: 'Completed booking values' })).getByText(/321.5 LKR/)).toBeTruthy()
})

it('drops account-specific results, shows loading and allows retry after an error', async () => {
  const rerender = mount(`users/${customer.id}`)
  await screen.findByText(customer.email)
  const next = { id: id(9), displayName: 'Other admin' }
  auth.current = account(next)
  api.get.mockRejectedValueOnce({ status: 502 })
  rerender()
  expect(screen.queryByText(customer.email)).toBeNull()
  await screen.findByText('Loading user details')
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  await screen.findByText(customer.email)
  expect(api.get).toHaveBeenLastCalledWith(`admin/users/${customer.id}`, expect.objectContaining({ expectedUserId: next.id }))
})

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router'
import { api } from '@/features/auth/authSession'
import RequireRole from '@/routes/RequireRole'
import CustomerDashboardPage from './CustomerDashboardPage'
import CustomerAppointmentsPage from './CustomerAppointmentsPage'
import CustomerAppointmentDetails from './CustomerAppointmentDetails'
import CustomerAccountPage from './CustomerAccountPage'

const { identity } = vi.hoisted(() => ({ identity: { current: null } }))
vi.mock('@/features/auth/AuthContext', () => ({ useAuth: () => identity.current }))
vi.mock('@/features/auth/authSession', () => ({ api: { get: vi.fn(), patch: vi.fn() } }))

const uuid = number => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`
const customer = { id: uuid(1), displayName: 'Taylor Customer', email: 'customer@example.test' }
const booking = {
  id: uuid(2), customerId: customer.id, providerId: uuid(3), serviceId: uuid(4), serviceName: 'Snapshot cleaning',
  startsAt: '2032-03-02T10:00:00Z', endsAt: '2032-03-02T11:00:00Z', status: 'CONFIRMED',
  createdAt: '2032-02-28T12:00:00Z', updatedAt: '2032-02-28T12:10:00Z', durationMinutes: 60, price: 30,
  currency: 'USD', deliveryMode: 'ON_SITE', serviceLocation: 'Test vicinity', customerAddress: 'Private fixture address',
}
const detailRoute = `/customer/bookings/${booking.id}`
const detailPath = `customer/bookings/${booking.id}`
const service = { id: booking.serviceId, providerId: booking.providerId, name: 'Current cleaning', providerName: 'Fixture provider', categoryName: 'Cleaning', description: 'Cleaning', durationMinutes: 60, price: 45, currency: 'USD', deliveryMode: 'ON_SITE', serviceLocation: 'Test vicinity' }
const mockedError = (status, code) => Object.assign(new Error('Fixture request failed'), { status, code })
let record
let available
let list

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2032-03-01T09:00:00Z'))
  identity.current = { status: 'authenticated', role: 'CUSTOMER', user: customer }
  record = booking
  available = true
  list = { items: [booking], totalItems: 24, totalPages: 3 }
  api.get.mockImplementation(async (path, { query, expectedUserId } = {}) => {
    if (path === 'customer/bookings') return { ...list, page: query.page || 0 }
    if (path === detailPath) {
      if (!record || expectedUserId !== record.customerId) throw mockedError(404)
      return { booking: record, events: [] }
    }
    if (path.startsWith('providers/')) return { id: booking.providerId, businessName: service.providerName, city: 'Fixture city', serviceLocation: 'Test vicinity' }
    if (path.endsWith('/availability')) {
      const { from, to } = query
      return { serviceId: service.id, timeZone: 'UTC', durationMinutes: 60, intervalMinutes: 15, from, to,
        slots: available ? [{ startsAt: `${from}T12:00:00Z`, endsAt: `${from}T13:00:00Z` }] : [] }
    }
    if (path.startsWith('services/')) return service
    throw mockedError(404)
  })
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete HTMLDialogElement.prototype.showModal
  delete HTMLDialogElement.prototype.close
})

function mount(path = detailRoute) {
  const view = () => (
    <MemoryRouter initialEntries={[path]}><Routes>
      <Route path="/login" element={<h1>Login required</h1>} />
      <Route path="/403" element={<h1>Access denied</h1>} />
      <Route element={<RequireRole role="CUSTOMER" />}>
        <Route path="/customer/dashboard" element={<CustomerDashboardPage />} />
        <Route path="/customer/account" element={<CustomerAccountPage />} />
        <Route path="/customer/bookings" element={<CustomerAppointmentsPage />} />
        <Route path="/customer/bookings/:bookingId" element={<CustomerAppointmentDetails />} />
      </Route>
    </Routes></MemoryRouter>
  )
  const result = render(view())
  return () => result.rerender(view())
}

async function openCancellation() {
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel appointment' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Cancel appointment?' }))
  fireEvent.change(dialog.getByLabelText(/Cancellation reason/), { target: { value: 'Fixture reason' } })
  return dialog.getByRole('button', { name: 'Confirm cancellation' })
}

async function openReschedule() {
  fireEvent.click(await screen.findByRole('button', { name: 'Reschedule' }))
  const slots = within(await screen.findByRole('group', { name: 'Available time slots' }))
  fireEvent.click(slots.getAllByRole('button')[0])
  fireEvent.click(screen.getByRole('button', { name: 'Review replacement time' }))
  return within(screen.getByRole('dialog', { name: 'Confirm replacement time' }))
}

it('uses authoritative overview counts, shows the next booking, and handles an empty account', async () => {
  mount('/customer/dashboard')
  expect(await screen.findByRole('heading', { name: /Welcome, Taylor/ })).toBeTruthy()
  expect(await screen.findByRole('link', { name: '24 Upcoming' })).toBeTruthy()
  expect(screen.getAllByText(booking.serviceName)).toHaveLength(2)
  expect(api.get).toHaveBeenCalledWith('customer/bookings', expect.objectContaining({ query: { status: 'COMPLETED', size: 1 } }))
  cleanup()
  list = { items: [], totalItems: 0, totalPages: 0 }
  mount('/customer/dashboard')
  expect(await screen.findByRole('link', { name: '0 Upcoming' })).toBeTruthy()
  expect(screen.getAllByText('No appointments found')).toHaveLength(2)
})

it('sends owner-scoped server filters and pagination', async () => {
  mount('/customer/bookings?view=upcoming')
  await screen.findByText(booking.serviceName)
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'CONFIRMED' } })
  fireEvent.change(screen.getByLabelText('Through date (UTC)'), { target: { value: '2032-03-02' } })
  fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }))
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Appointment results' }))
  await screen.findByText('24 appointments · Page 1 of 3')
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  await screen.findByText('24 appointments · Page 2 of 3')
  expect(api.get).toHaveBeenCalledWith('customer/bookings', expect.objectContaining({ expectedUserId: customer.id,
    query: expect.objectContaining({ upcoming: true, status: 'CONFIRMED', to: '2032-03-03T00:00:00Z', page: 1 }) }))
})

it('restricts the workspace to customers and shows read-only account data', async () => {
  identity.current = { ...identity.current, role: 'PROVIDER' }
  mount('/customer/account')
  expect(await screen.findByText('Access denied')).toBeTruthy()
  expect(api.get).not.toHaveBeenCalled()
  cleanup()
  identity.current = { ...identity.current, role: 'CUSTOMER' }
  mount('/customer/account')
  expect(screen.getByText(customer.email)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /save/i })).toBeNull()
})

it('clears private details immediately when the authenticated account changes', async () => {
  const rerender = mount()
  expect(await screen.findByText(booking.customerAddress)).toBeTruthy()
  identity.current = { ...identity.current, user: { ...customer, id: uuid(9) } }
  rerender()
  expect(screen.queryByText(booking.customerAddress)).toBeNull()
  expect(await screen.findByText('Appointment not found')).toBeTruthy()
})

it('requires cancellation confirmation and prevents duplicate writes', async () => {
  api.patch.mockResolvedValue({ booking: { ...booking, status: 'CANCELLED' }, events: [] })
  mount()
  const confirm = await openCancellation()
  expect(api.patch).not.toHaveBeenCalled()
  fireEvent.submit(confirm.closest('form'))
  fireEvent.submit(confirm.closest('form'))
  expect(await screen.findByText('Appointment cancelled.')).toBeTruthy()
  expect(api.patch).toHaveBeenCalledExactlyOnceWith(`${detailPath}/cancel`, expect.objectContaining({ auth: true, expectedUserId: customer.id, body: { reason: 'Fixture reason' } }))
  expect(screen.queryByRole('button', { name: 'Cancel appointment' })).toBeNull()
})

it('reconciles an interrupted cancellation with a read and never replays it', async () => {
  api.patch.mockImplementation(async () => { record = { ...booking, status: 'CANCELLED' }; throw new Error('Connection interrupted') })
  mount()
  fireEvent.click(await openCancellation())
  expect(await screen.findByText('Cancelled', { exact: true })).toBeTruthy()
  expect(screen.getByText(/latest server record/)).toBeTruthy()
  expect(api.patch).toHaveBeenCalledTimes(1)
  expect(api.get.mock.calls.filter(([path]) => path === detailPath)).toHaveLength(3)
})

it('does not cancel when a concurrent transition invalidates the reviewed appointment', async () => {
  mount()
  const confirm = await openCancellation()
  record = { ...booking, status: 'REJECTED', updatedAt: '2032-03-01T08:00:00Z' }
  fireEvent.click(confirm)
  expect(await screen.findByText(/The appointment changed/)).toBeTruthy()
  expect(screen.getByText('Rejected', { exact: true })).toBeTruthy()
  expect(api.patch).not.toHaveBeenCalled()
})

it('keeps change actions unavailable for terminal and expired pending records', async () => {
  for (const fields of [{ status: 'COMPLETED' }, { status: 'PENDING', pendingExpiresAt: '2032-02-27T09:00:00Z' }]) {
    record = { ...booking, ...fields }
    mount()
    expect(await screen.findByText(/Only future confirmed appointments/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reschedule' })).toBeNull()
    cleanup()
  }
})

it('reschedules the original booking using the exact selected timestamp and returned status', async () => {
  const startsAt = '2032-03-01T12:00:00Z'
  api.patch.mockResolvedValue({ booking: { ...booking, startsAt, endsAt: '2032-03-01T13:00:00Z', status: 'PENDING', pendingExpiresAt: '2032-03-01T09:30:00Z' }, events: [] })
  mount()
  const dialog = await openReschedule()
  expect(dialog.getByLabelText(/Appointment address/).value).toBe(booking.customerAddress)
  expect(api.patch).not.toHaveBeenCalled()
  fireEvent.click(dialog.getByRole('button', { name: 'Confirm reschedule' }))
  expect(await screen.findByText('Appointment rescheduled. Current status: Pending.')).toBeTruthy()
  expect(api.patch).toHaveBeenCalledExactlyOnceWith(`${detailPath}/reschedule`, expect.objectContaining({ body: { startsAt, customerAddress: booking.customerAddress } }))
})

it('rejects stale availability before sending a mutation', async () => {
  mount()
  const dialog = await openReschedule()
  available = false
  fireEvent.click(dialog.getByRole('button', { name: 'Confirm reschedule' }))
  expect(await screen.findByText(/No change was sent/)).toBeTruthy()
  expect(api.patch).not.toHaveBeenCalled()
})

it('handles a backend conflict and retains the original appointment', async () => {
  api.patch.mockRejectedValue(mockedError(409, 'SLOT_UNAVAILABLE'))
  mount()
  const dialog = await openReschedule()
  fireEvent.click(dialog.getByRole('button', { name: 'Confirm reschedule' }))
  expect(await screen.findByText(/original appointment time is unchanged/)).toBeTruthy()
  expect(screen.getByText('Confirmed', { exact: true })).toBeTruthy()
  expect(api.patch).toHaveBeenCalledTimes(1)
})

it('blocks further actions when a mutation loses authentication and reconciliation fails', async () => {
  api.patch.mockImplementation(async () => { record = null; throw mockedError(401) })
  mount()
  fireEvent.click(await openCancellation())
  await waitFor(() => expect(screen.getByRole('button', { name: 'Check booking status' })).toBeTruthy())
  expect(screen.queryByRole('button', { name: 'Cancel appointment' })).toBeNull()
  expect(api.patch).toHaveBeenCalledTimes(1)
})

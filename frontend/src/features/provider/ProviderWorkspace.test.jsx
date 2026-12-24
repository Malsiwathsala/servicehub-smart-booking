import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router'
import RequireRole from '@/routes/RequireRole'
import { api } from '@/features/auth/authSession'
import ProviderWorkspace from './ProviderWorkspace'
import ProviderDashboardPage from './ProviderDashboardPage'
import ProviderProfilePage from './ProviderProfilePage'
import ProviderServicesPage, { ProviderServicePage } from './ProviderServicesPage'
import ProviderAvailabilityPage, { validateSchedule } from './ProviderAvailabilityPage'
import ProviderAppointmentsPage, { ProviderAppointmentPage } from './ProviderAppointmentsPage'
import { eligibleActions } from './providerApi'

const { session } = vi.hoisted(() => ({ session: { current: null } }))
vi.mock('@/features/auth/AuthContext', () => ({ useAuth: () => session.current }))
vi.mock('@/features/auth/authSession', () => ({ api: { get: vi.fn(), put: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const user = { id: id(1), displayName: 'Fixture provider' }
const profile = { id: id(2), userId: user.id, businessName: 'Fixture business', status: 'ACTIVE', city: 'Colombo', serviceLocation: 'Central', description: 'Cleaning' }
const booking = { id: id(3), providerId: profile.id, customerId: id(4), serviceId: id(5), serviceName: 'Snapshot cleaning', status: 'PENDING', startsAt: '2032-03-02T10:00:00Z', endsAt: '2032-03-02T11:00:00Z', pendingExpiresAt: '2032-03-01T11:00:00Z', updatedAt: '2032-03-01T08:00:00Z', durationMinutes: 60, price: 25, currency: 'LKR', customerNotes: 'Private fixture note' }
const service = { id: id(5), providerId: profile.id, categoryId: id(6), name: 'Fixture cleaning', description: 'Cleaning', deliveryMode: 'AT_PROVIDER', serviceLocation: 'Central', price: 25, currency: 'LKR', durationMinutes: 60, status: 'INACTIVE' }
const schedule = { timeZone: 'Asia/Colombo', periods: [] }
const missing = Object.assign(new Error('Fixture missing'), { status: 404, code: 'PROVIDER_PROFILE_NOT_FOUND' })
const bookingPath = `provider/bookings/${booking.id}`
const servicePath = `provider/services/${service.id}`
const page = (items, totalItems = items.length) => ({ items, page: 0, size: 20, totalItems, totalPages: Math.ceil(totalItems / 20) })
let ownedProfile, ownedBooking, ownedService, dialogMethods

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2032-03-01T09:00:00Z'))
  session.current = { status: 'authenticated', role: 'PROVIDER', user }
  ownedProfile = profile
  ownedBooking = booking
  ownedService = service
  api.get.mockImplementation(async path => {
    if (path === 'provider/profile') { if (!ownedProfile) throw missing; return ownedProfile }
    if (path === bookingPath) return { booking: ownedBooking, events: [] }
    if (path === servicePath) return ownedService
    if (path === 'provider/availability') return schedule
    if (path === 'provider/availability/exceptions') return page([])
    if (path === 'provider/services') return page([ownedService], 42)
    if (path === 'provider/bookings') return page([ownedBooking], 21)
    if (path === 'categories') return page([{ id: service.categoryId, name: 'Cleaning' }])
    throw missing
  })
  dialogMethods = [HTMLDialogElement.prototype.showModal, HTMLDialogElement.prototype.close]
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
})

afterEach(() => {
  cleanup()
  ;[HTMLDialogElement.prototype.showModal, HTMLDialogElement.prototype.close] = dialogMethods
  vi.restoreAllMocks()
})

function mount(path) {
  const view = () => <MemoryRouter initialEntries={[`/provider/${path}`]}><Routes>
    <Route path="/403" element={<h1>Access denied</h1>} />
    <Route path="/login" element={<h1>Sign in</h1>} />
    <Route element={<RequireRole role="PROVIDER" />}><Route path="provider" element={<ProviderWorkspace />}>
      <Route path="dashboard" element={<ProviderDashboardPage />} /><Route path="profile" element={<ProviderProfilePage />} />
      <Route path="services" element={<ProviderServicesPage />} /><Route path="services/new" element={<ProviderServicePage create />} /><Route path="services/:serviceId" element={<ProviderServicePage />} />
      <Route path="availability" element={<ProviderAvailabilityPage />} /><Route path="bookings" element={<ProviderAppointmentsPage />} /><Route path="bookings/:bookingId" element={<ProviderAppointmentPage />} />
    </Route></Route>
  </Routes></MemoryRouter>
  const result = render(view())
  return () => result.rerender(view())
}

function enter(label, value) { fireEvent.change(screen.getByLabelText(label), { target: { value } }) }

it('gates onboarding and does not fetch services without a profile', async () => {
  ownedProfile = null
  mount('services')
  expect(await screen.findByRole('link', { name: 'Create business profile' })).toBeTruthy()
  expect(api.get.mock.calls.every(([path]) => path === 'provider/profile')).toBe(true)
})

it('denies other roles before requesting provider data', async () => {
  session.current = { ...session.current, role: 'CUSTOMER' }
  mount('dashboard')
  expect(await screen.findByText('Access denied')).toBeTruthy()
  expect(api.get).not.toHaveBeenCalled()
})

it('shows authoritative overview totals and labels recent status counts', async () => {
  mount('dashboard')
  expect(await screen.findByRole('link', { name: '42 Services' })).toBeTruthy()
  expect(screen.getByRole('link', { name: '21 Pending' })).toBeTruthy()
  expect(screen.getByText('Among the 1 newest services: 0 active, 1 inactive.')).toBeTruthy()
})

it('creates and edits a business profile with the owner-bound API', async () => {
  ownedProfile = null
  api.put.mockResolvedValue(profile)
  mount('profile')
  await screen.findByRole('button', { name: 'Create business profile' })
  enter(/Business name/, profile.businessName)
  enter(/^City/, profile.city)
  enter(/Service area/, profile.serviceLocation)
  enter(/Business description/, profile.description)
  fireEvent.click(screen.getByRole('button', { name: 'Create business profile' }))
  await screen.findByText('Business profile saved.')
  expect(api.put).toHaveBeenCalledWith('provider/profile', expect.objectContaining({ expectedUserId: user.id, body: expect.objectContaining({ businessName: profile.businessName, publicEmail: null }) }))
  enter(/^City/, 'New city')
  fireEvent.click(screen.getByRole('button', { name: 'Save profile' }))
  await screen.findByText('Business profile saved.')
  expect(api.put).toHaveBeenLastCalledWith('provider/profile', expect.objectContaining({ body: expect.objectContaining({ city: 'New city' }) }))
})

it('creates a service from real category options and edits saved fields', async () => {
  api.post.mockResolvedValue(service)
  api.put.mockResolvedValue({ ...service, price: 35 })
  mount('services/new')
  await screen.findByRole('option', { name: 'Cleaning' })
  enter(/^Category/, service.categoryId)
  enter(/Service name/, service.name)
  enter(/Service description/, service.description)
  enter(/^Price/, '25')
  enter(/Service location/, service.serviceLocation)
  fireEvent.click(screen.getByRole('button', { name: 'Create service' }))
  expect(await screen.findByRole('heading', { name: service.name })).toBeTruthy()
  expect(api.post).toHaveBeenCalledWith('provider/services', expect.objectContaining({ body: expect.objectContaining({ categoryId: service.categoryId, price: 25 }) }))
  await screen.findByRole('button', { name: 'Save service' })
  enter(/^Price/, '35')
  fireEvent.click(screen.getByRole('button', { name: 'Save service' }))
  expect(await screen.findByText('Service saved.')).toBeTruthy()
})

it('confirms activation and archives a service as read-only', async () => {
  api.patch.mockResolvedValue({ ...service, status: 'ACTIVE' })
  api.delete.mockImplementation(async () => { ownedService = { ...service, status: 'ARCHIVED' } })
  mount(`services/${service.id}`)
  fireEvent.click(await screen.findByRole('button', { name: 'Activate service' }))
  expect(api.patch).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Confirm status change' }))
  await screen.findByText('Active', { exact: true })
  fireEvent.click(screen.getByRole('button', { name: 'Archive service' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm archive' }))
  expect(await screen.findByText('Archived', { exact: true })).toBeTruthy()
  expect(api.delete).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('button', { name: 'Save service' })).toBeNull()
})

it('validates weekly hours and requires confirmation before saving, including conflict feedback', async () => {
  expect(validateSchedule([{ dayOfWeek: 'MONDAY', startTime: '23:00', endTime: '24:00' }], 'Asia/Colombo')).toBe('')
  expect(validateSchedule([{ dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '12:00' }, { dayOfWeek: 'MONDAY', startTime: '11:00', endTime: '14:00' }], 'Asia/Colombo')).toMatch(/overlap/)
  api.put.mockRejectedValue({ status: 409, code: 'AVAILABILITY_CONFLICT' })
  mount('availability')
  fireEvent.click(await screen.findByRole('button', { name: 'Add Monday period' }))
  enter(/Monday start/, '09:00')
  enter(/Monday end/, '12:00')
  fireEvent.click(screen.getByRole('button', { name: 'Review schedule changes' }))
  expect(api.put).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Confirm schedule' }))
  expect(await screen.findByText(/conflicts with an active appointment/)).toBeTruthy()
  expect(api.put).toHaveBeenCalledTimes(1)
})

it('sends appointment filters to the owner-scoped API', async () => {
  mount('bookings')
  await screen.findByText('21 appointments')
  enter(/^Status/, 'PENDING')
  enter(/Appointment view/, 'upcoming')
  fireEvent.click(screen.getByRole('button', { name: 'Apply appointment filters' }))
  await screen.findByText('21 appointments')
  expect(api.get).toHaveBeenCalledWith('provider/bookings', expect.objectContaining({ expectedUserId: user.id, query: expect.objectContaining({ status: 'PENDING', upcoming: true }) }))
})

it.each([['confirm', 'confirmation', 'CONFIRMED'], ['reject', 'rejection', 'REJECTED'], ['cancel', 'cancellation', 'CANCELLED'], ['complete', 'completion', 'COMPLETED']])('requires confirmation and applies %s once', async (verb, noun, status) => {
  if (verb === 'complete') ownedBooking = { ...booking, status: 'CONFIRMED', startsAt: '2032-02-28T10:00:00Z', endsAt: '2032-02-28T11:00:00Z' }
  api.patch.mockResolvedValue({ booking: { ...ownedBooking, status }, events: [] })
  mount(`bookings/${booking.id}`)
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${verb} appointment`, 'i') }))
  const dialog = within(screen.getByRole('dialog'))
  if (verb === 'reject' || verb === 'cancel') fireEvent.change(dialog.getByLabelText(/Reason/), { target: { value: 'Fixture reason' } })
  expect(api.patch).not.toHaveBeenCalled()
  const form = dialog.getByRole('button', { name: `Apply ${noun}` }).closest('form')
  fireEvent.submit(form)
  fireEvent.submit(form)
  expect(await screen.findByText(`Appointment ${status.toLowerCase()}.`)).toBeTruthy()
  expect(api.patch).toHaveBeenCalledExactlyOnceWith(`${bookingPath}/${verb}`, expect.objectContaining({ expectedUserId: user.id, body: verb === 'reject' || verb === 'cancel' ? { reason: 'Fixture reason' } : undefined }))
})

it('reconciles an interrupted booking mutation without replaying it', async () => {
  api.patch.mockImplementation(async () => { ownedBooking = { ...booking, status: 'CONFIRMED' }; throw new Error('Interrupted') })
  mount(`bookings/${booking.id}`)
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm appointment' }))
  fireEvent.click(screen.getByRole('button', { name: 'Apply confirmation' }))
  expect(await screen.findByText(/latest server record/)).toBeTruthy()
  expect(screen.getByText('Confirmed', { exact: true })).toBeTruthy()
  expect(api.patch).toHaveBeenCalledTimes(1)
})

it('disables lifecycle actions until an authorized read after session expiry', async () => {
  api.patch.mockImplementation(async () => {
    api.get.mockRejectedValue({ status: 401 })
    throw { status: 401 }
  })
  mount(`bookings/${booking.id}`)
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm appointment' }))
  fireEvent.click(screen.getByRole('button', { name: 'Apply confirmation' }))
  expect(await screen.findByText(/current status could not be checked/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Confirm appointment' })).toBeNull()
  expect(api.patch).toHaveBeenCalledTimes(1)
})

it('rejects foreign booking data and clears private data on account change', async () => {
  const rerender = mount(`bookings/${booking.id}`)
  expect(await screen.findByText('Private fixture note')).toBeTruthy()
  session.current = { ...session.current, user: { ...user, id: id(8) } }
  ownedProfile = { ...profile, userId: id(8), id: id(9) }
  rerender()
  expect(screen.queryByText('Private fixture note')).toBeNull()
  expect(await screen.findByText('Unable to load appointment')).toBeTruthy()
  expect(screen.queryByText('Private fixture note')).toBeNull()
})

it('enforces state and time eligibility', () => {
  expect(eligibleActions({ ...booking, pendingExpiresAt: '2032-03-01T08:00:00Z' })).toEqual([])
  expect(eligibleActions({ ...booking, status: 'REJECTED' })).toEqual([])
  expect(eligibleActions({ ...booking, status: 'CONFIRMED', startsAt: '2032-03-01T08:30:00Z', endsAt: '2032-03-01T09:30:00Z' })).toEqual([])
})

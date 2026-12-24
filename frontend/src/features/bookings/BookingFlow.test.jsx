import { webcrypto } from 'node:crypto'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AuthProvider } from '@/features/auth/AuthContext'
import { authSession } from '@/features/auth/authSession'
import { LoginPage } from '@/features/auth/AuthPages'
import { postAuthDestination } from '@/features/auth/authForm'
import RequireRole from '@/routes/RequireRole'
import ServiceDetailsPage from '@/features/services/ServiceDetailsPage'
import BookingReviewPage from './BookingReviewPage'
import BookingResultPage from './BookingResultPage'
import { BOOKING_STORAGE_KEY, readBookingFlow, startBookingDraft } from './bookingFlowStore'

const customer = { id: '00000000-0000-4000-8000-000000000001', role: 'CUSTOMER', displayName: 'Fixture Customer' }
const other = { id: '00000000-0000-4000-8000-000000000002', role: 'CUSTOMER', displayName: 'Other Customer' }
const provider = { id: '00000000-0000-4000-8000-000000000003', role: 'PROVIDER', displayName: 'Fixture Provider' }
const admin = { id: '00000000-0000-4000-8000-000000000004', role: 'ADMIN', displayName: 'Fixture Admin' }
const serviceId = '00000000-0000-4000-8000-000000000010'
const providerId = '00000000-0000-4000-8000-000000000020'
const bookingId = '00000000-0000-4000-8000-000000000030'
const now = Date.parse('2032-02-28T03:00:00Z')
const date = '2032-02-29'
const selection = { serviceId, providerId, date, startsAt: date + 'T04:00:00Z', endsAt: date + 'T05:00:00Z', durationMinutes: 60, timeZone: 'Asia/Colombo' }
const service = { id: serviceId, providerId, name: 'Home cleaning', providerName: 'Fixture Provider', price: 42.5, currency: 'USD', durationMinutes: 60, deliveryMode: 'AT_PROVIDER', serviceLocation: 'Colombo', description: 'Fixture description', categoryName: 'Cleaning' }
const profile = { id: providerId, businessName: 'Fixture Provider', description: 'Fixture', city: 'Colombo', serviceLocation: 'Colombo' }

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(now)
  vi.stubGlobal('crypto', webcrypto)
  sessionStorage.clear()
})
afterEach(async () => {
  cleanup()
  await authSession.logout()
  sessionStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function setup(options = {}) {
  const requests = [], records = new Map()
  let identity = customer, serviceData = { ...service, ...options.service }
  let available = true, postHandler = options.post
  const unauthorized = () => Response.json({ status: 401 }, { status: 401 })
  const fetchImpl = vi.fn(async (url, config) => {
    const request = new URL(url), body = config.body ? JSON.parse(config.body) : undefined
    const auth = config.headers.get('Authorization')
    requests.push({ request, config, body })
    if (request.pathname === '/api/auth/csrf') return Response.json({ headerName: 'X-XSRF-TOKEN', token: 'fixture' })
    if (request.pathname === '/api/auth/login') return Response.json({ accessToken: 'fixture-' + identity.id, tokenType: 'Bearer' })
    if (request.pathname === '/api/auth/me') return Response.json(identity)
    if (request.pathname === '/api/auth/logout') return new Response(null, { status: 204 })
    if (request.pathname === '/api/auth/refresh') return unauthorized()
    if (request.pathname.endsWith('/availability')) {
      const from = request.searchParams.get('from')
      return Response.json({ serviceId, timeZone: selection.timeZone, durationMinutes: 60, intervalMinutes: 15, from, to: from, slots: available ? [{ startsAt: from + 'T04:00:00Z', endsAt: from + 'T05:00:00Z' }] : [] })
    }
    if (request.pathname === '/api/services/' + serviceId) return serviceData ? Response.json(serviceData) : Response.json({ status: 404 }, { status: 404 })
    if (request.pathname === '/api/providers/' + providerId) return Response.json(profile)
    if (request.pathname === '/api/customer/bookings' && config.method === 'POST') {
      if (auth !== 'Bearer fixture-' + identity.id) return unauthorized()
      const key = config.headers.get('Idempotency-Key')
      const booking = { ...body, id: bookingId, customerId: identity.id, providerId, serviceName: service.name, durationMinutes: 60, endsAt: selection.endsAt, price: serviceData.price, currency: serviceData.currency, deliveryMode: serviceData.deliveryMode, serviceLocation: serviceData.serviceLocation, status: 'PENDING', pendingExpiresAt: '2032-02-28T03:30:00Z' }
      const commit = () => {
        if (!records.has(key)) records.set(key, booking)
        return Response.json({ booking: records.get(key), events: [] }, { status: 201 })
      }
      return postHandler ? postHandler({ key, body, commit }) : commit()
    }
    if (request.pathname === '/api/customer/bookings/' + bookingId) {
      const booking = [...records.values()].find(item => item.customerId === identity.id)
      return booking ? Response.json({ booking, events: [] }) : Response.json({ status: 404 }, { status: 404 })
    }
    throw new Error('Unexpected request')
  })
  vi.stubGlobal('fetch', fetchImpl)
  const loginAs = async (user = customer) => {
    identity = user
    await act(async () => { await authSession.login({ email: 'fixture@example.test', password: 'fixture-password' }) })
  }
  const draft = (owner = customer) => startBookingDraft(serviceData || service, selection, owner?.id || null)
  const mount = path => render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/services/:serviceId" element={<ServiceDetailsPage />} />
          <Route path="/services" element={<div>Browse fixture</div>} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/403" element={<div>Forbidden fixture</div>} />
          <Route path="/provider/dashboard" element={<div>Provider fixture dashboard</div>} />
          <Route element={<RequireRole role="CUSTOMER" />}>
            <Route path="/customer/booking/review" element={<BookingReviewPage />} />
            <Route path="/customer/booking/result/:bookingId" element={<BookingResultPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  )
  return {
    requests, records, loginAs, draft, mount, setService: next => { serviceData = next },
    setAvailable: next => { available = next }, setPost: handler => { postHandler = handler },
    postRequests: () => requests.filter(r => r.request.pathname === '/api/customer/bookings' && r.config.method === 'POST'),
  }
}

const reviewPath = '/customer/booking/review'
const reviewButton = () => screen.findByRole('button', { name: 'Request appointment' })
const retryButton = () => screen.findByRole('button', { name: 'Retry original request' })
const loginUI = async () => {
  fireEvent.change(await screen.findByLabelText(/^Email address/), { target: { value: 'fixture@example.test' } })
  fireEvent.change(screen.getByLabelText(/^Password\s*\*?$/), { target: { value: 'fixture-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
}

describe('guest and role-aware booking', () => {
  it('preserves a guest slot through login without submitting automatically', async () => {
    const app = setup()
    await authSession.logout()
    app.mount('/services/' + serviceId)
    await screen.findByRole('group', { name: 'Available time slots' })
    expect(screen.queryByRole('button', { name: 'Continue to review' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sunday, February 29, 2032' }))
    await screen.findByRole('group', { name: 'Available time slots' })
    fireEvent.click(screen.getByRole('button', { name: /9:30 AM - 10:30 AM/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to review' }))
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy()
    expect(readBookingFlow().ownerId).toBeNull()
    await loginUI()
    expect(await screen.findByRole('heading', { name: 'Review your appointment' })).toBeTruthy()
    expect(await reviewButton()).toBeTruthy()
    expect(readBookingFlow().ownerId).toBe(customer.id)
    expect(app.postRequests()).toHaveLength(0)
  })

  it.each([provider, admin])('blocks customer booking continuation for $role', async role => {
    const app = setup()
    await app.loginAs(role)
    app.mount('/services/' + serviceId)
    await screen.findByRole('group', { name: 'Available time slots' })
    fireEvent.click(screen.getByRole('button', { name: /9:30 AM - 10:30 AM/ }))
    expect(await screen.findByText(/Only customer accounts/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Continue to review' })).toBeNull()
    expect(app.postRequests()).toHaveLength(0)
  })

  it('validates role-aware internal return destinations', () => {
    expect(postAuthDestination('CUSTOMER', reviewPath)).toBe(reviewPath)
    expect(postAuthDestination('PROVIDER', reviewPath)).toBe('/provider/dashboard')
    expect(postAuthDestination('CUSTOMER', '//evil.example/customer/booking/review')).toBe('/customer/dashboard')
  })
})

describe('review and booking submission', () => {
  it('loads current terms, submits exact timestamps with an idempotency key and renders backend status', async () => {
    const app = setup()
    await app.loginAs()
    app.draft()
    app.mount(reviewPath)
    const button = await reviewButton()
    expect(screen.getByText('Home cleaning')).toBeTruthy()
    expect(app.postRequests()).toHaveLength(0)
    fireEvent.click(button)
    fireEvent.submit(button.closest('form'))
    expect(await screen.findByRole('heading', { name: 'Appointment request received' })).toBeTruthy()
    expect(screen.getByText('Pending provider confirmation')).toBeTruthy()
    expect(screen.getByText(bookingId)).toBeTruthy()
    expect(app.postRequests()).toHaveLength(1)
    const request = app.postRequests()[0]
    expect(request.body).toEqual({ serviceId, startsAt: selection.startsAt })
    expect(request.config.headers.get('Idempotency-Key')).toMatch(/^[\da-f-]{36}$/)
    expect(readBookingFlow()).toMatchObject({ kind: 'completed', bookingId })
    cleanup()
    app.mount('/customer/booking/result/' + bookingId)
    expect(await screen.findByText(bookingId)).toBeTruthy()
    cleanup()
    app.mount(reviewPath)
    expect(await screen.findByText(bookingId)).toBeTruthy()
    expect(app.postRequests()).toHaveLength(1)
  })

  it('requires updated material terms to be reviewed before submission', async () => {
    const app = setup()
    await app.loginAs()
    app.draft()
    app.setService({ ...service, price: 60 })
    app.mount(reviewPath)
    expect(await screen.findByText('Appointment details updated')).toBeTruthy()
    expect((await reviewButton()).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Accept updated details' }))
    expect((await reviewButton()).disabled).toBe(false)
    app.setService({ ...service, price: 65 })
    fireEvent.click(await reviewButton())
    expect(await screen.findByText(/service details have changed/)).toBeTruthy()
    expect(app.postRequests()).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Accept updated details' }))
    fireEvent.click(await reviewButton())
    expect(await screen.findByRole('heading', { name: 'Appointment request received' })).toBeTruthy()
    expect(screen.getByText(/USD\s*65.00/)).toBeTruthy()
  })

  it.each(['missing', 'expired', 'unavailable', 'hidden'])('handles %s selection without a booking mutation', async scenario => {
    const app = setup()
    await app.loginAs()
    if (scenario !== 'missing') app.draft()
    if (scenario === 'expired') vi.spyOn(Date, 'now').mockReturnValue(now + 31 * 60000)
    if (scenario === 'unavailable') app.setAvailable(false)
    if (scenario === 'hidden') app.setService(null)
    app.mount(reviewPath)
    expect(await screen.findByRole('heading', { name: scenario === 'missing' ? 'Choose an appointment first' : scenario === 'expired' ? 'Appointment selection expired' : 'Appointment no longer available' })).toBeTruthy()
    expect(app.postRequests()).toHaveLength(0)
  })

  it('handles a confirmed booking conflict and provides fresh selection navigation', async () => {
    const app = setup({ post: () => Response.json({ status: 409, code: 'SLOT_UNAVAILABLE' }, { status: 409 }) })
    await app.loginAs()
    app.draft()
    app.mount(reviewPath)
    fireEvent.click(await reviewButton())
    const heading = await screen.findByRole('heading', { name: 'Appointment no longer available' })
    expect(document.activeElement).toBe(heading)
    const recovery = screen.getByRole('link', { name: 'Choose another appointment time' })
    expect(recovery.getAttribute('href')).toContain('?date=' + date)
    expect(recovery.getAttribute('tabindex')).toBe('0')
    expect(readBookingFlow()).toBeNull()
    expect(app.postRequests()).toHaveLength(1)
  })

  it('requires an ON_SITE address and uses a distinct key after a definitive validation rejection', async () => {
    let attempts = 0
    const app = setup({ service: { deliveryMode: 'ON_SITE' }, post: ({ commit }) => ++attempts === 1 ? Response.json({ status: 400, code: 'VALIDATION_FAILED', errors: [{ field: 'customerAddress', message: 'Invalid address' }] }, { status: 400 }) : commit() })
    await app.loginAs()
    app.draft()
    app.mount(reviewPath)
    fireEvent.click(await reviewButton())
    expect(await screen.findByText('Enter the appointment address.')).toBeTruthy()
    expect(app.postRequests()).toHaveLength(0)
    fireEvent.change(screen.getByLabelText(/^Appointment address/), { target: { value: 'Fixture location' } })
    fireEvent.click(await reviewButton())
    expect(await screen.findByText('Invalid address')).toBeTruthy()
    expect(readBookingFlow().kind).toBe('draft')
    fireEvent.change(screen.getByLabelText(/^Appointment address/), { target: { value: 'Updated fixture location' } })
    fireEvent.click(await reviewButton())
    expect(await screen.findByText(bookingId)).toBeTruthy()
    expect(app.postRequests()[0].config.headers.get('Idempotency-Key')).not.toBe(app.postRequests()[1].config.headers.get('Idempotency-Key'))
  })
})

describe('idempotent recovery', () => {
  it('keeps the original request recoverable when a committed response has the wrong booking identity', async () => {
    const app = setup({ post: async ({ commit }) => {
      const { booking } = await commit().json()
      return Response.json({ booking: { ...booking, customerId: other.id }, events: [] }, { status: 201 })
    } })
    await app.loginAs()
    app.draft()
    app.mount(reviewPath)
    fireEvent.click(await reviewButton())

    expect(await screen.findByText('Booking outcome unverified')).toBeTruthy()
    expect(screen.queryByText(bookingId)).toBeNull()
    expect(app.records.size).toBe(1)
    const original = app.postRequests()[0]
    const key = original.config.headers.get('Idempotency-Key')
    expect(readBookingFlow()).toMatchObject({ kind: 'attempt', key, ownerId: customer.id })

    app.setPost(undefined)
    fireEvent.click(await retryButton())
    expect(await screen.findByText(bookingId)).toBeTruthy()
    const retry = app.postRequests()[1]
    expect(retry.config.headers.get('Idempotency-Key')).toBe(key)
    expect(retry.body).toEqual(original.body)
    expect(app.records.size).toBe(1)
  })

  it('reuses a committed-but-lost response key and payload after reload, without storing private fields', async () => {
    let attempts = 0
    const app = setup({ service: { deliveryMode: 'ON_SITE' }, post: ({ commit }) => {
      const response = commit()
      if (++attempts === 1) throw new TypeError('response lost')
      return response
    } })
    await app.loginAs()
    app.draft()
    app.mount(reviewPath)
    await reviewButton()
    fireEvent.change(screen.getByLabelText(/^Appointment address/), { target: { value: 'Private fixture address' } })
    fireEvent.change(screen.getByLabelText(/Appointment notes/), { target: { value: 'Private fixture note' } })
    fireEvent.click(await reviewButton())
    expect(await screen.findByText('Booking outcome unverified')).toBeTruthy()
    expect(app.records.size).toBe(1)
    const original = readBookingFlow()
    expect(original.kind).toBe('attempt')
    expect(sessionStorage.getItem(BOOKING_STORAGE_KEY)).not.toContain('Private fixture')
    cleanup()
    app.setAvailable(false)
    app.mount(reviewPath)
    await retryButton()
    fireEvent.change(screen.getByLabelText(/^Appointment address/), { target: { value: 'Wrong address' } })
    fireEvent.click(await retryButton())
    expect(await screen.findByText(/exactly the original address and notes/)).toBeTruthy()
    expect(app.postRequests()).toHaveLength(1)
    fireEvent.change(screen.getByLabelText(/^Appointment address/), { target: { value: 'Private fixture address' } })
    fireEvent.change(screen.getByLabelText(/Appointment notes/), { target: { value: 'Private fixture note' } })
    fireEvent.click(await retryButton())
    expect(await screen.findByText(bookingId)).toBeTruthy()
    expect(app.records.size).toBe(1)
    expect(app.postRequests()[1].config.headers.get('Idempotency-Key')).toBe(original.key)
    expect(app.postRequests()[1].body).toEqual(app.postRequests()[0].body)
  })

  it('requires explicit reauthentication and replay after a 401 without creating a new key', async () => {
    let attempts = 0
    const app = setup({ post: ({ commit }) => ++attempts === 1 ? Response.json({ status: 401 }, { status: 401 }) : commit() })
    await app.loginAs()
    app.draft()
    app.mount(reviewPath)
    fireEvent.click(await reviewButton())
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy()
    expect(readBookingFlow().reason).toBe('authentication')
    const key = readBookingFlow().key
    await loginUI()
    expect(await retryButton()).toBeTruthy()
    expect(app.postRequests()).toHaveLength(1)
    fireEvent.click(await retryButton())
    expect(await screen.findByText(bookingId)).toBeTruthy()
    expect(app.postRequests()[1].config.headers.get('Idempotency-Key')).toBe(key)
  })

  it('preserves an attempt after a server failure and prevents cross-account replay', async () => {
    const app = setup({ post: () => Response.json({ status: 503 }, { status: 503 }) })
    await app.loginAs()
    app.draft()
    app.mount(reviewPath)
    fireEvent.click(await reviewButton())
    expect(await retryButton()).toBeTruthy()
    const attempt = readBookingFlow()
    cleanup()
    await app.loginAs(other)
    app.mount(reviewPath)
    expect(await screen.findByRole('heading', { name: 'Appointment belongs to another account' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Retry original request' })).toBeNull()
    expect(readBookingFlow().key).toBe(attempt.key)
    expect(app.postRequests()).toHaveLength(1)
  })

  it('blocks further mutation after an idempotency payload conflict', async () => {
    const app = setup({ post: () => Response.json({ status: 409, code: 'IDEMPOTENCY_CONFLICT' }, { status: 409 }) })
    await app.loginAs()
    app.draft()
    app.mount(reviewPath)
    fireEvent.click(await reviewButton())
    expect(await screen.findByText('Request key conflict')).toBeTruthy()
    expect((await retryButton()).disabled).toBe(true)
    expect(readBookingFlow().reason).toBe('blocked')
    expect(app.postRequests()).toHaveLength(1)
  })

  it('prevents retrieving another customer booking', async () => {
    const app = setup()
    await app.loginAs(other)
    app.mount('/customer/booking/result/' + bookingId)
    expect(await screen.findByRole('heading', { name: 'Booking not found' })).toBeTruthy()
    expect(screen.queryByText(bookingId)).toBeNull()
    expect(app.postRequests()).toHaveLength(0)
  })
})

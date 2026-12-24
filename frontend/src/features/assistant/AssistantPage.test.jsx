import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router'
import axe from 'axe-core'
import { api } from '@/features/auth/authSession'
import RequireRole from '@/routes/RequireRole'
import AssistantPage from './AssistantPage'

const { identity, requireReauthentication } = vi.hoisted(() => ({
  identity: { current: null },
  requireReauthentication: vi.fn(),
}))
vi.mock('@/features/auth/AuthContext', () => ({ useAuth: () => identity.current }))
vi.mock('@/features/auth/authSession', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const customer = { id: uuid(1), displayName: 'Nadia Customer', email: 'nadia@example.test' }
const conv1 = { id: uuid(10), title: 'Home cleaning search', createdAt: '2032-03-01T08:00:00Z', activityAt: '2032-03-01T09:00:00Z' }
const conv2 = { id: uuid(11), title: 'Weekend plumbing', createdAt: '2032-03-01T07:00:00Z', activityAt: '2032-03-01T07:30:00Z' }
const serviceId = uuid(20)
const providerId = uuid(30)
const proposalId = uuid(40)
const bookingId = uuid(50)

const sampleService = {
  id: serviceId,
  name: 'Deep Home Cleaning',
  description: 'Full apartment deep clean.',
  providerId,
  providerName: 'Sparkle Pros',
  price: 4500,
  currency: 'LKR',
  duration: 90,
  location: 'Colombo',
  delivery: 'ON_SITE',
  rating: 4.8,
  reviewCount: 12,
}

const sampleProposal = {
  id: proposalId,
  conversationId: conv1.id,
  type: 'CREATE',
  status: 'PENDING',
  bookingId: null,
  serviceId,
  startsAt: '2032-03-03T04:30:00Z',
  snapshot: {
    terms: {
      serviceId,
      providerId,
      name: 'Deep Home Cleaning',
      price: 4500,
      currency: 'LKR',
      durationMinutes: 90,
      deliveryMode: 'ON_SITE',
      serviceLocation: 'Colombo',
    },
    originalStart: null,
    originalStatus: null,
    originalEvent: null,
    timeZone: 'Asia/Colombo',
  },
  result: null,
  createdAt: '2032-03-01T09:00:00Z',
  expiresAt: '2032-03-01T09:20:00Z',
}

const mockedError = (status, code, kind = 'http', extra = {}) =>
  Object.assign(new Error('Mocked failure'), { status, code, kind, ...extra })

function deferred() {
  let resolve, reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

function mount(initialEntry = '/customer/assistant') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/login" element={<h1>Login required</h1>} />
        <Route path="/403" element={<h1>Access denied</h1>} />
        <Route element={<RequireRole role="CUSTOMER" />}>
          <Route path="/customer/assistant" element={<AssistantPage />} />
        </Route>
        <Route path="/services/:serviceId" element={<h1>Service details page</h1>} />
        <Route path="/providers/:providerId" element={<h1>Provider profile page</h1>} />
        <Route path="/customer/bookings/:bookingId" element={<h1>Booking details page</h1>} />
        <Route path="/customer/bookings" element={<h1>Customer bookings page</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2032-03-01T09:05:00Z'))
  identity.current = { status: 'authenticated', role: 'CUSTOMER', user: customer, requireReauthentication }
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }

  api.get.mockImplementation(async (path) => {
    if (path === 'customer/ai/status') {
      return { available: true, privacyNotice: 'Chat text is sent to Google Gemini.' }
    }
    if (path === 'customer/ai/conversations') {
      return { items: [conv1, conv2], page: 0, size: 20, totalItems: 2, totalPages: 1 }
    }
    if (path === `customer/ai/conversations/${conv1.id}`) return conv1
    if (path === `customer/ai/conversations/${conv2.id}`) return conv2
    if (path === `customer/ai/conversations/${conv1.id}/messages`) {
      return { items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 }
    }
    if (path === `customer/ai/conversations/${conv2.id}/messages`) {
      return { items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 }
    }
    if (path === `customer/ai/actions/${proposalId}`) return sampleProposal
    throw mockedError(404, 'AI_NOT_FOUND')
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete HTMLDialogElement.prototype.showModal
  delete HTMLDialogElement.prototype.close
})

it('enforces protected customer-only route access', async () => {
  identity.current = { status: 'guest', role: undefined, user: null, requireReauthentication }
  mount()
  expect(await screen.findByRole('heading', { name: 'Login required' })).toBeTruthy()
  cleanup()

  identity.current = { status: 'authenticated', role: 'PROVIDER', user: customer, requireReauthentication }
  mount()
  expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeTruthy()
  cleanup()

  identity.current = { status: 'authenticated', role: 'CUSTOMER', user: customer, requireReauthentication }
  mount()
  expect(await screen.findByRole('heading', { name: 'AI Assistant' })).toBeTruthy()
  expect(await screen.findByText(/Welcome to Serviva AI Assistant/)).toBeTruthy()
})

it('shows privacy notice, suggested prompts, and handles disabled AI state', async () => {
  api.get.mockImplementation(async (path) => {
    if (path === 'customer/ai/status') return { available: false, privacyNotice: 'Chat text is sent to Google Gemini.' }
    if (path === 'customer/ai/conversations') return { items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 }
    throw mockedError(404)
  })
  mount()
  expect(await screen.findByText(/Chat text is sent to Google Gemini/)).toBeTruthy()
  expect(await screen.findByText(/Assistant generation is currently disabled/)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Send message' }).disabled).toBe(true)
  expect(screen.getByLabelText('Message the Serviva AI Assistant').disabled).toBe(true)
})

it('creates, selects, renames, deletes, and paginates conversations', async () => {
  const conv3 = { id: uuid(12), title: 'New conversation', createdAt: '2032-03-01T10:00:00Z', activityAt: '2032-03-01T10:00:00Z' }
  api.get.mockImplementation(async (path, { query } = {}) => {
    if (path === 'customer/ai/status') return { available: true, privacyNotice: 'Notice.' }
    if (path === 'customer/ai/conversations') {
      if (query.page === 0) return { items: [conv1], page: 0, size: 20, totalItems: 2, totalPages: 2 }
      return { items: [conv2], page: 1, size: 20, totalItems: 2, totalPages: 2 }
    }
    if (path === `customer/ai/conversations/${conv1.id}`) return conv1
    if (path === `customer/ai/conversations/${conv2.id}`) return conv2
    if (path === `customer/ai/conversations/${conv3.id}`) return conv3
    if (path.endsWith('/messages')) return { items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 }
    throw mockedError(404)
  })
  api.post.mockResolvedValueOnce(conv3)
  api.patch.mockResolvedValueOnce({ ...conv3, title: 'AC Repair' })
  api.delete.mockResolvedValueOnce(undefined)

  mount()
  await screen.findByText('Home cleaning search')
  fireEvent.click(screen.getByRole('button', { name: 'Load more conversations' }))
  await screen.findByText('Weekend plumbing')

  fireEvent.click(screen.getByRole('button', { name: 'New chat' }))
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('customer/ai/conversations', expect.objectContaining({ auth: true })))
  await screen.findByRole('button', { name: 'Rename New conversation' })

  fireEvent.click(screen.getByRole('button', { name: 'Rename New conversation' }))
  const renameDialog = within(screen.getByRole('dialog', { name: 'Rename conversation' }))
  fireEvent.change(renameDialog.getByLabelText(/Conversation title/), { target: { value: 'AC Repair' } })
  fireEvent.click(renameDialog.getByRole('button', { name: 'Save title' }))
  await screen.findByText('AC Repair')

  fireEvent.click(screen.getByRole('button', { name: 'Delete AC Repair' }))
  const deleteDialog = within(screen.getByRole('dialog', { name: 'Delete conversation?' }))
  fireEvent.click(deleteDialog.getByRole('button', { name: 'Delete conversation' }))
  await waitFor(() => expect(api.delete).toHaveBeenCalledWith(`customer/ai/conversations/${conv3.id}`, expect.objectContaining({ auth: true })))
})

it('restores conversation from URL, renders Sinhala and structured cards safely without HTML injection', async () => {
  const xssText = '<img src=x onerror=alert(1)> සිංහල පිළිතුර'
  api.get.mockImplementation(async (path) => {
    if (path === 'customer/ai/status') return { available: true, privacyNotice: 'Notice.' }
    if (path === 'customer/ai/conversations') return { items: [conv1], page: 0, size: 20, totalItems: 1, totalPages: 1 }
    if (path === `customer/ai/conversations/${conv1.id}`) return conv1
    if (path === `customer/ai/conversations/${conv1.id}/messages`) {
      return {
        page: 0, size: 20, totalItems: 2, totalPages: 1,
        items: [
          {
            sequence: 2, requestId: uuid(90), role: 'ASSISTANT', status: 'COMPLETE',
            content: xssText, createdAt: '2032-03-01T09:01:00Z',
            metadata: {
              type: 'PLATFORM_RESULTS',
              appointmentMutationExecuted: false,
              proposalId: null,
              facts: [
                { type: 'SERVICES', data: [sampleService, { ...sampleService, id: uuid(21), name: 'Unrated Clean', rating: null, reviewCount: 0 }] },
                { type: 'AVAILABILITY', data: { serviceId, timeZone: 'Asia/Colombo', slots: [{ startsAt: '2032-03-03T04:30:00Z', endsAt: '2032-03-03T06:00:00Z' }], more: true } },
                { type: 'BOOKINGS', data: [{ reference: 'B1', service: 'Deep Home Cleaning', serviceId, start: '2032-03-04T04:30:00Z', end: '2032-03-04T06:00:00Z', status: 'CONFIRMED' }] },
              ],
            },
          },
          {
            sequence: 1, requestId: uuid(90), role: 'USER', status: 'COMPLETE',
            content: 'කොළඹ සේවා පෙන්වන්න', createdAt: '2032-03-01T09:00:00Z', metadata: null,
          },
        ],
      }
    }
    throw mockedError(404)
  })

  mount(`/customer/assistant?conversation=${conv1.id}`)
  expect(await screen.findByText(xssText)).toBeTruthy()
  expect(document.querySelector('img[src="x"]')).toBeNull()
  expect(screen.getByText('කොළඹ සේවා පෙන්වන්න')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Deep Home Cleaning' })).toBeTruthy()
  expect(screen.getByText('Unrated')).toBeTruthy()
  expect(screen.getByText('4.80')).toBeTruthy()
  expect(screen.getByText('Asia/Colombo')).toBeTruthy()
  expect(screen.getByText('CONFIRMED')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Open My appointments' })).toBeTruthy()
})

it('prevents duplicate submissions, reuses requestId on network retry, and refreshes on 504 timeout', async () => {
  const inflight = deferred()
  let postCall = 0
  api.post.mockImplementation(async (path) => {
    if (path === `customer/ai/conversations/${conv1.id}/messages`) {
      postCall += 1
      if (postCall === 1) return inflight.promise
      if (postCall === 2) throw mockedError(504, 'AI_TIMEOUT')
      return {
        sequence: 2, requestId: uuid(99), role: 'ASSISTANT', status: 'COMPLETE',
        content: 'Recovered reply.', createdAt: '2032-03-01T09:02:00Z', metadata: { type: 'TEXT', facts: [] },
      }
    }
    throw mockedError(404)
  })

  mount(`/customer/assistant?conversation=${conv1.id}`)
  await screen.findByRole('heading', { name: 'Home cleaning search' })
  const input = screen.getByLabelText('Message the Serviva AI Assistant')
  fireEvent.change(input, { target: { value: 'Find cleaning in Colombo' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
  expect(api.post).toHaveBeenCalledTimes(1)
  const firstRequestId = api.post.mock.calls[0][1].body.requestId
  expect(firstRequestId).toMatch(/^[0-9a-f-]{36}$/i)

  inflight.reject(mockedError(undefined, undefined, 'network'))
  await screen.findByRole('button', { name: 'Retry same request' })
  fireEvent.click(screen.getByRole('button', { name: 'Retry same request' }))
  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
  expect(api.post.mock.calls[1][1].body.requestId).toBe(firstRequestId)

  await waitFor(() => expect(within(screen.getByRole('alert')).getByText(/took too long to respond/)).toBeTruthy())
  fireEvent.click(screen.getByRole('button', { name: 'Send as new attempt' }))
  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(3))
  expect(api.post.mock.calls[2][1].body.requestId).not.toBe(firstRequestId)
})

it('handles 409, 429, 503, and 401 reauthentication gracefully', async () => {
  const cases = [
    [409, 'AI_CONFLICT', /already in progress|could not be retried/i],
    [429, 'AI_RATE_LIMIT', /usage limit reached/i],
    [503, 'AI_UNAVAILABLE', /currently unavailable/i],
    [401, 'UNAUTHORIZED', /session expired/i],
  ]
  for (const [status, code, pattern] of cases) {
    api.post.mockRejectedValueOnce(mockedError(status, code))
    mount(`/customer/assistant?conversation=${conv1.id}`)
    await screen.findByRole('heading', { name: 'Home cleaning search' })
    fireEvent.change(screen.getByLabelText('Message the Serviva AI Assistant'), { target: { value: 'Hello' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    expect(await waitFor(() => within(screen.getByRole('alert')).getByText(pattern))).toBeTruthy()
    if (status === 401) expect(requireReauthentication).toHaveBeenCalled()
    cleanup()
  }
})

it('prevents stale responses from appearing after switching conversations', async () => {
  const pendingSend = deferred()
  api.post.mockReturnValueOnce(pendingSend.promise)
  api.get.mockImplementation(async (path) => {
    if (path === 'customer/ai/status') return { available: true, privacyNotice: 'Notice.' }
    if (path === 'customer/ai/conversations') return { items: [conv1, conv2], page: 0, size: 20, totalItems: 2, totalPages: 1 }
    if (path === `customer/ai/conversations/${conv1.id}`) return conv1
    if (path === `customer/ai/conversations/${conv2.id}`) return conv2
    if (path === `customer/ai/conversations/${conv1.id}/messages`) return { items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 }
    if (path === `customer/ai/conversations/${conv2.id}/messages`) {
      return {
        page: 0, size: 20, totalItems: 1, totalPages: 1,
        items: [{ sequence: 1, requestId: uuid(77), role: 'ASSISTANT', status: 'COMPLETE', content: 'Conversation two message', createdAt: '2032-03-01T07:31:00Z' }],
      }
    }
    throw mockedError(404)
  })

  mount(`/customer/assistant?conversation=${conv1.id}`)
  await screen.findByRole('heading', { name: 'Home cleaning search' })
  fireEvent.change(screen.getByLabelText('Message the Serviva AI Assistant'), { target: { value: 'Stale test' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
  const list = within(screen.getByRole('list', { name: 'Saved conversations' }))
  fireEvent.click(list.getByRole('button', { name: /^Weekend plumbing/ }))
  await screen.findByText('Conversation two message')

  pendingSend.resolve({
    sequence: 2, requestId: uuid(88), role: 'ASSISTANT', status: 'COMPLETE',
    content: 'LEAKED_REPLY_SHOULD_NOT_SHOW', createdAt: '2032-03-01T09:05:00Z',
  })
  await waitFor(() => expect(screen.queryByText('LEAKED_REPLY_SHOULD_NOT_SHOW')).toBeNull())
})

it('confirms CREATE proposal with address and notes, and handles dismissal and expired proposals', async () => {
  api.get.mockImplementation(async (path) => {
    if (path === 'customer/ai/status') return { available: true, privacyNotice: 'Notice.' }
    if (path === 'customer/ai/conversations') return { items: [conv1], page: 0, size: 20, totalItems: 1, totalPages: 1 }
    if (path === `customer/ai/conversations/${conv1.id}`) return conv1
    if (path === `customer/ai/conversations/${conv1.id}/messages`) {
      return {
        page: 0, size: 20, totalItems: 1, totalPages: 1,
        items: [{
          sequence: 2, requestId: uuid(60), role: 'ASSISTANT', status: 'COMPLETE',
          content: 'A proposal is ready.', createdAt: '2032-03-01T09:01:00Z',
          metadata: { type: 'ACTION_PROPOSAL', facts: [], proposalId, appointmentMutationExecuted: false },
        }],
      }
    }
    if (path === `customer/ai/actions/${proposalId}`) return sampleProposal
    throw mockedError(404)
  })
  api.post.mockResolvedValueOnce({
    bookingId, status: 'PENDING', startsAt: '2032-03-03T04:30:00Z', endsAt: '2032-03-03T06:00:00Z', eventId: 1,
  })

  mount(`/customer/assistant?conversation=${conv1.id}`)
  fireEvent.click(await screen.findByRole('button', { name: 'Review and confirm' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Confirm new appointment' }))
  fireEvent.change(dialog.getByLabelText(/Service address/), { target: { value: '42 Galle Road, Colombo' } })
  fireEvent.change(dialog.getByLabelText(/Booking notes/), { target: { value: 'Ring bell twice' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Confirm appointment' }))
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(`customer/ai/actions/${proposalId}/confirm`, expect.objectContaining({
    body: { address: '42 Galle Road, Colombo', notes: 'Ring bell twice' },
  })))
  expect(await screen.findByRole('link', { name: 'View booking details' })).toBeTruthy()
  cleanup()

  // Dismiss flow
  api.post.mockResolvedValueOnce(undefined)
  mount(`/customer/assistant?conversation=${conv1.id}`)
  fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }))
  await screen.findByText(/This proposal was dismissed/)
  expect(api.post).toHaveBeenCalledWith(`customer/ai/actions/${proposalId}/dismiss`, expect.objectContaining({ auth: true }))
  cleanup()

  // Expired proposal flow
  api.get.mockImplementation(async (path) => {
    if (path === 'customer/ai/status') return { available: true, privacyNotice: 'Notice.' }
    if (path === 'customer/ai/conversations') return { items: [conv1], page: 0, size: 20, totalItems: 1, totalPages: 1 }
    if (path === `customer/ai/conversations/${conv1.id}`) return conv1
    if (path === `customer/ai/conversations/${conv1.id}/messages`) {
      return {
        page: 0, size: 20, totalItems: 1, totalPages: 1,
        items: [{
          sequence: 2, requestId: uuid(61), role: 'ASSISTANT', status: 'COMPLETE',
          content: 'A proposal is ready.', createdAt: '2032-03-01T08:01:00Z',
          metadata: { type: 'ACTION_PROPOSAL', facts: [], proposalId, appointmentMutationExecuted: false },
        }],
      }
    }
    if (path === `customer/ai/actions/${proposalId}`) return { ...sampleProposal, status: 'EXPIRED' }
    throw mockedError(404)
  })
  mount(`/customer/assistant?conversation=${conv1.id}`)
  expect(await screen.findByText('Proposal expired')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Review and confirm' })).toBeNull()
})

it('requires cancellation reason on CANCEL proposal and has no axe accessibility violations', async () => {
  const cancelProposal = { ...sampleProposal, type: 'CANCEL', bookingId, startsAt: null, snapshot: { ...sampleProposal.snapshot, originalStart: '2032-03-03T04:30:00Z' } }
  api.get.mockImplementation(async (path) => {
    if (path === 'customer/ai/status') return { available: true, privacyNotice: 'Notice.' }
    if (path === 'customer/ai/conversations') return { items: [conv1], page: 0, size: 20, totalItems: 1, totalPages: 1 }
    if (path === `customer/ai/conversations/${conv1.id}`) return conv1
    if (path === `customer/ai/conversations/${conv1.id}/messages`) {
      return {
        page: 0, size: 20, totalItems: 1, totalPages: 1,
        items: [{
          sequence: 2, requestId: uuid(62), role: 'ASSISTANT', status: 'COMPLETE',
          content: 'Cancellation proposal ready.', createdAt: '2032-03-01T09:01:00Z',
          metadata: { type: 'ACTION_PROPOSAL', facts: [{ type: 'SERVICE', data: sampleService }], proposalId, appointmentMutationExecuted: false },
        }],
      }
    }
    if (path === `customer/ai/actions/${proposalId}`) return cancelProposal
    throw mockedError(404)
  })
  api.post.mockResolvedValueOnce({ bookingId, status: 'CANCELLED', startsAt: '2032-03-03T04:30:00Z', endsAt: '2032-03-03T06:00:00Z', eventId: 2 })

  const { container } = mount(`/customer/assistant?conversation=${conv1.id}`)
  await screen.findByRole('button', { name: 'Review and cancel' })
  const results = await axe.run(container)
  expect(results.violations).toEqual([])

  fireEvent.click(screen.getByRole('button', { name: 'Review and cancel' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Confirm appointment cancellation' }))
  fireEvent.change(dialog.getByLabelText(/Cancellation reason/), { target: { value: 'Schedule conflict' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Confirm cancellation' }))
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(`customer/ai/actions/${proposalId}/confirm`, expect.objectContaining({
    body: { reason: 'Schedule conflict' },
  })))
  expect(await screen.findByText('Appointment cancelled')).toBeTruthy()
})

it('blocks ADMIN from /customer/assistant, confirms RESCHEDULE, and prevents duplicate confirm submissions', async () => {
  identity.current = { status: 'authenticated', role: 'ADMIN', user: customer, requireReauthentication }
  mount()
  expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeTruthy()
  cleanup()

  identity.current = { status: 'authenticated', role: 'CUSTOMER', user: customer, requireReauthentication }
  const rescheduleProposal = {
    ...sampleProposal,
    type: 'RESCHEDULE',
    bookingId,
    startsAt: '2032-03-04T06:00:00Z',
    snapshot: { ...sampleProposal.snapshot, originalStart: '2032-03-03T04:30:00Z', originalStatus: 'CONFIRMED', originalEvent: 1 },
  }
  const pendingConfirm = deferred()
  api.get.mockImplementation(async (path) => {
    if (path === 'customer/ai/status') return { available: true, privacyNotice: 'Notice.' }
    if (path === 'customer/ai/conversations') return { items: [conv1], page: 0, size: 20, totalItems: 1, totalPages: 1 }
    if (path === `customer/ai/conversations/${conv1.id}`) return conv1
    if (path === `customer/ai/conversations/${conv1.id}/messages`) {
      return {
        page: 0, size: 20, totalItems: 1, totalPages: 1,
        items: [{
          sequence: 2, requestId: uuid(63), role: 'ASSISTANT', status: 'COMPLETE',
          content: 'Reschedule proposal ready.', createdAt: '2032-03-01T09:01:00Z',
          metadata: { type: 'ACTION_PROPOSAL', facts: [], proposalId, appointmentMutationExecuted: false },
        }],
      }
    }
    if (path === `customer/ai/actions/${proposalId}`) return rescheduleProposal
    throw mockedError(404)
  })
  api.post.mockReturnValueOnce(pendingConfirm.promise)

  mount(`/customer/assistant?conversation=${conv1.id}`)
  fireEvent.click(await screen.findByRole('button', { name: 'Review and confirm' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Confirm rescheduled appointment' }))
  fireEvent.change(dialog.getByLabelText(/Service address/), { target: { value: '15 Park Street, Colombo' } })
  const confirmButton = dialog.getByRole('button', { name: 'Confirm appointment' })
  fireEvent.click(confirmButton)
  fireEvent.click(confirmButton)
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(api.post).toHaveBeenCalledWith(`customer/ai/actions/${proposalId}/confirm`, expect.objectContaining({
    body: { address: '15 Park Street, Colombo' },
  }))

  pendingConfirm.resolve({
    bookingId, status: 'PENDING', startsAt: '2032-03-04T06:00:00Z', endsAt: '2032-03-04T07:30:00Z', eventId: 2,
  })
  expect(await screen.findByText('Appointment pending')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'View booking details' }).getAttribute('href')).toBe(`/customer/bookings/${bookingId}`)
})

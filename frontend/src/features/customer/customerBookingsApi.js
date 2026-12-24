import { api } from '@/features/auth/authSession'
import { validatedBooking } from '@/features/bookings/bookingApi'
import { isResourceId } from '@/features/services/serviceQueryParams'
import { ApiError } from '@/lib/apiClient'

export async function loadAppointments(key, signal) {
  const [ownerId, query] = JSON.parse(key)
  const data = await api.get('customer/bookings', { auth: true, expectedUserId: ownerId, query, signal })
  if (!Array.isArray(data?.items) || !Number.isSafeInteger(data.totalItems) || data.totalItems < 0 ||
      !Number.isSafeInteger(data.totalPages) || data.totalPages < 0 || data.page !== (query.page ?? 0)) {
    throw new ApiError('protocol', 'Invalid appointment list.')
  }
  return { ...data, items: data.items.map(booking => validatedBooking({ booking }, ownerId)) }
}

export async function loadOverview(ownerId, signal) {
  const list = query => loadAppointments(JSON.stringify([ownerId, query]), signal)
  const [upcoming, pending, confirmed, completed, recent] = await Promise.all([
    list({ upcoming: true, direction: 'asc', size: 1 }),
    list({ status: 'PENDING', size: 1 }),
    list({ status: 'CONFIRMED', size: 1 }),
    list({ status: 'COMPLETED', size: 1 }),
    list({ sort: 'updatedAt', size: 4 }),
  ])
  return { upcoming, pending, confirmed, completed, recent }
}

function detail(data, bookingId, ownerId) {
  const booking = validatedBooking(data, ownerId, bookingId)
  if (!Array.isArray(data.events)) throw new ApiError('protocol', 'Invalid appointment history.')
  return { booking, events: data.events }
}

export async function loadAppointment(key, signal) {
  const [ownerId, bookingId] = JSON.parse(key)
  if (!isResourceId(bookingId)) throw new ApiError('http', 'Appointment not found.', { status: 404 })
  const data = await api.get(`customer/bookings/${bookingId}`, { auth: true, expectedUserId: ownerId, signal })
  return detail(data, bookingId, ownerId)
}

export async function updateAppointment({ ownerId, bookingId, action, body, signal }) {
  const data = await api.patch(`customer/bookings/${bookingId}/${action}`, {
    auth: true, expectedUserId: ownerId, body, signal,
  })
  return detail(data, bookingId, ownerId)
}

export function canChangeAppointment(booking, now = Date.now()) {
  return Date.parse(booking.startsAt) > now && (booking.status === 'CONFIRMED' ||
    (booking.status === 'PENDING' && Date.parse(booking.pendingExpiresAt) > now))
}

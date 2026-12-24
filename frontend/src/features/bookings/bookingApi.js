import { api } from '@/features/auth/authSession'
import { ApiError } from '@/lib/apiClient'
import { isResourceId } from '@/features/services/serviceQueryParams'
import { loadServiceDetails } from '@/features/services/servicesApi'
import { getAvailability } from '@/features/availability/availabilityApi'
import { serviceSnapshot } from './bookingFlowStore'

export const statuses = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED']

export function sameTerms(first, second) {
  return JSON.stringify(first) === JSON.stringify(second)
}

export async function loadBookingReview(key, signal) {
  const selection = JSON.parse(key)
  const [service, availability] = await Promise.all([
    loadServiceDetails(selection.serviceId, signal),
    getAvailability(selection.serviceId, selection.date, selection.date, signal),
  ])
  if (service.providerId !== selection.providerId || availability.timeZone !== selection.timeZone ||
      service.durationMinutes !== selection.durationMinutes || availability.durationMinutes !== selection.durationMinutes ||
      Date.parse(selection.startsAt) <= Date.now() ||
      !availability.slots.some(slot => slot.startsAt === selection.startsAt && slot.endsAt === selection.endsAt)) {
    throw new ApiError('http', 'Appointment unavailable.', { status: 409, code: 'SLOT_UNAVAILABLE' })
  }
  return serviceSnapshot(service)
}

export function buildBookingPayload(selection, snapshot, address, notes) {
  const errors = {}
  if (snapshot.deliveryMode === 'ON_SITE' && !address.trim()) errors.customerAddress = 'Enter the appointment address.'
  if (address.length > 500) errors.customerAddress = 'Use no more than 500 characters.'
  if (notes.length > 1000) errors.customerNotes = 'Use no more than 1000 characters.'
  const payload = { serviceId: selection.serviceId, startsAt: selection.startsAt }
  if (snapshot.deliveryMode === 'ON_SITE' && address.trim()) payload.customerAddress = address.trim()
  if (notes.trim()) payload.customerNotes = notes.trim()
  return { payload, errors }
}

export function validatedBooking(data, ownerId, bookingId) {
  const booking = data?.booking
  if (!booking || !isResourceId(booking.id) || booking.customerId !== ownerId ||
      (bookingId && booking.id !== bookingId) ||
      !isResourceId(booking.serviceId) || !isResourceId(booking.providerId) ||
      !statuses.includes(booking.status) || typeof booking.serviceName !== 'string' ||
      !Number.isFinite(Date.parse(booking.startsAt)) || !Number.isFinite(Date.parse(booking.endsAt)) ||
      Date.parse(booking.endsAt) <= Date.parse(booking.startsAt) ||
      !Number.isInteger(booking.durationMinutes) || booking.durationMinutes <= 0 ||
      booking.price == null || !Number.isFinite(Number(booking.price)) ||
      typeof booking.currency !== 'string' || !/^[A-Z]{3}$/.test(booking.currency)) {
    throw new ApiError('protocol', 'Invalid booking response.')
  }
  return booking
}

export async function createBooking(payload, key, ownerId, signal) {
  const data = await api.post('customer/bookings', {
    auth: true, expectedUserId: ownerId, idempotencyKey: key, body: payload, signal,
  })
  const booking = validatedBooking(data, ownerId)
  if (booking.serviceId !== payload.serviceId || Date.parse(booking.startsAt) !== Date.parse(payload.startsAt)) {
    throw new ApiError('protocol', 'Invalid booking response.')
  }
  return booking
}

export async function loadBookingResult(key, signal) {
  const [bookingId, ownerId] = JSON.parse(key)
  if (!isResourceId(bookingId) || !isResourceId(ownerId)) throw new ApiError('http', 'Booking not found.', { status: 404 })
  return validatedBooking(await api.get('customer/bookings/' + bookingId, {
    auth: true, expectedUserId: ownerId, signal,
  }), ownerId, bookingId)
}

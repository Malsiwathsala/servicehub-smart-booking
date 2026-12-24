import { api } from '@/features/auth/authSession'
import { validatedBooking } from '@/features/bookings/bookingApi'
import { isResourceId } from '@/features/services/serviceQueryParams'
import { ApiError } from '@/lib/apiClient'

export function owned(method, path, userId, options = {}) {
  return api[method](`provider/${path}`, { ...options, auth: true, expectedUserId: userId })
}

const invalid = () => new ApiError('protocol', 'Unexpected provider response.')

export function checkProfile(profile, userId) {
  if (!isResourceId(profile?.id) || profile.userId !== userId) throw invalid()
  return profile
}

export async function loadProfile(userId, signal) {
  try { return checkProfile(await owned('get', 'profile', userId, { signal }), userId) } catch (error) {
    if (error.status === 404 && error.code === 'PROVIDER_PROFILE_NOT_FOUND') return null
    throw error
  }
}

export async function loadSchedule(userId, signal) {
  return owned('get', 'availability', userId, { signal })
}

function checkOwned(item, providerId, id) {
  if (!isResourceId(item?.id) || item.providerId !== providerId || (id && item.id !== id)) throw invalid()
  return item
}

function checkPage(data) {
  if (!Array.isArray(data?.items) || !Number.isSafeInteger(data.totalItems) || data.totalItems < 0 ||
      !Number.isInteger(data.totalPages) || data.totalPages < 0) throw invalid()
  return data
}

export async function loadProviderPage(key, signal) {
  const [userId, providerId, path, query] = JSON.parse(key)
  const data = checkPage(await owned('get', path, userId, { query, signal }))
  if (path === 'services' || path === 'bookings') {
    for (const item of data.items) {
      checkOwned(item, providerId)
      if (path === 'bookings') validatedBooking({ booking: item }, item.customerId)
    }
  }
  return data
}

export async function loadProviderOverview(key, signal) {
  const [userId, providerId] = JSON.parse(key)
  const list = (path, query) => loadProviderPage(JSON.stringify([userId, providerId, path, query]), signal)
  const [services, schedule, pending, confirmed, upcoming, completed, recent] = await Promise.all([
    list('services', { size: 6 }), loadSchedule(userId, signal), list('bookings', { status: 'PENDING', size: 1 }),
    list('bookings', { status: 'CONFIRMED', size: 1 }), list('bookings', { upcoming: true, size: 1 }),
    list('bookings', { status: 'COMPLETED', size: 1 }), list('bookings', { sort: 'updatedAt', direction: 'desc', size: 4 }),
  ])
  return { services, schedule, pending, confirmed, upcoming, completed, recent }
}

export async function loadOwnedService(key, signal) {
  const [userId, providerId, id] = JSON.parse(key)
  if (!isResourceId(id)) throw new ApiError('http', 'Service not found.', { status: 404 })
  return checkOwned(await owned('get', `services/${id}`, userId, { signal }), providerId, id)
}

export function checkAppointment(data, providerId, id) {
  checkOwned(data?.booking, providerId, id)
  if (!Array.isArray(data.events)) throw invalid()
  return { booking: validatedBooking(data, data.booking.customerId, id), events: data.events }
}

export async function loadProviderAppointment(key, signal) {
  const [userId, providerId, id] = JSON.parse(key)
  if (!isResourceId(id)) throw new ApiError('http', 'Appointment not found.', { status: 404 })
  return checkAppointment(await owned('get', `bookings/${id}`, userId, { signal }), providerId, id)
}

export function eligibleActions(booking, now = Date.now()) {
  const future = Date.parse(booking.startsAt) > now
  if (booking.status === 'PENDING' && future && Date.parse(booking.pendingExpiresAt) > now) return ['confirm', 'reject', 'cancel']
  if (booking.status === 'CONFIRMED') {
    if (future) return ['cancel']
    if (Date.parse(booking.endsAt) <= now) return ['complete']
  }
  return []
}

import { api } from '@/features/auth/authSession'
import { ApiError } from '@/lib/apiClient'
import { isResourceId } from '@/features/services/serviceQueryParams'
import { addDays, dateInTimeZone, isCalendarDate } from './appointmentDateUtils'

const instantPattern = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-]\d{2}:[0-5]\d)$/

function invalidResponse() {
  return new ApiError('protocol', 'Invalid appointment availability response.')
}

function validInstant(value) {
  return typeof value === 'string' && instantPattern.test(value) &&
    isCalendarDate(value.slice(0, 10)) && Number.isFinite(Date.parse(value))
}

export function normalizeAvailability(data, serviceId, from, to) {
  if (!data || typeof data.serviceId !== 'string' || data.serviceId.toLowerCase() !== serviceId.toLowerCase() ||
      data.from !== from || data.to !== to || typeof data.timeZone !== 'string' || !data.timeZone ||
      !Number.isInteger(data.intervalMinutes) || data.intervalMinutes < 1 || data.intervalMinutes > 60 ||
      !Number.isInteger(data.durationMinutes) || data.durationMinutes < 1 || data.durationMinutes > 1440 ||
      !Array.isArray(data.slots)) throw invalidResponse()
  try {
    dateInTimeZone(Date.now(), data.timeZone)
  } catch {
    throw invalidResponse()
  }
  const unique = new Map()
  for (const slot of data.slots) {
    if (!validInstant(slot?.startsAt) || !validInstant(slot?.endsAt)) throw invalidResponse()
    const start = Date.parse(slot.startsAt)
    const end = Date.parse(slot.endsAt)
    const localDate = dateInTimeZone(start, data.timeZone)
    if (end - start !== data.durationMinutes * 60000 || localDate < from || localDate > to) throw invalidResponse()
    // Distinct UTC instants remain distinct even when a local hour repeats.
    const key = start + ':' + end
    if (!unique.has(key)) unique.set(key, { startsAt: slot.startsAt, endsAt: slot.endsAt })
  }
  return {
    serviceId: data.serviceId, timeZone: data.timeZone, from, to,
    intervalMinutes: data.intervalMinutes, durationMinutes: data.durationMinutes,
    slots: Array.from(unique.values()).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
  }
}

export async function getAvailability(serviceId, from, to, signal) {
  if (!isResourceId(serviceId)) throw new ApiError('http', 'Service not found.', { status: 404 })
  if (!isCalendarDate(from) || !isCalendarDate(to) || from > to || to > addDays(from, 30)) {
    throw new ApiError('protocol', 'Invalid availability date range.', { code: 'INVALID_DATE_RANGE' })
  }
  const data = await api.get('services/' + serviceId + '/availability', { query: { from, to }, signal })
  return normalizeAvailability(data, serviceId, from, to)
}

export async function loadInitialAvailability(serviceId, signal) {
  // The public service DTO has no scheduling timezone. Discover it using a
  // single UTC calendar date, then request the provider's today if different.
  const anchor = dateInTimeZone(Date.now(), 'UTC')
  const initial = await getAvailability(serviceId, anchor, anchor, signal)
  const today = dateInTimeZone(Date.now(), initial.timeZone)
  return today === anchor ? initial : getAvailability(serviceId, today, today, signal)
}

export function loadSelectedDay(key, signal) {
  const [serviceId, date] = JSON.parse(key)
  return getAvailability(serviceId, date, date, signal)
}

export async function loadPageAvailability(key, signal) {
  const [serviceId, requestedDate] = JSON.parse(key)
  if (!isCalendarDate(requestedDate)) return loadInitialAvailability(serviceId, signal)
  const initial = await getAvailability(serviceId, requestedDate, requestedDate, signal)
  const today = dateInTimeZone(Date.now(), initial.timeZone)
  return requestedDate < today ? getAvailability(serviceId, today, today, signal) : initial
}

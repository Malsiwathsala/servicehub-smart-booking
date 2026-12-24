import { normalizeAvailability } from '@/features/availability/availabilityApi'
import { isCalendarDate } from '@/features/availability/appointmentDateUtils'
import { isResourceId } from '@/features/services/serviceQueryParams'
import { ApiError } from '@/lib/apiClient'

export const BOOKING_STORAGE_KEY = 'serviva.booking.flow.v1'
const DRAFT_TTL = 30 * 60 * 1000
const VERSION = 1

function storageError() {
  return new ApiError('protocol', 'Booking recovery storage is unavailable or invalid.', { code: 'BOOKING_STORAGE' })
}

export function serviceSnapshot(service) {
  const price = Number(service.price)
  if (!isResourceId(service.providerId) || typeof service.name !== 'string' ||
      typeof service.providerName !== 'string' || service.price == null || !Number.isFinite(price) || price <= 0 ||
      typeof service.currency !== 'string' || !/^[A-Z]{3}$/.test(service.currency) ||
      !Number.isInteger(service.durationMinutes) || service.durationMinutes < 1 || service.durationMinutes > 1440 ||
      !['ON_SITE', 'AT_PROVIDER', 'ONLINE'].includes(service.deliveryMode) ||
      (service.serviceLocation != null && typeof service.serviceLocation !== 'string')) throw storageError()
  return {
    providerId: service.providerId, name: service.name, providerName: service.providerName,
    price, currency: service.currency, durationMinutes: service.durationMinutes,
    deliveryMode: service.deliveryMode, serviceLocation: service.serviceLocation || null,
  }
}

function validateSelection(value) {
  if (!value || !isResourceId(value.serviceId) || !isResourceId(value.providerId) || !isCalendarDate(value.date)) throw storageError()
  const data = normalizeAvailability({
    serviceId: value.serviceId, from: value.date, to: value.date, timeZone: value.timeZone,
    durationMinutes: value.durationMinutes, intervalMinutes: 1,
    slots: [{ startsAt: value.startsAt, endsAt: value.endsAt }],
  }, value.serviceId, value.date, value.date)
  return {
    serviceId: value.serviceId, providerId: value.providerId, date: value.date,
    startsAt: data.slots[0].startsAt, endsAt: data.slots[0].endsAt,
    timeZone: data.timeZone, durationMinutes: data.durationMinutes,
  }
}

function validateFlow(flow) {
  if (!flow || flow.version !== VERSION || !['draft', 'attempt', 'completed'].includes(flow.kind) ||
      !isResourceId(flow.draftId) || !Number.isSafeInteger(flow.createdAt) || flow.createdAt <= 0 ||
      (flow.ownerId !== null && !isResourceId(flow.ownerId))) throw storageError()
  const selection = validateSelection(flow.selection)
  const snapshot = serviceSnapshot(flow.snapshot)
  if (snapshot.providerId !== selection.providerId || (flow.kind !== 'draft' && !flow.ownerId)) throw storageError()
  const result = {
    version: VERSION, kind: flow.kind, draftId: flow.draftId, createdAt: flow.createdAt,
    ownerId: flow.ownerId, selection, snapshot,
  }
  if (flow.kind === 'attempt') {
    if (!isResourceId(flow.key) || !/^[0-9a-f]{64}$/.test(flow.digest) ||
        !['sending', 'uncertain', 'authentication', 'blocked'].includes(flow.reason)) throw storageError()
    Object.assign(result, { key: flow.key, digest: flow.digest, reason: flow.reason })
  }
  if (flow.kind === 'completed') {
    if (!isResourceId(flow.bookingId)) throw storageError()
    result.bookingId = flow.bookingId
  }
  return result
}

export function readBookingFlow() {
  try {
    const stored = sessionStorage.getItem(BOOKING_STORAGE_KEY)
    return stored ? validateFlow(JSON.parse(stored)) : null
  } catch {
    throw storageError()
  }
}

export function writeBookingFlow(flow) {
  const validated = validateFlow(flow)
  try {
    sessionStorage.setItem(BOOKING_STORAGE_KEY, JSON.stringify(validated))
  } catch {
    throw storageError()
  }
  return validated
}

export function clearBookingFlow(draftId) {
  if (readBookingFlow()?.draftId !== draftId) return
  try {
    sessionStorage.removeItem(BOOKING_STORAGE_KEY)
  } catch {
    throw storageError()
  }
}

export function isDraftExpired(draft, now = Date.now()) {
  return draft.createdAt > now || now - draft.createdAt >= DRAFT_TTL || Date.parse(draft.selection.startsAt) <= now
}

export function startBookingDraft(service, selection, ownerId = null) {
  const current = readBookingFlow()
  if (current?.kind === 'attempt') {
    throw new ApiError('protocol', 'An unresolved booking attempt must be recovered first.', { code: 'UNRESOLVED_BOOKING' })
  }
  const validated = validateSelection(selection)
  if (validated.serviceId !== service.id || validated.providerId !== service.providerId ||
      Date.parse(validated.startsAt) <= Date.now()) throw storageError()
  return writeBookingFlow({
    version: VERSION, kind: 'draft', draftId: crypto.randomUUID(), createdAt: Date.now(),
    ownerId, selection: validated, snapshot: serviceSnapshot(service),
  })
}

export function updateBookingDraft(draftId, ownerId, snapshot) {
  const flow = readBookingFlow()
  if (flow?.kind !== 'draft' || flow.draftId !== draftId || (flow.ownerId !== null && flow.ownerId !== ownerId)) throw storageError()
  return writeBookingFlow({ ...flow, ownerId, snapshot: snapshot || flow.snapshot })
}

export function matchingContext(flow, booking, ownerId) {
  return flow?.kind === 'completed' && flow.ownerId === ownerId && flow.bookingId === booking.id &&
    flow.selection.serviceId === booking.serviceId && flow.selection.providerId === booking.providerId &&
    Date.parse(flow.selection.startsAt) === Date.parse(booking.startsAt) &&
    Date.parse(flow.selection.endsAt) === Date.parse(booking.endsAt) ? flow.selection : null
}

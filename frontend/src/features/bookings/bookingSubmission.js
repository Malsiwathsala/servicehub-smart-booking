import { ApiError } from '@/lib/apiClient'
import { createBooking } from './bookingApi'
import { clearBookingFlow, isDraftExpired, readBookingFlow, writeBookingFlow } from './bookingFlowStore'

let activeSubmission

async function payloadDigest(key, payload) {
  const bytes = new TextEncoder().encode(key + ':' + JSON.stringify(payload))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

function matchingAttempt(attempt) {
  const current = readBookingFlow()
  return current?.kind === 'attempt' && current.key === attempt.key && current.ownerId === attempt.ownerId ? current : null
}

export function confirmedConflict(error) {
  return error?.status === 404 || (error?.status === 409 && error.code === 'SLOT_UNAVAILABLE')
}

export async function submitBooking(draftId, ownerId, payload) {
  let flow = readBookingFlow()
  if (!flow || flow.draftId !== draftId || flow.ownerId !== ownerId) {
    throw new ApiError('cancelled', 'The booking account or selection changed.', { code: 'ACCOUNT_CHANGED' })
  }
  if (flow.kind === 'completed') return flow
  if (payload.serviceId !== flow.selection.serviceId || payload.startsAt !== flow.selection.startsAt) {
    throw new ApiError('protocol', 'The appointment request does not match the selected slot.', { code: 'ATTEMPT_MISMATCH' })
  }
  if (flow.kind === 'draft' && isDraftExpired(flow)) {
    throw new ApiError('http', 'Appointment selection expired.', { status: 409, code: 'SLOT_UNAVAILABLE' })
  }
  if (flow.kind === 'attempt' && flow.reason === 'blocked') {
    throw new ApiError('protocol', 'This attempt cannot be safely replayed.', { code: 'IDEMPOTENCY_CONFLICT' })
  }
  const key = flow.kind === 'attempt' ? flow.key : crypto.randomUUID()
  const digest = await payloadDigest(key, payload)
  flow = readBookingFlow()
  if (!flow || flow.draftId !== draftId || flow.ownerId !== ownerId) {
    throw new ApiError('cancelled', 'The booking account or selection changed.', { code: 'ACCOUNT_CHANGED' })
  }
  if (flow.kind === 'completed') return flow
  const replaying = flow.kind === 'attempt'
  if (flow.kind === 'attempt') {
    if (flow.key !== key || flow.digest !== digest || flow.reason === 'blocked') {
      throw new ApiError('protocol', 'Use the original appointment request details to recover this attempt.', { code: 'ATTEMPT_MISMATCH' })
    }
  } else {
    if (isDraftExpired(flow)) throw new ApiError('http', 'Appointment selection expired.', { status: 409, code: 'SLOT_UNAVAILABLE' })
    flow = writeBookingFlow({ ...flow, kind: 'attempt', key, digest, reason: 'sending' })
  }
  if (activeSubmission) {
    if (activeSubmission.key === key && activeSubmission.ownerId === ownerId) return activeSubmission.promise
    throw new ApiError('protocol', 'Another appointment request is still processing.', { code: 'BOOKING_BUSY' })
  }
  const previouslyUncertain = replaying && flow.reason !== 'authentication'
  const attempt = writeBookingFlow({ ...flow, reason: 'sending' })
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20000)
  const promise = (async () => {
    try {
      const booking = await createBooking(payload, key, ownerId, controller.signal)
      if (booking.providerId !== attempt.selection.providerId) throw new ApiError('protocol', 'Invalid booking response.')
      const completed = { ...attempt, kind: 'completed', bookingId: booking.id }
      if (matchingAttempt(attempt)) {
        try { return writeBookingFlow(completed) } catch {
          // The backend result is verified even if storage becomes unavailable.
          return completed
        }
      }
      return completed
    } catch (error) {
      const current = matchingAttempt(attempt)
      if (current) {
        if (confirmedConflict(error)) clearBookingFlow(current.draftId)
        else if (error.status === 400) writeBookingFlow({ ...current, kind: 'draft' })
        else if (error.code === 'IDEMPOTENCY_CONFLICT') writeBookingFlow({ ...current, reason: 'blocked' })
        else writeBookingFlow({
          ...current,
          reason: error.status === 401 && !previouslyUncertain ? 'authentication' : 'uncertain',
        })
      }
      throw error
    } finally {
      clearTimeout(timeout)
      activeSubmission = undefined
    }
  })()
  activeSubmission = { key, ownerId, promise }
  return promise
}

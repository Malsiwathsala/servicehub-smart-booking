import { api } from '@/features/auth/authSession'
import { ApiError } from '@/lib/apiClient'

const ROOT = 'customer/ai'
export const MAX_MESSAGE_LENGTH = 1500
export const MAX_TITLE_LENGTH = 100

export function createRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  const bytes = new Uint8Array(16)
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function validatePage(data, expectedPage) {
  if (!Array.isArray(data?.items) || !Number.isSafeInteger(data.totalItems) || data.totalItems < 0 ||
      !Number.isSafeInteger(data.totalPages) || data.totalPages < 0 ||
      (expectedPage !== undefined && data.page !== expectedPage)) {
    throw new ApiError('protocol', 'Invalid assistant response.')
  }
  return data
}

function validateConversation(data) {
  if (!data || typeof data.id !== 'string' || typeof data.title !== 'string') {
    throw new ApiError('protocol', 'Invalid conversation response.')
  }
  return data
}

function validateMessage(data) {
  if (!data || typeof data.role !== 'string' || typeof data.content !== 'string' || !Number.isSafeInteger(data.sequence)) {
    throw new ApiError('protocol', 'Invalid assistant message response.')
  }
  return data
}

function validateProposal(data) {
  if (!data || typeof data.id !== 'string' || !['CREATE', 'CANCEL', 'RESCHEDULE'].includes(data.type) ||
      typeof data.status !== 'string' || !data.snapshot?.terms) {
    throw new ApiError('protocol', 'Invalid appointment proposal response.')
  }
  return data
}

export async function getAssistantStatus(ownerId, signal) {
  const data = await api.get(`${ROOT}/status`, { auth: true, expectedUserId: ownerId, signal })
  if (typeof data?.available !== 'boolean') {
    throw new ApiError('protocol', 'Invalid assistant status response.')
  }
  return {
    available: data.available,
    privacyNotice: typeof data.privacyNotice === 'string'
      ? data.privacyNotice
      : 'Chat text is sent to Google Gemini. Keep addresses, credentials, payment information and private details out of chat.',
  }
}

export async function listConversations(ownerId, { page = 0, size = 20, signal } = {}) {
  const data = await api.get(`${ROOT}/conversations`, { auth: true, expectedUserId: ownerId, query: { page, size }, signal })
  const valid = validatePage(data, page)
  return { ...valid, items: valid.items.map(validateConversation) }
}

export async function createConversation(ownerId, { title, signal } = {}) {
  const body = title && title.trim() ? { title: title.trim() } : {}
  return validateConversation(await api.post(`${ROOT}/conversations`, { auth: true, expectedUserId: ownerId, body, signal }))
}

export async function getConversation(ownerId, conversationId, signal) {
  return validateConversation(await api.get(`${ROOT}/conversations/${conversationId}`, { auth: true, expectedUserId: ownerId, signal }))
}

export async function renameConversation(ownerId, conversationId, title, signal) {
  return validateConversation(await api.patch(`${ROOT}/conversations/${conversationId}`, {
    auth: true, expectedUserId: ownerId, body: { title: title.trim() }, signal,
  }))
}

export async function deleteConversation(ownerId, conversationId, signal) {
  await api.delete(`${ROOT}/conversations/${conversationId}`, { auth: true, expectedUserId: ownerId, signal })
}

export async function listMessages(ownerId, conversationId, { page = 0, size = 20, signal } = {}) {
  const data = await api.get(`${ROOT}/conversations/${conversationId}/messages`, {
    auth: true, expectedUserId: ownerId, query: { page, size }, signal,
  })
  const valid = validatePage(data, page)
  return { ...valid, items: valid.items.map(validateMessage) }
}

export async function sendMessage(ownerId, conversationId, { requestId, message, signal }) {
  return validateMessage(await api.post(`${ROOT}/conversations/${conversationId}/messages`, {
    auth: true, expectedUserId: ownerId, body: { requestId, message }, signal,
  }))
}

export async function getActionProposal(ownerId, proposalId, signal) {
  return validateProposal(await api.get(`${ROOT}/actions/${proposalId}`, { auth: true, expectedUserId: ownerId, signal }))
}

export async function confirmActionProposal(ownerId, proposalId, { address, notes, reason, signal } = {}) {
  const body = {}
  if (address && address.trim()) body.address = address.trim()
  if (notes && notes.trim()) body.notes = notes.trim()
  if (reason && reason.trim()) body.reason = reason.trim()
  const data = await api.post(`${ROOT}/actions/${proposalId}/confirm`, {
    auth: true, expectedUserId: ownerId, body, signal,
  })
  if (!data || typeof data.bookingId !== 'string' || typeof data.status !== 'string') {
    throw new ApiError('protocol', 'Invalid appointment confirmation response.')
  }
  return data
}

export async function dismissActionProposal(ownerId, proposalId, signal) {
  await api.post(`${ROOT}/actions/${proposalId}/dismiss`, { auth: true, expectedUserId: ownerId, signal })
}

export function formatAssistantError(error, context = 'general') {
  if (error?.kind === 'cancelled') return null
  if (error?.kind === 'network') {
    return {
      message: 'Unable to reach Serviva right now. Check your connection and try again.',
      retryMode: 'same',
      refreshable: context === 'message',
    }
  }
  if (error?.status === 401) {
    return {
      message: 'Your session expired. Sign in again to continue.',
      retryMode: 'reauth',
      refreshable: false,
    }
  }
  if (error?.status === 403) {
    return {
      message: 'This assistant is available only for active customer accounts.',
      retryMode: 'none',
      refreshable: false,
    }
  }
  if (error?.status === 404) {
    return {
      message: context === 'action'
        ? 'This appointment proposal is no longer available.'
        : 'This conversation could not be found. It may have been deleted.',
      retryMode: 'none',
      refreshable: false,
    }
  }
  if (error?.status === 400 || error?.code === 'AI_INVALID_INPUT') {
    return {
      message: context === 'message'
        ? 'Your message could not be accepted. Keep it under 1,500 characters and remove emails, passwords, card numbers, addresses, or private notes.'
        : 'Please review the entered details and try again.',
      retryMode: 'edit',
      refreshable: false,
    }
  }
  if (error?.status === 409) {
    if (context === 'action') {
      return {
        message: 'This proposal expired, was already processed, or the service/appointment changed. Refresh to check its latest state or request a new proposal.',
        retryMode: 'refresh',
        refreshable: true,
      }
    }
    return {
      message: 'A reply is already in progress or this request could not be retried with the same identifier. Refresh the conversation or send as a new message.',
      retryMode: 'fresh',
      refreshable: true,
    }
  }
  if (error?.code === 'AI_BUSY') {
    return {
      message: 'The assistant is currently handling other requests. Please wait a moment and try again.',
      retryMode: 'fresh',
      refreshable: false,
    }
  }
  if (error?.status === 429 || error?.code === 'AI_RATE_LIMIT') {
    return {
      message: error.retryAfter
        ? `Assistant usage limit reached. Please try again in about ${error.retryAfter} seconds.`
        : 'Assistant usage limit reached. Please wait before sending another message.',
      retryMode: 'fresh',
      refreshable: false,
    }
  }
  if (error?.code === 'AI_QUOTA') {
    return {
      message: 'The AI provider quota is temporarily exhausted. Ordinary service browsing and booking remain available.',
      retryMode: 'fresh',
      refreshable: false,
    }
  }
  if (error?.status === 503 || error?.code === 'AI_UNAVAILABLE') {
    return {
      message: 'AI generation is currently unavailable. Your saved conversations and existing booking options remain available.',
      retryMode: 'fresh',
      refreshable: false,
    }
  }
  if (error?.status === 504 || error?.code === 'AI_TIMEOUT') {
    return {
      message: 'The assistant took too long to respond. Refresh the conversation before sending a new attempt.',
      retryMode: 'fresh',
      refreshable: true,
    }
  }
  if (error?.status === 502) {
    return {
      message: 'The assistant could not complete a valid response. Please rephrase your request and try again.',
      retryMode: 'fresh',
      refreshable: false,
    }
  }
  return {
    message: 'Something went wrong while communicating with the assistant. Please try again.',
    retryMode: context === 'message' ? 'same' : 'none',
    refreshable: context === 'message',
  }
}

export function formatTimestamp(value, timeZone) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return new Intl.DateTimeFormat('en-LK', {
      dateStyle: 'medium',
      timeStyle: 'short',
      ...(timeZone ? { timeZone } : {}),
    }).format(date)
  } catch {
    return new Intl.DateTimeFormat('en-LK', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
  }
}

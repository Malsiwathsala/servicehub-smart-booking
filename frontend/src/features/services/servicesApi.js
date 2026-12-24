import { api } from '@/features/auth/authSession'
import { ApiError } from '@/lib/apiClient'
import { PAGE_SIZE, parseServiceQuery, isResourceId } from './serviceQueryParams'

function pageResponse(data) {
  if (!Array.isArray(data?.items) || !Number.isInteger(data.page) || !Number.isInteger(data.size) ||
      !Number.isSafeInteger(data.totalItems) || data.totalItems < 0 ||
      !Number.isInteger(data.totalPages) || data.totalPages < 0) {
    throw new ApiError('protocol', 'Invalid catalog response.')
  }
  return data
}

async function browseServices(query, signal) {
  return pageResponse(await api.get('services', { query, signal }))
}

export async function loadServices(search, signal) {
  const { query } = parseServiceQuery(new URLSearchParams(search))
  const filters = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== ''))
  return browseServices({ ...filters, size: PAGE_SIZE }, signal)
}

export async function loadCategories(_key, signal) {
  const items = []
  let page = 0
  let totalPages
  do {
    const result = pageResponse(await api.get('categories', { query: { page, size: 100 }, signal }))
    items.push(...result.items)
    totalPages = result.totalPages
    page++
  } while (page < totalPages)
  return items
}

function requireResourceId(id) {
  if (!isResourceId(id)) throw new ApiError('http', 'Resource not found.', { status: 404 })
}

async function loadResource(path, id, signal) {
  requireResourceId(id)
  const data = await api.get(path + '/' + id, { signal })
  if (!data || typeof data !== 'object' || typeof data.id !== 'string' ||
      data.id.toLowerCase() !== id.toLowerCase()) {
    throw new ApiError('protocol', 'Invalid public resource response.')
  }
  return data
}

export function loadServiceDetails(id, signal) {
  return loadResource('services', id, signal)
}

export function loadProviderProfile(id, signal) {
  return loadResource('providers', id, signal)
}

export const PROVIDER_PREVIEW_SIZE = 6

export function loadProviderServices(id, signal) {
  requireResourceId(id)
  return browseServices({
    providerId: id, page: 0, size: PROVIDER_PREVIEW_SIZE, sort: 'createdAt', direction: 'desc',
  }, signal)
}

import { api } from '@/features/auth/authSession'
import { ApiError } from '@/lib/apiClient'
import { PAGE_SIZE, parseServiceQuery } from './serviceQueryParams'

function pageResponse(data) {
  if (!Array.isArray(data?.items) || !Number.isInteger(data.page) || !Number.isInteger(data.size) ||
      !Number.isSafeInteger(data.totalItems) || data.totalItems < 0 ||
      !Number.isInteger(data.totalPages) || data.totalPages < 0) {
    throw new ApiError('protocol', 'Invalid catalog response.')
  }
  return data
}

export async function loadServices(search, signal) {
  const { query } = parseServiceQuery(new URLSearchParams(search))
  const filters = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== ''))
  return pageResponse(await api.get('services', { query: { ...filters, size: PAGE_SIZE }, signal }))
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

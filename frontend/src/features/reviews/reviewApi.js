import { useAuth } from '@/features/auth/AuthContext'
import { api } from '@/features/auth/authSession'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import { ApiError } from '@/lib/apiClient'

export function reviewRequest(method, path, userId, options = {}) {
  return api[method](path, userId ? { ...options, auth: true, expectedUserId: userId } : options)
}

async function load(key, signal) {
  const [path, userId, query] = JSON.parse(key)
  const data = await reviewRequest('get', path, userId, { query, signal })
  if (!data || (path.endsWith('/reviews') && !Array.isArray(data.items)) ||
      ((path.endsWith('/ratings') || path.endsWith('/summary')) && !Number.isSafeInteger(data.reviewCount))) {
    throw new ApiError('protocol', 'Unexpected review response.')
  }
  return data
}

export function useReviewResource(path, userId = null, query) {
  return useDiscoveryResource(path ? JSON.stringify([path, userId, query]) : null, load)
}

export function useReviewIdentity() {
  return useAuth().user.id
}

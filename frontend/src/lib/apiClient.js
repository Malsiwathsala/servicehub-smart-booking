import { API_BASE_URL } from './config'

const messages = {
  400: 'Invalid request.', 401: 'Authentication required.', 403: 'Access denied.',
  404: 'Resource not found.', 409: 'Request conflicts with existing data.',
  429: 'Too many requests. Try again later.',
}

export class ApiError extends Error {
  constructor(kind, message, { status, code, errors = [], requestId, retryAfter } = {}) {
    super(message)
    this.name = 'ApiError'
    Object.assign(this, { kind, status, code, errors, requestId, retryAfter })
  }
}

function endpoint(baseUrl, path, query) {
  const base = new URL(baseUrl + '/', window.location.origin)
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new ApiError('protocol', 'Invalid API configuration.')
  }
  if (typeof path !== 'string' || /[:\\?#%\u0000-\u0020]/.test(path) || path.startsWith('//') ||
      path.split('/').some(part => part === '.' || part === '..')) {
    throw new ApiError('protocol', 'Invalid API path.')
  }
  const relative = path.replace(/^\//, '').replace(/^api\//, '')
  const url = new URL(relative, base)
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
    throw new ApiError('protocol', 'Invalid API path.')
  }
  for (const [key, value] of Object.entries(query || {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item != null) url.searchParams.append(key, String(item))
    }
  }
  return { url, relative }
}

function normalizeError(response, body) {
  const problem = body && typeof body === 'object' && body.status === response.status ? body : {}
  const safe = response.status < 500
  const retryHeader = response.headers.get('Retry-After')
  const retryAfter = retryHeader && (/^\d+$/.test(retryHeader) ? Number(retryHeader) : Math.max(0, (Date.parse(retryHeader) - Date.now()) / 1000))
  return new ApiError('http', messages[response.status] || (safe ? 'Request failed.' : 'The server is temporarily unavailable.'), {
    status: response.status,
    retryAfter: Number.isFinite(retryAfter) ? Math.ceil(retryAfter) : undefined,
    code: safe && typeof problem.code === 'string' ? problem.code : undefined,
    errors: safe && Array.isArray(problem.errors) ? problem.errors.filter(item =>
      typeof item?.field === 'string' && typeof item.message === 'string'
    ).map(({ field, message }) => ({ field, message })) : [],
    requestId: response.headers.get('X-Request-Id') || (typeof problem.requestId === 'string' ? problem.requestId : undefined),
  })
}

function waitForRefresh(promise, signal) {
  if (!signal) return promise
  return new Promise((resolve, reject) => {
    const cancel = () => reject(new ApiError('cancelled', 'Request cancelled.'))
    signal.addEventListener('abort', cancel, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', cancel))
    if (signal.aborted) cancel()
  })
}

export function createApiClient({
  baseUrl = API_BASE_URL,
  fetchImpl = (...args) => fetch(...args),
  getSession = () => ({}),
  refreshSession,
  invalidateSession,
} = {}) {
  async function request(method, path, { query, body, signal, auth = false, csrf, cookie = false, expectedUserId, idempotencyKey } = {}) {
    const { url, relative } = endpoint(baseUrl, path, query)
    const authEndpoint = relative.startsWith('auth/')
    const cookieEndpoint = (method === 'GET' && relative === 'auth/csrf') ||
      (method === 'POST' && ['auth/register', 'auth/login', 'auth/refresh', 'auth/logout'].includes(relative))
    if (cookie && !cookieEndpoint || auth && cookieEndpoint) {
      throw new ApiError('protocol', 'Invalid authentication request.')
    }
    const original = auth ? getSession() : {}
    if (expectedUserId !== undefined && (!auth || original.userId !== expectedUserId || !original.token)) {
      throw new ApiError('cancelled', 'The authenticated account changed.', { code: 'ACCOUNT_CHANGED' })
    }
    if (idempotencyKey !== undefined &&
        (!auth || method !== 'POST' || typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{1,100}$/.test(idempotencyKey))) {
      throw new ApiError('protocol', 'Invalid idempotency key.')
    }
    async function send(token) {
      if (signal?.aborted) throw new ApiError('cancelled', 'Request cancelled.')
      const headers = new Headers({ Accept: 'application/json' })
      if (body !== undefined) headers.set('Content-Type', 'application/json')
      if (token) headers.set('Authorization', 'Bearer ' + token)
      if (idempotencyKey !== undefined) headers.set('Idempotency-Key', idempotencyKey)
      if (cookie && csrf) headers.set(csrf.headerName, csrf.token)
      let response, data
      try {
        response = await fetchImpl(url.toString(), {
          method, headers, signal, credentials: cookie ? 'include' : 'omit',
          redirect: 'error', cache: 'no-store',
          body: body === undefined ? undefined : JSON.stringify(body),
        })
        const contentType = response.headers.get('Content-Type') || ''
        if (response.status !== 204 && (response.ok || /(?:\/|\+)json\b/i.test(contentType))) {
          const content = await response.text()
          if (content) {
            if (!/(?:\/|\+)json\b/i.test(contentType)) throw new ApiError('protocol', 'Invalid server response.')
            try { data = JSON.parse(content) } catch {
              if (response.ok) throw new ApiError('protocol', 'Invalid server response.')
            }
          }
        }
      } catch (error) {
        if (error instanceof ApiError) throw error
        if (signal?.aborted || error.name === 'AbortError') throw new ApiError('cancelled', 'Request cancelled.')
        throw new ApiError('network', 'Unable to connect to the server.')
      }
      if (!response.ok) throw normalizeError(response, data)
      return data
    }
    try {
      return await send(original.token)
    } catch (error) {
      if (error.status !== 401 || !auth || !original.token || method !== 'GET' || authEndpoint || !refreshSession) throw error
      if (signal?.aborted) throw new ApiError('cancelled', 'Request cancelled.')
      const token = await waitForRefresh(refreshSession(original), signal)
      const current = getSession()
      if (current.generation !== original.generation || current.token !== token ||
          (expectedUserId !== undefined && current.userId !== expectedUserId)) {
        throw new ApiError('cancelled', 'Session changed.')
      }
      try {
        return await send(token)
      } catch (retryError) {
        if (retryError.status === 401) invalidateSession?.(current)
        throw retryError
      }
    }
  }
  return Object.fromEntries(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map(method =>
    [method.toLowerCase(), (path, options) => request(method, path, options)]
  ))
}

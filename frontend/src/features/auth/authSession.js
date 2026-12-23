import { ApiError, createApiClient } from '@/lib/apiClient'

const roles = ['CUSTOMER', 'PROVIDER', 'ADMIN']

function verifiedUser(user) {
  if (!user?.id || !roles.includes(user.role) || typeof user.displayName !== 'string') {
    throw new ApiError('protocol', 'Invalid user profile.')
  }
  return user
}

export function createAuthSession(options = {}) {
  let state = { status: 'initializing', user: null, error: null, isLoggingOut: false, logoutError: null }
  let token = null
  let generation = 0
  let refreshFlight
  let loginVersion
  let logoutFlight
  let queue = Promise.resolve()
  let initialized = false
  const listeners = new Set()
  const publish = next => {
    state = { ...state, ...next }
    listeners.forEach(listener => listener())
  }
  const assertCurrent = version => {
    if (version !== generation) throw new ApiError('cancelled', 'Session changed.')
  }

  // Cookie mutations must finish in order, including when the UI abandons a session.
  function cookiePost(path, body) {
    const operation = async () => {
      const csrf = await api.get('auth/csrf', { cookie: true })
      if (csrf?.headerName !== 'X-XSRF-TOKEN' || typeof csrf.token !== 'string' || !csrf.token) {
        throw new ApiError('protocol', 'Invalid CSRF response.')
      }
      return api.post('auth/' + path, { body, cookie: true, csrf })
    }
    const locked = () => globalThis.navigator?.locks
      ? navigator.locks.request('serviva-auth-cookie', operation)
      : operation()
    const pending = queue.then(locked)
    queue = pending.catch(() => {})
    return pending
  }

  const api = createApiClient({
    ...options,
    getSession: () => ({ token, generation, userId: state.user?.id }),
    invalidateSession: current => {
      if (current.generation === generation && current.token === token) {
        token = null
        publish({ status: 'unauthenticated', user: null, error: null })
      }
    },
    refreshSession: async original => {
      assertCurrent(original.generation)
      if (token && token !== original.token) return token
      if (!token && !refreshFlight) throw new ApiError('http', 'Authentication required.', { status: 401 })
      await restore()
      assertCurrent(original.generation)
      if (!token) throw state.error || new ApiError('http', 'Authentication required.', { status: 401 })
      return token
    },
  })

  async function acceptSession(response, version, expectedId) {
    assertCurrent(version)
    if (typeof response?.accessToken !== 'string' || !response.accessToken || response.tokenType !== 'Bearer') {
      throw new ApiError('protocol', 'Invalid authentication response.')
    }
    // Verify identity with the backend before making the new session available to callers.
    const candidate = response.accessToken
    const verifier = createApiClient({ ...options, getSession: () => ({ token: candidate }) })
    const user = verifiedUser(await verifier.get('auth/me', { auth: true }))
    assertCurrent(version)
    if (expectedId && user.id !== expectedId) throw new ApiError('http', 'Session account changed.', { status: 401 })
    token = candidate
    publish({ status: 'authenticated', user, error: null })
    return user
  }

  function restore() {
    if (logoutFlight || loginVersion === generation) return Promise.resolve(null)
    if (refreshFlight?.generation === generation) return refreshFlight.promise
    const version = generation
    const expectedId = state.user?.id
    initialized = true
    if (!token) publish({ status: 'initializing', error: null })
    const promise = (async () => {
      try {
        return await acceptSession(await cookiePost('refresh'), version, expectedId)
      } catch (error) {
        if (version !== generation) throw new ApiError('cancelled', 'Session changed.')
        token = null
        publish({ status: error.status === 401 ? 'unauthenticated' : 'error', user: null,
          error: error.status === 401 ? null : error })
        return null
      }
    })().finally(() => {
      if (refreshFlight?.promise === promise) refreshFlight = undefined
    })
    refreshFlight = { generation: version, promise }
    return promise
  }

  function initialize() {
    if (initialized) return refreshFlight?.promise || Promise.resolve(state.user)
    initialized = true
    return restore()
  }

  async function login(credentials) {
    if (logoutFlight) await logoutFlight
    initialized = true
    const version = ++generation
    loginVersion = version
    token = null
    publish({ status: 'initializing', user: null, error: null, logoutError: null })
    try {
      return await acceptSession(await cookiePost('login', credentials), version)
    } catch (error) {
      if (version === generation) {
        token = null
        publish({ status: 'unauthenticated', user: null, error: null })
      }
      throw error
    } finally {
      if (loginVersion === version) loginVersion = undefined
    }
  }

  function requireReauthentication(expectedUserId) {
    if (state.user?.id !== expectedUserId) return
    initialized = true
    ++generation
    token = null
    publish({ status: 'unauthenticated', user: null, error: null })
  }

  function logout() {
    if (logoutFlight) return logoutFlight
    initialized = true
    ++generation
    token = null
    publish({ status: 'unauthenticated', user: null, error: null, logoutError: null, isLoggingOut: true })
    logoutFlight = cookiePost('logout').then(() => true, error => {
      publish({ logoutError: error })
      return false
    }).finally(() => {
      logoutFlight = undefined
      publish({ isLoggingOut: false })
    })
    return logoutFlight
  }

  async function getCurrentUser() {
    const version = generation
    const currentToken = token
    if (!currentToken) throw new ApiError('http', 'Authentication required.', { status: 401 })
    const user = verifiedUser(await api.get('auth/me', { auth: true }))
    assertCurrent(version)
    if (token !== currentToken) throw new ApiError('cancelled', 'Session changed.')
    publish({ status: 'authenticated', user, error: null })
    return user
  }

  return {
    api, initialize, restore, login, logout, getCurrentUser, requireReauthentication,
    register: details => cookiePost('register', details),
    getSnapshot: () => state,
    subscribe: listener => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const authSession = createAuthSession()
export const api = authSession.api

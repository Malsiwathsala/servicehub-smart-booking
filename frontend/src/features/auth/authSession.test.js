import { describe, expect, it, vi } from 'vitest'
import { createAuthSession } from './authSession'

const user = { id: 'test-user', displayName: 'Test User', role: 'CUSTOMER' }
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json' },
})
const sessionResponse = token => json({ accessToken: token, tokenType: 'Bearer', user })

function fixture({ guest = false, offline = false } = {}) {
  let refreshCount = 0
  let expired = false
  let failRefresh = false
  let failLogout = false
  let pauseRefresh
  const fetchImpl = vi.fn(async (url, options) => {
    const path = new URL(url).pathname
    if (offline) throw new TypeError('offline')
    if (path.endsWith('/csrf')) return json({ headerName: 'X-XSRF-TOKEN', token: 'csrf-fixture' })
    if (options.credentials === 'include') expect(options.headers.get('X-XSRF-TOKEN')).toBe('csrf-fixture')
    if (path.endsWith('/refresh')) {
      refreshCount++
      if (pauseRefresh) await pauseRefresh
      if (guest || failRefresh) return json({ status: 401 }, 401)
      return sessionResponse('refresh-' + refreshCount)
    }
    if (path.endsWith('/login')) return JSON.parse(options.body).password === 'bad'
      ? json({ status: 401, code: 'INVALID_CREDENTIALS' }, 401) : sessionResponse('login-fixture')
    if (path.endsWith('/logout')) return failLogout ? json({ status: 503 }, 503) : new Response(null, { status: 204 })
    if (path.endsWith('/me')) return json(user)
    if (expired && options.headers.get('Authorization') !== 'Bearer refresh-2') return json({ status: 401 }, 401)
    return json({ ok: true })
  })
  return {
    session: createAuthSession({ fetchImpl }), fetchImpl,
    count: () => refreshCount,
    expire: () => { expired = true },
    fail: () => { failRefresh = true },
    failLogout: () => { failLogout = true },
    pause: promise => { pauseRefresh = promise },
  }
}

describe('authentication session', () => {
  it('initializes once and verifies the user', async () => {
    const { session, count } = fixture()
    await Promise.all([session.initialize(), session.initialize()])
    expect(count()).toBe(1)
    expect(session.getSnapshot()).toMatchObject({ status: 'authenticated', user })
  })

  it('restores an absent session as guest', async () => {
    const { session } = fixture({ guest: true })
    await session.initialize()
    expect(session.getSnapshot().status).toBe('unauthenticated')
  })

  it('logs in and handles invalid credentials', async () => {
    const { session } = fixture({ guest: true })
    await session.initialize()
    await expect(session.login({ password: 'bad' })).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' })
    expect(session.getSnapshot().status).toBe('unauthenticated')
    await session.login({ password: 'good' })
    expect(session.getSnapshot()).toMatchObject({ status: 'authenticated', user })
  })

  it('coalesces simultaneous 401s and retries reads once', async () => {
    const { session, expire, count } = fixture()
    await session.initialize()
    expire()
    await expect(Promise.all([session.api.get('bookings', { auth: true }), session.api.get('bookings', { auth: true })])).resolves.toEqual([{ ok: true }, { ok: true }])
    expect(count()).toBe(2)
    await session.restore()
    await expect(session.api.get('bookings', { auth: true })).rejects.toMatchObject({ status: 401 })
    expect(count()).toBe(4)
    expect(session.getSnapshot().status).toBe('unauthenticated')
  })

  it('clears session after failed refresh and never retries a mutation', async () => {
    const { session, expire, fail, count } = fixture()
    await session.initialize()
    expire()
    await expect(session.api.post('bookings', { auth: true })).rejects.toMatchObject({ status: 401 })
    expect(count()).toBe(1)
    fail()
    await expect(session.api.get('bookings', { auth: true })).rejects.toMatchObject({ status: 401 })
    expect(session.getSnapshot().status).toBe('unauthenticated')
  })

  it('represents a network failure as recoverable', async () => {
    const { session } = fixture({ offline: true })
    await session.initialize()
    expect(session.getSnapshot()).toMatchObject({ status: 'error', error: { kind: 'network' } })
  })

  it('reports unconfirmed server logout while clearing local state', async () => {
    const { session, failLogout } = fixture()
    await session.initialize()
    failLogout()
    await expect(session.logout()).resolves.toBe(false)
    expect(session.getSnapshot()).toMatchObject({ status: 'unauthenticated', user: null, logoutError: { status: 503 } })
  })

  it('does not restore stale state after logout during refresh', async () => {
    const { session, pause, fetchImpl } = fixture()
    await session.initialize()
    let release
    pause(new Promise(resolve => { release = resolve }))
    const restoration = session.restore()
    const rejected = expect(restoration).rejects.toMatchObject({ kind: 'cancelled' })
    const logout = session.logout()
    expect(session.getSnapshot().status).toBe('unauthenticated')
    release()
    await rejected
    await expect(logout).resolves.toBe(true)
    expect(session.getSnapshot()).toMatchObject({ status: 'unauthenticated', user: null, isLoggingOut: false })
    expect(fetchImpl.mock.calls.at(-1)[0]).toContain('/auth/logout')
  })
})

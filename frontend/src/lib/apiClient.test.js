import { describe, expect, it, vi } from 'vitest'
import { createApiClient } from './apiClient'

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/problem+json', 'X-Request-Id': 'request-test' },
})

describe('API client', () => {
  it('normalizes paths, queries, JSON and credentials', async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => json({ ok: true }))
    const api = createApiClient({ fetchImpl, getSession: () => ({ token: 'fixture' }) })
    await expect(api.get('/api/services', { query: { page: 1, tag: ['a', 'b'] }, auth: true })).resolves.toEqual({ ok: true })
    const [url, options] = fetchImpl.mock.calls[0]
    expect(new URL(url).pathname).toBe('/api/services')
    expect(new URL(url).searchParams.getAll('tag')).toEqual(['a', 'b'])
    expect(options.headers.get('Authorization')).toBe('Bearer fixture')
    expect(options.credentials).toBe('omit')
    await api.post('services', { body: { name: 'test' } })
    expect(fetchImpl.mock.calls[1][1].headers.has('Authorization')).toBe(false)
    expect(fetchImpl.mock.calls[1][1].body).toBe('{"name":"test"}')
  })

  it.each(['https://other.example/api', '//other.example', '../outside', 'auth/%2e%2e/x'])('rejects unsafe path %s', async path => {
    const fetchImpl = vi.fn()
    await expect(createApiClient({ fetchImpl }).get(path)).rejects.toMatchObject({ kind: 'protocol' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('preserves validation and correlation data; handles non-JSON and 204', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(json({ status: 400, code: 'VALIDATION_ERROR', errors: [{ field: 'email', message: 'Invalid' }] }, 400))
      .mockResolvedValueOnce(new Response('<html>secret</html>', { status: 502 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    const api = createApiClient({ fetchImpl })
    await expect(api.post('auth/register')).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR', requestId: 'request-test', errors: [{ field: 'email', message: 'Invalid' }] })
    await expect(api.get('services')).rejects.toMatchObject({ status: 502, message: 'The server is temporarily unavailable.' })
    await expect(api.delete('services/1')).resolves.toBeUndefined()
  })

  it('cancels a waiting read without interrupting shared refresh', async () => {
    let completeRefresh
    const refreshSession = vi.fn(() => new Promise(resolve => { completeRefresh = resolve }))
    const fetchImpl = vi.fn().mockImplementation(async () => json({ status: 401 }, 401))
    const api = createApiClient({ fetchImpl, refreshSession, getSession: () => ({ token: 'fixture' }) })
    const controller = new AbortController()
    const request = api.get('bookings', { auth: true, signal: controller.signal })
    const rejected = expect(request).rejects.toMatchObject({ kind: 'cancelled' })
    await vi.waitFor(() => expect(refreshSession).toHaveBeenCalledOnce())
    controller.abort()
    await rejected
    completeRefresh('rotated')
    expect(fetchImpl).toHaveBeenCalledOnce()
  })

  it('does not refresh on forbidden responses or authentication endpoints', async () => {
    const refreshSession = vi.fn()
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(json({ status: 403 }, 403))
      .mockResolvedValueOnce(json({ status: 401 }, 401))
    const api = createApiClient({ fetchImpl, refreshSession, getSession: () => ({ token: 'fixture' }) })
    await expect(api.get('admin/bookings', { auth: true })).rejects.toMatchObject({ status: 403 })
    await expect(api.get('auth/me', { auth: true })).rejects.toMatchObject({ status: 401 })
    expect(refreshSession).not.toHaveBeenCalled()
  })

  it('distinguishes network failures and cancellation without replaying mutations', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('offline'))
    const api = createApiClient({ fetchImpl })
    await expect(api.patch('services/1')).rejects.toMatchObject({ kind: 'network' })
    const controller = new AbortController()
    controller.abort()
    await expect(api.get('services', { signal: controller.signal })).rejects.toMatchObject({ kind: 'cancelled' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})

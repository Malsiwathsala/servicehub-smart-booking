import { StrictMode } from 'react'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { AuthProvider } from '@/features/auth/AuthContext'
import { createAuthSession } from '@/features/auth/authSession'
import RequireRole, { safeReturnDestination } from './RequireRole'

afterEach(cleanup)

function renderGuard(status, role) {
  const snapshot = { status, user: role ? { role } : null }
  const session = {
    subscribe: () => () => {}, getSnapshot: () => snapshot, initialize: vi.fn().mockResolvedValue(null),
  }
  function Login() {
    const location = useLocation()
    return <div>Login {location.state?.returnTo}</div>
  }
  render(
    <StrictMode>
      <AuthProvider session={session}>
        <MemoryRouter initialEntries={['/customer/bookings?day=1']}>
          <Routes>
            <Route element={<RequireRole role="CUSTOMER" />}>
              <Route path="/customer/bookings" element={<div>Private bookings</div>} />
            </Route>
            <Route path="/login" element={<Login />} />
            <Route path="/403" element={<div>Forbidden</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </StrictMode>
  )
}

describe('workspace guard', () => {
  it('holds protected content during initialization', () => {
    renderGuard('initializing')
    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.queryByText('Private bookings')).toBeNull()
  })
  it('preserves a safe return path for guests', async () => {
    renderGuard('unauthenticated')
    expect(await screen.findByText('Login /customer/bookings?day=1')).toBeTruthy()
  })
  it('rejects incorrect roles', async () => {
    renderGuard('authenticated', 'PROVIDER')
    expect(await screen.findByText('Forbidden')).toBeTruthy()
  })
  it('allows the correct role', () => {
    renderGuard('authenticated', 'CUSTOMER')
    expect(screen.getByText('Private bookings')).toBeTruthy()
  })
  it.each(['//evil.example', 'https://evil.example', '/customer/../admin', '/customer/%2f%2fevil', '/other'])('rejects unsafe return %s', value => {
    expect(safeReturnDestination(value)).toBeNull()
  })
})

it('performs a single actual session restoration under Strict Mode', async () => {
  const fetchImpl = vi.fn(async url => {
    if (url.endsWith('/csrf')) return Response.json({ headerName: 'X-XSRF-TOKEN', token: 'fixture' })
    return Response.json({ status: 401 }, { status: 401 })
  })
  const session = createAuthSession({ fetchImpl })
  render(<StrictMode><AuthProvider session={session}><div>App</div></AuthProvider></StrictMode>)
  await waitFor(() => expect(session.getSnapshot().status).toBe('unauthenticated'))
  expect(fetchImpl.mock.calls.filter(([url]) => url.endsWith('/refresh'))).toHaveLength(1)
})
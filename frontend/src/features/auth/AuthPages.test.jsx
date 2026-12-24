import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { AuthProvider } from './AuthContext'
import { createAuthSession } from './authSession'
import { LoginPage, RegisterPage } from './AuthPages'
import { postAuthDestination, validateAuth } from './authForm'

afterEach(cleanup)

function setup({ path = '/login', state, role = 'CUSTOMER', loginError, registerError, loginPending, restored = false } = {}) {
  const user = { id: 'fixture-id', role, displayName: 'Fixture' }
  const requests = []
  const fetchImpl = vi.fn(async (url, options) => {
    const route = new URL(url).pathname
    requests.push({ route, body: options.body ? JSON.parse(options.body) : undefined })
    if (route.endsWith('/csrf')) return Response.json({ headerName: 'X-XSRF-TOKEN', token: 'fixture' })
    if (route.endsWith('/refresh')) return restored ? Response.json({ accessToken: 'fixture', tokenType: 'Bearer' }) : Response.json({ status: 401 }, { status: 401 })
    if (route.endsWith('/me')) return Response.json(user)
    if (route.endsWith('/login')) {
      if (loginPending) await loginPending
      if (loginError instanceof Error) throw loginError
      if (loginError) return Response.json(loginError, { status: loginError.status, headers: loginError.status === 429 ? { 'Retry-After': '30' } : {} })
      return Response.json({ accessToken: 'fixture', tokenType: 'Bearer' })
    }
    if (route.endsWith('/register')) {
      if (registerError) return Response.json(registerError, { status: registerError.status })
      return Response.json(user, { status: 201 })
    }
    throw new Error('Unexpected request')
  })
  const session = createAuthSession({ fetchImpl })
  function Destination() {
    const location = useLocation()
    return <p>Destination {location.pathname}{location.search}</p>
  }
  render(
    <AuthProvider session={session}>
      <MemoryRouter initialEntries={[{ pathname: path.split('?')[0], search: path.includes('?') ? '?' + path.split('?')[1] : '', state }]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="*" element={<Destination />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  )
  return { requests }
}

const password = 'fixture-password'
async function readyEmail() {
  return waitFor(() => {
    const email = screen.getByLabelText(/^Email address/)
    expect(email.disabled).toBe(false)
    return email
  })
}
async function fillLogin() {
  fireEvent.change(await readyEmail(), { target: { value: 'fixture@example.test' } })
  fireEvent.change(screen.getByLabelText(/^Password\s*\*?$/), { target: { value: password } })
}
async function fillRegistration(confirmation = password) {
  await fillLogin()
  fireEvent.change(screen.getByLabelText(/^Display name/), { target: { value: 'Fixture' } })
  fireEvent.change(screen.getByLabelText(/^Confirm password\s*\*?$/), { target: { value: confirmation } })
}

describe('login page', () => {
  it('renders accessible fields and validates required fields with focus', async () => {
    setup()
    const email = await readyEmail()
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Enter your email address.')).toBeTruthy()
    expect(document.activeElement).toBe(email)
    expect(email.getAttribute('autocomplete')).toBe('username')
  })
  it.each(['CUSTOMER', 'PROVIDER', 'ADMIN'])('submits login and redirects %s', async role => {
    const { requests } = setup({ role })
    await fillLogin()
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Destination /' + role.toLowerCase() + '/dashboard')).toBeTruthy()
    expect(requests.find(request => request.route.endsWith('/login')).body).toEqual({ email: 'fixture@example.test', password })
  })
  it('preserves matching return destination', async () => {
    setup({ state: { returnTo: '/customer/bookings?day=1' } })
    await fillLogin()
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Destination /customer/bookings?day=1')).toBeTruthy()
  })
  it('displays generic invalid credentials and retains values', async () => {
    setup({ loginError: { status: 401, code: 'INVALID_CREDENTIALS' } })
    await fillLogin()
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect((await screen.findByRole('alert')).textContent).toContain('credentials are invalid')
    expect(screen.getByLabelText(/^Email address/).value).toBe('fixture@example.test')
  })
  it('prevents duplicate submission and shows loading', async () => {
    let finish
    const { requests } = setup({ loginPending: new Promise(resolve => { finish = resolve }) })
    await fillLogin()
    const button = screen.getByRole('button', { name: 'Log in' })
    fireEvent.click(button)
    await screen.findByRole('button', { name: 'Logging in…' })
    fireEvent.submit(button.closest('form'))
    expect(button.disabled).toBe(true)
    finish()
    await screen.findByText('Destination /customer/dashboard')
    expect(requests.filter(request => request.route.endsWith('/login'))).toHaveLength(1)
  })
  it('toggles password visibility without changing values', async () => {
    setup()
    await fillLogin()
    const field = screen.getByLabelText(/^Password\s*\*?$/)
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(field.type).toBe('text')
    expect(field.value).toBe(password)
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(field.type).toBe('password')
  })
  it('handles network errors and rate limiting', async () => {
    setup({ loginError: new TypeError('offline') })
    await fillLogin()
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Unable to connect')
  })
  it('honors Retry-After', async () => {
    setup({ loginError: { status: 429, code: 'LOGIN_THROTTLED' } })
    await fillLogin()
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Too many attempts')
    expect(screen.getByRole('button', { name: 'Log in' }).disabled).toBe(true)
  })
  it('redirects authenticated visitors after verified restoration', async () => {
    setup({ role: 'PROVIDER', restored: true })
    expect(await screen.findByText('Destination /provider/dashboard')).toBeTruthy()
  })
})

describe('registration page', () => {
  it.each([['/register', 'CUSTOMER'], ['/register?role=PROVIDER', 'PROVIDER'], ['/register?role=ADMIN', 'CUSTOMER'], ['/register?role=invalid', 'CUSTOMER']])('registers %s safely', async (path, role) => {
    const { requests } = setup({ path })
    await fillRegistration()
    expect(screen.getAllByRole('radio').map(radio => radio.value)).toEqual(['CUSTOMER', 'PROVIDER'])
    expect(screen.getAllByRole('radio').find(radio => radio.checked).value).toBe(role)
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText(/Your account has been created/)).toBeTruthy()
    expect(requests.find(request => request.route.endsWith('/register')).body).toEqual({ displayName: 'Fixture', email: 'fixture@example.test', password, role })
    expect(requests.some(request => request.route.endsWith('/login'))).toBe(false)
  })
  it('allows a different role selection', async () => {
    const { requests } = setup({ path: '/register' })
    await fillRegistration()
    fireEvent.click(screen.getByRole('radio', { name: /Service Provider/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await screen.findByText(/Your account has been created/)
    expect(requests.find(request => request.route.endsWith('/register')).body.role).toBe('PROVIDER')
  })
  it('rejects password confirmation mismatch', async () => {
    const { requests } = setup({ path: '/register' })
    await fillRegistration('different')
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Passwords do not match.')).toBeTruthy()
    expect(requests.some(request => request.route.endsWith('/register'))).toBe(false)
  })
  it('maps backend validation errors', async () => {
    setup({ path: '/register', registerError: { status: 400, errors: [{ field: 'displayName', message: 'Invalid display name.' }] } })
    await fillRegistration()
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Invalid display name.')).toBeTruthy()
    expect(screen.getByLabelText(/^Display name/).getAttribute('aria-invalid')).toBe('true')
  })
  it('handles duplicate email', async () => {
    setup({ path: '/register', registerError: { status: 409, code: 'EMAIL_EXISTS' } })
    await fillRegistration()
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('An account with this email already exists.')).toBeTruthy()
  })
})

it.each(['//external.example', 'https://external.example', '/admin/dashboard', '/customer/../admin/dashboard'])('rejects unsafe or unauthorized return %s', destination => {
  expect(postAuthDestination('CUSTOMER', destination)).toBe('/customer/dashboard')
})

it('enforces UTF-8 password length and public registration roles', () => {
  const errors = validateAuth({ email: 'fixture@example.test', displayName: 'Fixture', password: '界'.repeat(25), confirmPassword: '界'.repeat(25), role: 'ADMIN' }, true)
  expect(errors.password).toContain('72 UTF-8 bytes')
  expect(errors.role).toBeTruthy()
})

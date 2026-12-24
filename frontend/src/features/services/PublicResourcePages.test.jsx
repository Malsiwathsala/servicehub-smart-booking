import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router'
import ServiceDetailsPage from './ServiceDetailsPage'
import { AuthProvider } from '@/features/auth/AuthContext'
import ProviderDetailsPage from './ProviderDetailsPage'
import { formatDuration, formatPrice } from './servicePresentation'

const guest = { status: 'unauthenticated', user: null }
const serviceId = '00000000-0000-4000-8000-000000000010'
const otherServiceId = '00000000-0000-4000-8000-000000000011'
const providerId = '00000000-0000-4000-8000-000000000020'
const otherProviderId = '00000000-0000-4000-8000-000000000021'
const service = {
  id: serviceId, providerId, providerName: 'Fixture Home Services', categoryName: 'Home Cleaning',
  categoryId: '33000000-0000-4000-8000-000000000001', categorySlug: 'home-cleaning',
  name: 'Deep home cleaning', description: 'A comprehensive residential cleaning service.\nIncludes kitchen and bathroom cleaning.',
  price: 42.5, currency: 'USD', durationMinutes: 90, deliveryMode: 'ON_SITE', serviceLocation: 'Colombo',
}
const profile = {
  id: providerId, businessName: 'Fixture Home Services', description: 'Professional residential cleaning and home maintenance.',
  city: 'Colombo', serviceLocation: 'Colombo district',
  publicEmail: 'public@example.test', publicPhone: '0112345678',
}
const response = (items, totalItems = items.length) => Response.json({ items, page: 0, size: 6, totalItems, totalPages: Math.ceil(totalItems / 6) })
const failure = status => Response.json({ status, detail: 'Hidden internal message' }, { status })

function setup({ path = '/services/' + serviceId, serviceResponse, profileResponse, listingResponse } = {}) {
  const requests = []
  const fetchImpl = vi.fn(async (url, options) => {
    const request = new URL(url)
    requests.push({ request, options })
    if (request.pathname.endsWith('/availability')) return Response.json({
      serviceId: request.pathname.split('/')[3], timeZone: 'UTC',
      from: request.searchParams.get('from'), to: request.searchParams.get('to'),
      intervalMinutes: 15, durationMinutes: 90, slots: [],
    })
    if (request.pathname.endsWith('/ratings')) return Response.json({ reviewCount: 0, averageRating: null })
    if (request.pathname.endsWith('/reviews')) return response([], 0)
    if (request.pathname === '/api/services') return listingResponse ? listingResponse(request, options) : response([service], 8)
    if (request.pathname.startsWith('/api/services/')) {
      return serviceResponse ? serviceResponse(request, options) : Response.json(service)
    }
    if (request.pathname.startsWith('/api/providers/')) {
      return profileResponse ? profileResponse(request, options) : Response.json(profile)
    }
    throw new Error('Unexpected request')
  })
  vi.stubGlobal('fetch', fetchImpl)
  function Browse() {
    return <p>Browse {useLocation().search}</p>
  }
  render(
    <StrictMode>
      <AuthProvider session={{ subscribe: () => () => {}, getSnapshot: () => guest, initialize: () => Promise.resolve(null) }}>
      <MemoryRouter initialEntries={[path]}>
        <Link to={'/services/' + otherServiceId}>Other service fixture</Link>
        <Link to={'/providers/' + otherProviderId}>Other provider fixture</Link>
        <Routes>
          <Route path="/services/:serviceId" element={<ServiceDetailsPage />} />
          <Route path="/providers/:providerId" element={<ProviderDetailsPage />} />
          <Route path="/services" element={<Browse />} />
        </Routes>
      </MemoryRouter>
      </AuthProvider>
    </StrictMode>
  )
  return { requests, fetchImpl }
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('service details', () => {
  it('loads the actual DTO, full description, price, duration, provider and read-only availability action', async () => {
    const { requests, fetchImpl } = setup()
    expect(screen.getByRole('status', { name: 'Loading service details' })).toBeTruthy()
    expect(await screen.findByRole('heading', { name: service.name, level: 1 })).toBeTruthy()
    expect(screen.getByText('Home Cleaning')).toBeTruthy()
    expect(screen.getByText(/A comprehensive residential cleaning service.*Includes kitchen and bathroom cleaning/)).toBeTruthy()
    expect(screen.getByText(/USD\s*42.50/)).toBeTruthy()
    expect(screen.getAllByText('1 hr 30 min').length).toBe(2)
    expect(screen.getByText('At your location')).toBeTruthy()
    expect(await screen.findByRole('link', { name: 'View provider profile' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: profile.businessName })).toBeTruthy()
    expect(screen.getByText(profile.description)).toBeTruthy()
    const availability = screen.getByRole('link', { name: 'Check availability' })
    expect(availability.getAttribute('href')).toBe('#appointment-availability')
    expect(await screen.findByRole('heading', { name: 'Appointment availability' })).toBeTruthy()
    expect(await screen.findByText('No available times')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Book appointment' })).toBeNull()
    expect(await screen.findByText('No reviews yet')).toBeTruthy()
    expect(fetchImpl).toHaveBeenCalledTimes(5)
    expect(requests.every(({ options }) => options.method === 'GET' && options.credentials === 'omit' && !options.headers.has('Authorization'))).toBe(true)
  })

  it('handles optional service information and safely renders backend text', async () => {
    const description = '<script>not executable</script><img src=x onerror=alert(1)>'
    setup({ serviceResponse: () => Response.json({ ...service, description, providerId: null, providerName: null, price: null, currency: null, durationMinutes: null, serviceLocation: null, deliveryMode: 'ONLINE' }) })
    expect(await screen.findByText(description)).toBeTruthy()
    expect(document.querySelector('script')).toBeNull()
    expect(document.querySelector('img[src=x]')).toBeNull()
    expect(screen.queryByText('Service price')).toBeNull()
    expect(screen.getAllByText('Online').length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: 'View provider profile' })).toBeNull()
  })

  it('navigates from service to provider and provider-listed service', async () => {
    setup()
    const providerLink = await screen.findByRole('link', { name: 'View provider profile' })
    expect(providerLink.getAttribute('href')).toBe('/providers/' + providerId)
    fireEvent.click(providerLink)
    expect(await screen.findByRole('heading', { name: profile.businessName, level: 1 })).toBeTruthy()
    fireEvent.click(await screen.findByRole('link', { name: 'View details for ' + service.name }))
    expect(await screen.findByRole('heading', { name: service.name, level: 1 })).toBeTruthy()
  })

  it('distinguishes a missing service from temporary failures', async () => {
    const { requests } = setup({ serviceResponse: () => failure(404) })
    expect(await screen.findByRole('heading', { name: 'Service not found' })).toBeTruthy()
    expect(screen.queryByText('Hidden internal message')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(requests).toHaveLength(1)
  })

  it.each(['network', 'server'])('retries a %s failure without losing the service ID', async kind => {
    let attempts = 0
    const { requests } = setup({ serviceResponse: () => {
      if (++attempts === 1) {
        if (kind === 'network') throw new TypeError('offline')
        return failure(500)
      }
      return Response.json(service)
    } })
    expect(await screen.findByRole('heading', { name: 'Unable to load service' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: service.name, level: 1 })).toBeTruthy()
    expect(requests.filter(item => item.request.pathname === '/api/services/' + serviceId)).toHaveLength(2)
  })

  it('handles provider information failure independently', async () => {
    let attempts = 0
    setup({ profileResponse: () => ++attempts === 1 ? failure(503) : Response.json(profile) })
    expect(await screen.findByRole('heading', { name: 'Unable to load provider information' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: service.name, level: 1 })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry provider' }))
    expect(await screen.findByRole('link', { name: 'View provider profile' })).toBeTruthy()
  })

  it('cancels an obsolete service request and prevents stale content', async () => {
    let resolveOld, oldSignal
    setup({ serviceResponse: (request, options) => {
      if (request.pathname.endsWith(serviceId)) {
        oldSignal = options.signal
        return new Promise(resolve => { resolveOld = resolve })
      }
      return Response.json({ ...service, id: otherServiceId, name: 'New service' })
    } })
    await waitFor(() => expect(resolveOld).toBeTypeOf('function'))
    fireEvent.click(screen.getByText('Other service fixture'))
    expect(await screen.findByRole('heading', { name: 'New service', level: 1 })).toBeTruthy()
    expect(oldSignal.aborted).toBe(true)
    resolveOld(Response.json(service))
    await waitFor(() => expect(screen.queryByRole('heading', { name: service.name, level: 1 })).toBeNull())
  })
})

describe('public provider profile', () => {
  it('maps the public DTO, omits private data and loads a bounded provider service preview', async () => {
    const { requests } = setup({ path: '/providers/' + providerId, profileResponse: () => Response.json({ ...profile, userId: 'private-account-id', email: 'private@example.test', passwordHash: 'private-hash' }) })
    const heading = await screen.findByRole('heading', { name: profile.businessName, level: 1 })
    const header = within(heading.parentElement)
    expect(header.getByText(profile.city)).toBeTruthy()
    expect(screen.getByText(profile.description)).toBeTruthy()
    expect(screen.getByText(profile.serviceLocation)).toBeTruthy()
    expect(screen.getByText(profile.publicEmail)).toBeTruthy()
    expect(screen.getByText(profile.publicPhone)).toBeTruthy()
    expect(screen.queryByText('private@example.test')).toBeNull()
    expect(screen.queryByText('private-account-id')).toBeNull()
    expect(await screen.findByRole('link', { name: 'View details for ' + service.name })).toBeTruthy()
    expect(screen.getByText('8 public services, showing 1')).toBeTruthy()
    const list = requests.find(item => item.request.pathname === '/api/services')
    expect(Object.fromEntries(list.request.searchParams)).toEqual({ providerId, page: '0', size: '6', sort: 'createdAt', direction: 'desc' })
    expect(requests.every(({ options }) => options.credentials === 'omit' && !options.headers.has('Authorization'))).toBe(true)
  })

  it('shows independent loading and an empty successful service preview', async () => {
    let complete
    setup({ path: '/providers/' + providerId, listingResponse: () => new Promise(resolve => { complete = resolve }) })
    expect(screen.getByRole('status', { name: 'Loading provider profile' })).toBeTruthy()
    expect(await screen.findByRole('heading', { name: profile.businessName, level: 1 })).toBeTruthy()
    expect(screen.getByRole('status', { name: 'Loading provider services' })).toBeTruthy()
    await waitFor(() => expect(complete).toBeTypeOf('function'))
    complete(response([]))
    expect(await screen.findByText('No public services yet')).toBeTruthy()
  })

  it('omits absent public contact details', async () => {
    setup({ path: '/providers/' + providerId, profileResponse: () => Response.json({ ...profile, publicEmail: null, publicPhone: null }) })
    expect(await screen.findByRole('heading', { name: profile.businessName, level: 1 })).toBeTruthy()
    expect(screen.queryByText('Public email')).toBeNull()
    expect(screen.queryByText('Public phone')).toBeNull()
  })

  it('distinguishes a missing provider and does not ask for its services', async () => {
    const { requests } = setup({ path: '/providers/' + providerId, profileResponse: () => failure(404) })
    expect(await screen.findByRole('heading', { name: 'Provider not found' })).toBeTruthy()
    expect(requests).toHaveLength(1)
  })

  it('retries a provider profile network error', async () => {
    let attempts = 0
    setup({ path: '/providers/' + providerId, profileResponse: () => {
      if (++attempts === 1) throw new TypeError('offline')
      return Response.json(profile)
    } })
    expect(await screen.findByRole('heading', { name: 'Unable to load provider' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: profile.businessName, level: 1 })).toBeTruthy()
  })

  it('retries service preview separately and navigates to the provider-filtered catalog', async () => {
    let attempts = 0
    setup({ path: '/providers/' + providerId, listingResponse: () => ++attempts === 1 ? failure(500) : response([service]) })
    expect(await screen.findByText('Unable to load provider services')).toBeTruthy()
    expect(screen.queryByText('No public services yet')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Retry services' }))
    expect(await screen.findByRole('link', { name: 'View details for ' + service.name })).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'View all services' }))
    expect(await screen.findByText('Browse ?providerId=' + providerId)).toBeTruthy()
  })

  it('cancels an obsolete provider preview when changing profiles', async () => {
    let resolveOld, oldSignal
    setup({ path: '/providers/' + providerId, profileResponse: request => Response.json(request.pathname.endsWith(providerId) ? profile : { ...profile, id: otherProviderId, businessName: 'New provider' }), listingResponse: (request, options) => {
      if (request.searchParams.get('providerId') === providerId) {
        oldSignal = options.signal
        return new Promise(resolve => { resolveOld = resolve })
      }
      return response([])
    } })
    await waitFor(() => expect(resolveOld).toBeTypeOf('function'))
    fireEvent.click(screen.getByText('Other provider fixture'))
    expect(await screen.findByRole('heading', { name: 'New provider', level: 1 })).toBeTruthy()
    expect(await screen.findByText('No public services yet')).toBeTruthy()
    expect(oldSignal.aborted).toBe(true)
    resolveOld(response([service]))
    await waitFor(() => expect(screen.queryByRole('link', { name: 'View details for ' + service.name })).toBeNull())
  })

  it('cancels an obsolete provider request before loading the new provider services', async () => {
    let resolveOld, oldSignal
    const { requests } = setup({ path: '/providers/' + providerId, profileResponse: (request, options) => {
      if (request.pathname.endsWith(providerId)) {
        oldSignal = options.signal
        return new Promise(resolve => { resolveOld = resolve })
      }
      return Response.json({ ...profile, id: otherProviderId, businessName: 'New provider' })
    }, listingResponse: () => response([]) })
    await waitFor(() => expect(resolveOld).toBeTypeOf('function'))
    fireEvent.click(screen.getByText('Other provider fixture'))
    expect(await screen.findByRole('heading', { name: 'New provider', level: 1 })).toBeTruthy()
    expect(await screen.findByText('No public services yet')).toBeTruthy()
    expect(oldSignal.aborted).toBe(true)
    resolveOld(Response.json(profile))
    await waitFor(() => expect(screen.queryByRole('heading', { name: profile.businessName })).toBeNull())
    expect(requests.filter(item => item.request.pathname === '/api/services').every(item => item.request.searchParams.get('providerId') === otherProviderId)).toBe(true)
  })
})

it.each(['/services/not-a-uuid', '/providers/not-a-uuid'])('rejects malformed resource URL %s without a network request', async path => {
  const { requests } = setup({ path })
  expect(await screen.findByRole('heading', { name: /not found/i })).toBeTruthy()
  expect(requests).toHaveLength(0)
})

it('formats the actual currency and elapsed duration', () => {
  expect(formatPrice(1234.5, 'EUR')).toMatch(/EUR\s*1,234.50/)
  expect(formatPrice(null, 'LKR')).toBeNull()
  expect(formatDuration(45)).toBe('45 min')
  expect(formatDuration(120)).toBe('2 hr')
  expect(formatDuration(135)).toBe('2 hr 15 min')
})

import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import ServiceDiscoveryPage from './ServiceDiscoveryPage'
import { parseServiceQuery, PAGE_SIZE } from './serviceQueryParams'

const cleaningId = '33000000-0000-4000-8000-000000000001'
const plumbingId = '33000000-0000-4000-8000-000000000005'
const serviceId = '00000000-0000-4000-8000-000000000010'
const categories = [
  { id: cleaningId, name: 'Home Cleaning', slug: 'home-cleaning', description: 'Cleaning' },
  { id: plumbingId, name: 'Plumbing', slug: 'plumbing', description: 'Plumbing' },
]
const service = {
  id: serviceId, providerId: '00000000-0000-4000-8000-000000000020',
  providerName: 'Fixture Services', categoryId: cleaningId, categoryName: 'Home Cleaning',
  categorySlug: 'home-cleaning', name: 'House cleaning', description: 'Residential cleaning',
  price: 1500, currency: 'LKR', durationMinutes: 90, deliveryMode: 'ON_SITE',
  serviceLocation: 'Colombo', createdAt: '2026-01-01T00:00:00Z',
}
function page(items, number = 0, total = items.length, size = PAGE_SIZE) {
  return Response.json({ items, page: number, size, totalItems: total, totalPages: Math.ceil(total / size) })
}

function setup({ path = '/services', services, categoryResponse } = {}) {
  const requests = []
  const fetchImpl = vi.fn(async (url, options) => {
    const request = new URL(url)
    requests.push({ request, options })
    if (request.pathname.endsWith('/categories')) return categoryResponse ? categoryResponse(request) : page(categories, 0, categories.length, 100)
    if (request.pathname.endsWith('/services')) return services ? services(request, options) : page([service], Number(request.searchParams.get('page')))
    throw new Error('Unexpected request')
  })
  vi.stubGlobal('fetch', fetchImpl)
  function Details() {
    return <div>Details {useLocation().pathname}</div>
  }
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/services" element={<ServiceDiscoveryPage />} />
          <Route path="/services/:serviceId" element={<Details />} />
        </Routes>
      </MemoryRouter>
    </StrictMode>
  )
  const serviceRequests = () => requests.filter(item => item.request.pathname.endsWith('/services'))
  const last = () => serviceRequests().at(-1).request.searchParams
  return { requests, serviceRequests, last }
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

async function loaded() {
  await screen.findByRole('heading', { name: 'House cleaning' })
  await screen.findByRole('option', { name: 'Plumbing' })
}

describe('service discovery', () => {
  it('renders the real page contract, categories and public requests without credentials', async () => {
    const { requests, serviceRequests } = setup()
    expect(screen.getByRole('heading', { name: 'Explore services' })).toBeTruthy()
    await loaded()
    expect(screen.getByText('Fixture Services')).toBeTruthy()
    expect(screen.getByText('Residential cleaning')).toBeTruthy()
    expect(screen.getByText(/LKR\s*1,500.00/)).toBeTruthy()
    expect(screen.getByText('1 hr 30 min')).toBeTruthy()
    expect(screen.getByText('Colombo')).toBeTruthy()
    expect(screen.getByText('1 service found')).toBeTruthy()
    expect(serviceRequests()).toHaveLength(1)
    expect(requests.every(({ options }) => options.credentials === 'omit' && !options.headers.has('Authorization'))).toBe(true)
  })

  it('initializes URL search, category, other filters and pagination', async () => {
    const { last } = setup({ path: '/services?q=clean&categoryId=' + cleaningId + '&location=Colombo&minPrice=100&maxPrice=2000&currency=LKR&sort=price&direction=asc&page=2',
      services: request => page([service], Number(request.searchParams.get('page')), 30) })
    await loaded()
    expect(screen.getByRole('searchbox').value).toBe('clean')
    expect(screen.getByLabelText('Category').value).toBe(cleaningId)
    expect(screen.getByLabelText('Location').value).toBe('Colombo')
    expect(screen.getByLabelText('Minimum price').value).toBe('100')
    expect(screen.getByLabelText('Sort by').value).toBe('price:asc')
    expect(Object.fromEntries(last())).toMatchObject({ q: 'clean', categoryId: cleaningId, location: 'Colombo', minPrice: '100', maxPrice: '2000', currency: 'LKR', sort: 'price', direction: 'asc', page: '2', size: String(PAGE_SIZE) })
  })

  it('submits search explicitly and resets page', async () => {
    const { last, serviceRequests } = setup({ path: '/services?page=2', services: request => page([service], Number(request.searchParams.get('page')), 30) })
    await loaded()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '  cleaning  ' } })
    expect(serviceRequests()).toHaveLength(1)
    fireEvent.submit(screen.getByRole('form', { name: 'Search services' }))
    await waitFor(() => expect(last().get('q')).toBe('cleaning'))
    expect(last().get('page')).toBe('0')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '   ' } })
    fireEvent.submit(screen.getByRole('form', { name: 'Search services' }))
    await waitFor(() => expect(last().has('q')).toBe(false))
  })

  it('keeps the search control focused while URL results update', async () => {
    const { last } = setup()
    await loaded()
    const search = screen.getByRole('searchbox')
    search.focus()
    fireEvent.change(search, { target: { value: 'cleaning' } })
    fireEvent.submit(screen.getByRole('form', { name: 'Search services' }))
    await waitFor(() => expect(last().get('q')).toBe('cleaning'))
    expect(document.activeElement).toBe(search)
  })

  it('combines category, location, currency, price and search and sorts on the server', async () => {
    const { last } = setup({ path: '/services?q=clean&page=1', services: request => page([service], Number(request.searchParams.get('page')), 30) })
    await loaded()
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: cleaningId } })
    fireEvent.change(screen.getByLabelText('Location'), { target: { value: 'Colombo' } })
    fireEvent.change(screen.getByLabelText('Currency'), { target: { value: 'lkr' } })
    fireEvent.change(screen.getByLabelText('Minimum price'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('Maximum price'), { target: { value: '2000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }))
    await waitFor(() => expect(last().get('categoryId')).toBe(cleaningId))
    expect(Object.fromEntries(last())).toMatchObject({ q: 'clean', location: 'Colombo', currency: 'LKR', minPrice: '100', maxPrice: '2000', page: '0' })
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'price:asc' } })
    await waitFor(() => expect(last().get('sort')).toBe('price'))
    expect(last().get('direction')).toBe('asc')
    expect(last().get('q')).toBe('clean')
  })

  it('validates range and does not request invalid prices', async () => {
    const { serviceRequests } = setup()
    await loaded()
    fireEvent.change(screen.getByLabelText('Minimum price'), { target: { value: '100.01' } })
    fireEvent.change(screen.getByLabelText('Maximum price'), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }))
    expect(await screen.findByText('Maximum price must be at least the minimum price.')).toBeTruthy()
    const maxPrice = screen.getByLabelText('Maximum price')
    expect(document.activeElement).toBe(maxPrice)
    expect(maxPrice.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(maxPrice.getAttribute('aria-describedby')).textContent).toContain('Maximum price must be at least the minimum price.')
    expect(serviceRequests()).toHaveLength(1)
  })

  it('paginates on the server and indicates boundaries', async () => {
    const { last } = setup({ services: request => page([service], Number(request.searchParams.get('page')), 20) })
    await loaded()
    expect(screen.getByRole('button', { name: 'Previous' }).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(last().get('page')).toBe('1'))
    expect(await screen.findByText('Page 2 of 3')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Page 3' }))
    expect(await screen.findByText('Page 3 of 3')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Next' }).disabled).toBe(true)
  })

  it('clears current filters and sort', async () => {
    const { last } = setup({ path: '/services?q=clean&categoryId=' + cleaningId + '&sort=name&direction=asc' })
    await loaded()
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    await waitFor(() => expect(last().has('q')).toBe(false))
    expect(last().get('sort')).toBe('createdAt')
    expect(screen.getByRole('searchbox').value).toBe('')
    expect(screen.getByLabelText('Category').value).toBe('')
  })

  it('ignores invalid URL filters without sending invalid API parameters', async () => {
    const { last } = setup({ path: '/services?categoryId=nope&page=-2&currency=ZZZ&sort=bogus&minPrice=900&maxPrice=2' })
    await loaded()
    expect(screen.getByText(/invalid URL filters/)).toBeTruthy()
    expect(last().has('categoryId')).toBe(false)
    expect(last().has('currency')).toBe(false)
    expect(last().has('minPrice')).toBe(false)
    expect(last().get('page')).toBe('0')
  })

  it('handles unavailable categories and out-of-range pages', async () => {
    const { last } = setup({ path: '/services?categoryId=abcdef00-0000-4000-8000-000000000000&page=9', services: request => page([], Number(request.searchParams.get('page')), 0) })
    expect(await screen.findByRole('option', { name: 'Unavailable category' })).toBeTruthy()
    expect(await screen.findByText('This page is outside the available results')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'First page' }))
    await waitFor(() => expect(last().get('page')).toBe('0'))
    expect(await screen.findByText('No services found')).toBeTruthy()
  })

  it('shows skeletons and then empty results', async () => {
    let complete
    setup({ services: () => new Promise(resolve => { complete = resolve }) })
    expect(screen.getByRole('status', { name: 'Loading services' })).toBeTruthy()
    await waitFor(() => expect(complete).toBeTypeOf('function'))
    complete(page([]))
    expect(await screen.findByText('No services found')).toBeTruthy()
  })

  it.each(['network', 'server'])('shows %s errors and retries with filters preserved', async kind => {
    let count = 0
    const { last } = setup({ path: '/services?q=clean', services: () => {
      if (++count === 1) {
        if (kind === 'network') throw new TypeError('offline')
        return Response.json({ status: 500 }, { status: 500 })
      }
      return page([service])
    } })
    expect(await screen.findByText('Unable to load services')).toBeTruthy()
    expect(screen.queryByText('No services found')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Retry services' }))
    await loaded()
    expect(last().get('q')).toBe('clean')
  })

  it('loads subsequent category pages without fetching all service records', async () => {
    const { requests, serviceRequests } = setup({ categoryResponse: request => {
      const number = Number(request.searchParams.get('page'))
      return number === 0 ? page([categories[0]], 0, 101, 100) : page([categories[1]], 1, 101, 100)
    } })
    await loaded()
    expect(requests.filter(item => item.request.pathname.endsWith('/categories'))).toHaveLength(2)
    expect(serviceRequests()).toHaveLength(1)
  })

  it('handles category failure independently and retries categories', async () => {
    let attempts = 0
    setup({ categoryResponse: () => ++attempts === 1 ? Response.json({ status: 500 }, { status: 500 }) : page(categories, 0, 2, 100) })
    expect(await screen.findByText(/Categories could not be loaded/)).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'House cleaning' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry categories' }))
    expect(await screen.findByRole('option', { name: 'Plumbing' })).toBeTruthy()
  })

  it('aborts stale requests and prevents old results replacing new ones', async () => {
    let resolveOld, oldSignal
    setup({ services: (request, options) => {
      if (!request.searchParams.has('q')) {
        oldSignal = options.signal
        return new Promise(resolve => { resolveOld = resolve })
      }
      return page([{ ...service, name: 'New results' }])
    } })
    await waitFor(() => expect(resolveOld).toBeTypeOf('function'))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'new' } })
    fireEvent.submit(screen.getByRole('form', { name: 'Search services' }))
    expect(await screen.findByRole('heading', { name: 'New results' })).toBeTruthy()
    expect(oldSignal.aborted).toBe(true)
    resolveOld(page([service]))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'House cleaning' })).toBeNull())
  })

  it('navigates to details and handles absent optional fields', async () => {
    setup({ services: () => page([{ ...service, providerName: null, categoryName: null, description: null, serviceLocation: null, categorySlug: 'constructor' }]) })
    const link = await screen.findByRole('link', { name: 'View details for House cleaning' })
    expect(screen.queryByText('Fixture Services')).toBeNull()
    fireEvent.click(link)
    expect(await screen.findByText('Details /services/' + serviceId)).toBeTruthy()
  })
})

it('normalizes uppercase UUIDs and bounds invalid page and decimal inputs', () => {
  const { query, invalid } = parseServiceQuery(new URLSearchParams('categoryId=ABCDEF00-0000-4000-8000-000000000000&page=9999999999&maxPrice=1.234'))
  expect(invalid).toBe(true)
  expect(query).toMatchObject({ categoryId: 'abcdef00-0000-4000-8000-000000000000', page: 0, maxPrice: '' })
})

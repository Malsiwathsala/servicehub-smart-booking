import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AppointmentAvailability from './AppointmentAvailability'
import AppointmentCalendar from './AppointmentCalendar'

const service = {
  id: '00000000-0000-4000-8000-000000000010',
  providerId: '00000000-0000-4000-8000-000000000020',
  name: 'Home cleaning', providerName: 'Fixture Provider', price: 42.5, currency: 'USD', durationMinutes: 60,
}
const changed = { ...service, id: '00000000-0000-4000-8000-000000000011', providerId: '00000000-0000-4000-8000-000000000021', name: 'Other service' }
const today = '2032-02-29'
const fixedNow = Date.parse('2032-02-28T23:45:00Z')
const timeZone = 'Asia/Colombo'
const timeSlot = date => ({ startsAt: date + 'T04:00:00Z', endsAt: date + 'T05:00:00Z' })
const label = /9:30 AM - 10:30 AM \(GMT\+5:30\)/
const reply = (request, slots = [timeSlot(request.searchParams.get('from'))]) => Response.json({
  serviceId: request.pathname.split('/')[3], from: request.searchParams.get('from'), to: request.searchParams.get('to'),
  timeZone, intervalMinutes: 15, durationMinutes: 60, slots,
})

beforeEach(() => vi.spyOn(Date, 'now').mockReturnValue(fixedNow))
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

function setup(handler = request => reply(request), requestedDate) {
  const requests = []
  const fetchImpl = vi.fn(async (url, options) => {
    const request = new URL(url)
    requests.push({ request, options })
    return handler(request, options)
  })
  vi.stubGlobal('fetch', fetchImpl)
  const tree = current => <StrictMode><AppointmentAvailability key={current.id + current.providerId} service={current} requestedDate={requestedDate} /></StrictMode>
  const rendered = render(tree(service))
  return { requests, fetchImpl, changeService: next => rendered.rerender(tree(next)) }
}

const dateButton = date => screen.getByRole('button', { name: date })
const slotsGroup = () => screen.getByRole('group', { name: 'Available time slots' })
const slotButton = () => within(slotsGroup()).getByRole('button', { name: label })
const summary = () => screen.getByRole('region', { name: 'Selected appointment' })

async function ready() {
  await screen.findByRole('group', { name: 'Available time slots' })
}

function nextMonth() {
  fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
}

describe('appointment selection', () => {
  it('loads the provider timezone first and initializes the provider-local date', async () => {
    const { requests } = setup()
    expect(screen.getByRole('status', { name: 'Loading available times' })).toBeTruthy()
    await ready()
    expect(screen.getByText('February 2032')).toBeTruthy()
    expect(dateButton(/Sunday, February 29, 2032/).getAttribute('aria-current')).toBe('date')
    expect(dateButton(/Sunday, February 29, 2032/).getAttribute('aria-pressed')).toBe('true')
    expect(dateButton(/Saturday, February 28, 2032/).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'Previous month' }).disabled).toBe(true)
    expect(requests.map(item => item.request.searchParams.get('from'))).toEqual(['2032-02-28', today])
    expect(requests.every(item => item.options.method === 'GET' && item.options.credentials === 'omit' && !item.options.headers.has('Authorization'))).toBe(true)
    expect(slotButton()).toBeTruthy()
  })

  it('selects a slot and shows the real read-only appointment summary', async () => {
    const { requests } = setup()
    await ready()
    fireEvent.click(slotButton())
    expect(slotButton().getAttribute('aria-pressed')).toBe('true')
    const selected = summary()
    expect(selected.textContent).toContain(service.name)
    expect(selected.textContent).toContain(service.providerName)
    expect(selected.textContent).toContain('February 29, 2032')
    expect(selected.textContent).toContain('Asia/Colombo')
    expect(selected.textContent).toMatch(/USD\s*42.50/)
    expect(selected.textContent).toContain('1 hr')
    expect(selected.textContent).toContain('does not create a booking')
    expect(requests.every(item => item.request.pathname.endsWith('/availability') && item.options.method === 'GET')).toBe(true)
    expect(screen.queryByRole('button', { name: /confirm booking|continue|book appointment/i })).toBeNull()
  })

  it('clears the date and selection on month navigation and loads a new selected day', async () => {
    const { requests } = setup()
    await ready()
    fireEvent.click(slotButton())
    nextMonth()
    expect(screen.getByText('March 2032')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Selected appointment' })).toBeNull()
    expect(screen.getByText('Select a date in the calendar to see the available appointment times.')).toBeTruthy()
    expect(requests).toHaveLength(2)
    fireEvent.click(dateButton('Monday, March 1, 2032'))
    await ready()
    expect(requests.at(-1).request.searchParams.get('from')).toBe('2032-03-01')
    expect(screen.queryByRole('region', { name: 'Selected appointment' })).toBeNull()
    fireEvent.click(slotButton())
    fireEvent.click(dateButton('Tuesday, March 2, 2032'))
    expect(screen.queryByRole('region', { name: 'Selected appointment' })).toBeNull()
    await ready()
    expect(requests.at(-1).request.searchParams.get('from')).toBe('2032-03-02')
  })

  it('preserves the selected slot only if returned by a refresh', async () => {
    const { requests } = setup()
    await ready()
    fireEvent.click(slotButton())
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(screen.queryByRole('region', { name: 'Selected appointment' })).toBeNull()
    await ready()
    expect(summary()).toBeTruthy()
    expect(requests.at(-1).request.searchParams.get('from')).toBe(today)
  })

  it('invalidates a selected slot after availability changes', async () => {
    let dayRequests = 0
    setup(request => reply(request, request.searchParams.get('from') === today && ++dayRequests > 1 ? [] : undefined))
    await ready()
    fireEvent.click(slotButton())
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText('No available times')).toBeTruthy()
    expect(await screen.findByText(/selected time is no longer available/)).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Selected appointment' })).toBeNull()
  })

  it.each(['network', 'server', 'invalid date'])('preserves the date and retries a %s failure', async kind => {
    let dayAttempts = 0
    const { requests } = setup(request => {
      if (request.searchParams.get('from') === '2032-03-01' && ++dayAttempts === 1) {
        if (kind === 'network') throw new TypeError('offline')
        return Response.json({ status: kind === 'server' ? 500 : 400, code: kind === 'invalid date' ? 'INVALID_DATE_RANGE' : undefined }, { status: kind === 'server' ? 500 : 400 })
      }
      return reply(request)
    })
    await ready()
    nextMonth()
    fireEvent.click(dateButton('Monday, March 1, 2032'))
    expect(await screen.findByText(kind === 'invalid date' ? 'Unable to check this date' : 'Unable to load available times')).toBeTruthy()
    expect(dateButton('Monday, March 1, 2032').getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByText('No available times')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Retry availability' }))
    await ready()
    expect(requests.at(-1).request.searchParams.get('from')).toBe('2032-03-01')
  })

  it('handles a public service becoming unavailable', async () => {
    setup(request => request.searchParams.get('from') === '2032-03-01' ? Response.json({ status: 404 }, { status: 404 }) : reply(request))
    await ready()
    nextMonth()
    fireEvent.click(dateButton('Monday, March 1, 2032'))
    expect(await screen.findByText('Service unavailable')).toBeTruthy()
    expect(screen.queryByText('No available times')).toBeNull()
  })

  it('clears and cancels availability when the service or provider changes', async () => {
    let complete, signal
    const { changeService } = setup((request, options) => {
      if (request.pathname.includes(service.id) && request.searchParams.get('from') === '2032-03-01') {
        signal = options.signal
        return new Promise(resolve => { complete = () => resolve(reply(request)) })
      }
      return reply(request)
    })
    await ready()
    fireEvent.click(slotButton())
    nextMonth()
    fireEvent.click(dateButton('Monday, March 1, 2032'))
    await waitFor(() => expect(complete).toBeTypeOf('function'))
    changeService(changed)
    await ready()
    expect(signal.aborted).toBe(true)
    expect(screen.queryByRole('region', { name: 'Selected appointment' })).toBeNull()
    complete()
    fireEvent.click(slotButton())
    expect(summary().textContent).toContain(changed.name)
    expect(summary().textContent).not.toContain(service.name)
  })

  it('does not show stale results even when returning to a previous requested date', async () => {
    let completeOld, signal, attempts = 0
    setup((request, options) => {
      if (request.searchParams.get('from') === '2032-03-01' && ++attempts === 1) {
        signal = options.signal
        return new Promise(resolve => { completeOld = () => resolve(reply(request)) })
      }
      if (request.searchParams.get('from') === '2032-03-01') return reply(request, [])
      return reply(request)
    })
    await ready()
    nextMonth()
    fireEvent.click(dateButton('Monday, March 1, 2032'))
    await waitFor(() => expect(completeOld).toBeTypeOf('function'))
    fireEvent.click(dateButton('Tuesday, March 2, 2032'))
    await ready()
    fireEvent.click(dateButton('Monday, March 1, 2032'))
    expect(await screen.findByText('No available times')).toBeTruthy()
    expect(signal.aborted).toBe(true)
    completeOld()
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Available time slots' })).toBeNull())
  })
})

describe('calendar keyboard and date boundaries', () => {
  it('focuses a returned calendar before the availability request resolves', async () => {
    const previous = window.location.href
    window.history.replaceState(null, '', '#appointment-availability')
    const scroll = HTMLElement.prototype.scrollIntoView
    HTMLElement.prototype.scrollIntoView = vi.fn()
    try {
      let complete
      setup(request => new Promise(resolve => { complete = () => resolve(reply(request)) }), today)
      const heading = screen.getByRole('heading', { name: 'Appointment availability' })
      expect(document.activeElement).toBe(heading)
      await waitFor(() => expect(complete).toBeTypeOf('function'))
      const other = document.createElement('button')
      document.body.append(other)
      try {
        other.focus()
        complete()
        await ready()
        expect(document.activeElement).toBe(other)
      } finally {
        other.remove()
      }
    } finally {
      HTMLElement.prototype.scrollIntoView = scroll
      window.history.replaceState(null, '', previous)
    }
  })
  it('exposes full weekday names for assistive technology', async () => {
    setup()
    await ready()
    const dates = screen.getByRole('group', { name: 'Appointment dates' })
    expect(within(dates).getByText('Monday')).toBeTruthy()
    expect(within(dates).getByText('Sunday')).toBeTruthy()
  })

  it('uses one time-slot tab stop with arrow, Home and End navigation', async () => {
    setup(request => {
      const date = request.searchParams.get('from')
      return reply(request, [timeSlot(date), { startsAt: date + 'T05:00:00Z', endsAt: date + 'T06:00:00Z' }])
    })
    await ready()
    const slots = within(slotsGroup()).getAllByRole('button')
    expect(slots.map(slot => slot.tabIndex)).toEqual([0, -1])
    slots[0].focus()
    fireEvent.keyDown(slots[0], { key: 'End' })
    expect(document.activeElement).toBe(slots[1])
    expect(slots.map(slot => slot.tabIndex)).toEqual([-1, 0])
    fireEvent.keyDown(slots[1], { key: 'Home' })
    expect(document.activeElement).toBe(slots[0])
    fireEvent.keyDown(slots[0], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(slots[1])
    fireEvent.click(slots[1])
    expect(slots[1].getAttribute('aria-pressed')).toBe('true')
  })
  it('uses roving keyboard focus, crosses months and allows only future dates', async () => {
    setup()
    await ready()
    const current = dateButton(/Sunday, February 29, 2032/)
    current.focus()
    expect(current.tabIndex).toBe(0)
    fireEvent.keyDown(current, { key: 'ArrowRight' })
    const next = dateButton('Monday, March 1, 2032')
    expect(document.activeElement).toBe(next)
    expect(next.tabIndex).toBe(0)
    fireEvent.keyDown(next, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(dateButton('Monday, March 8, 2032'))
    fireEvent.keyDown(document.activeElement, { key: 'Home' })
    expect(document.activeElement).toBe(dateButton('Monday, March 8, 2032'))
    fireEvent.click(document.activeElement)
    await ready()
    expect(dateButton('Monday, March 8, 2032').getAttribute('aria-pressed')).toBe('true')
  })

  it('respects only the backend calendar-year boundary, with no arbitrary future horizon', () => {
    const navigate = vi.fn()
    render(<AppointmentCalendar month="9999-12-01" today={today} selected={null} onDateChange={() => {}} onMonthChange={navigate} />)
    expect(screen.getByRole('button', { name: 'Next month' }).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'Previous month' }).disabled).toBe(false)
    expect(screen.getByRole('button', { name: /December 31, 9999/ }).disabled).toBe(false)
  })
})

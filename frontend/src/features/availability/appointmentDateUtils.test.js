import { afterEach, describe, expect, it, vi } from 'vitest'
import { addDays, addMonths, calendarDays, dateInTimeZone, formatAppointmentTime, formatCalendarDate, formatSlotRange, isCalendarDate } from './appointmentDateUtils'
import { getAvailability, normalizeAvailability } from './availabilityApi'

const serviceId = '00000000-0000-4000-8000-000000000010'
const response = (from, to, timeZone, durationMinutes, slots) => ({
  serviceId, from, to, timeZone, durationMinutes, intervalMinutes: 15, slots,
})
afterEach(() => vi.unstubAllGlobals())

describe('calendar date utilities', () => {
  it('handles month lengths, leap years and year transitions', () => {
    expect(calendarDays('2032-02-01').filter(Boolean)).toHaveLength(29)
    expect(calendarDays('2031-02-01').filter(Boolean)).toHaveLength(28)
    expect(calendarDays('2032-04-01').filter(Boolean)).toHaveLength(30)
    expect(calendarDays('2032-01-01').filter(Boolean)).toHaveLength(31)
    expect(addMonths('2032-01-31', 1)).toBe('2032-02-29')
    expect(addMonths('2031-12-31', 1)).toBe('2032-01-31')
    expect(addDays('2032-12-31', 1)).toBe('2033-01-01')
    expect(addMonths('9999-12-01', 1)).toBe('9999-12-31')
    expect(isCalendarDate('2031-02-29')).toBe(false)
    expect(isCalendarDate('2032-02-29')).toBe(true)
  })
  it('determines the provider date across midnight without the browser timezone', () => {
    const instant = '2032-02-28T23:45:00Z'
    expect(dateInTimeZone(instant, 'Asia/Colombo')).toBe('2032-02-29')
    expect(dateInTimeZone(instant, 'America/Los_Angeles')).toBe('2032-02-28')
    expect(formatCalendarDate('2032-02-29')).toContain('February 29, 2032')
    expect(formatAppointmentTime(instant, 'Asia/Colombo')).toContain('5:15 AM')
    expect(formatAppointmentTime(instant, 'America/Los_Angeles')).toContain('3:45 PM')
  })
  it('distinguishes repeated DST times and labels an appointment crossing midnight', () => {
    expect(formatAppointmentTime('2026-11-01T05:30:00Z', 'America/New_York')).toContain('1:30 AM GMT-4')
    expect(formatAppointmentTime('2026-11-01T06:30:00Z', 'America/New_York')).toContain('1:30 AM GMT-5')
    expect(formatSlotRange({ startsAt: '2026-03-08T06:30:00Z', endsAt: '2026-03-08T07:30:00Z' }, 'America/New_York')).toBe('1:30 AM GMT-5 - 3:30 AM GMT-4')
    expect(formatSlotRange({ startsAt: '2032-02-28T18:00:00Z', endsAt: '2032-02-28T18:30:00Z' }, 'Asia/Colombo')).toContain('February 29, 2032')
  })
})

describe('availability API', () => {
  it('validates the inclusive maximum range without inventing a booking horizon', async () => {
    const fetchImpl = vi.fn(async () => Response.json(response('2035-01-01', '2035-01-31', 'UTC', 60, [])))
    vi.stubGlobal('fetch', fetchImpl)
    await expect(getAvailability(serviceId, '2035-01-01', '2035-02-01')).rejects.toMatchObject({ code: 'INVALID_DATE_RANGE' })
    await expect(getAvailability(serviceId, '2035-02-01', '2035-01-01')).rejects.toMatchObject({ code: 'INVALID_DATE_RANGE' })
    await expect(getAvailability(serviceId, '2035-02-30', '2035-02-30')).rejects.toMatchObject({ code: 'INVALID_DATE_RANGE' })
    expect(fetchImpl).not.toHaveBeenCalled()
    await expect(getAvailability(serviceId, '2035-01-01', '2035-01-31')).resolves.toMatchObject({ slots: [] })
    const [url, options] = fetchImpl.mock.calls[0]
    expect(new URL(url).pathname).toBe('/api/services/' + serviceId + '/availability')
    expect(options).toMatchObject({ method: 'GET', credentials: 'omit' })
    expect(options.headers.has('Authorization')).toBe(false)
  })
  it('sorts and deduplicates exact instants while retaining repeated local DST times', () => {
    const earlier = { startsAt: '2026-11-01T05:30:00Z', endsAt: '2026-11-01T06:00:00Z' }
    const later = { startsAt: '2026-11-01T06:30:00Z', endsAt: '2026-11-01T07:00:00Z' }
    const result = normalizeAvailability(response('2026-11-01', '2026-11-01', 'America/New_York', 30, [later, earlier, earlier]), serviceId, '2026-11-01', '2026-11-01')
    expect(result.slots).toEqual([earlier, later])
  })
  it('preserves offset-aware timestamps exactly', () => {
    const slot = { startsAt: '2032-02-29T09:30:00+05:30', endsAt: '2032-02-29T10:30:00+05:30' }
    expect(normalizeAvailability(response('2032-02-29', '2032-02-29', 'Asia/Colombo', 60, [slot]), serviceId, '2032-02-29', '2032-02-29').slots).toEqual([slot])
  })
  it.each([
    { startsAt: '2032-02-29T09:30:00', endsAt: '2032-02-29T10:30:00' },
    { startsAt: '2032-02-30T09:30:00Z', endsAt: '2032-02-30T10:30:00Z' },
    { startsAt: '2032-02-29T09:30:00Z', endsAt: '2032-02-29T09:00:00Z' },
    { startsAt: '2032-03-01T09:30:00Z', endsAt: '2032-03-01T10:30:00Z' },
  ])('rejects malformed or out-of-range slots', slot => {
    expect(() => normalizeAvailability(response('2032-02-29', '2032-02-29', 'UTC', 60, [slot]), serviceId, '2032-02-29', '2032-02-29')).toThrow('Invalid appointment availability response')
  })
  it('rejects malformed metadata instead of reporting false empty availability', () => {
    expect(() => normalizeAvailability(response('2032-02-29', '2032-02-29', 'Invalid/Zone', 60, []), serviceId, '2032-02-29', '2032-02-29')).toThrow()
    expect(() => normalizeAvailability(response('2032-02-29', '2032-02-29', 'UTC', 60, []), 'wrong-id', '2032-02-29', '2032-02-29')).toThrow()
  })
})

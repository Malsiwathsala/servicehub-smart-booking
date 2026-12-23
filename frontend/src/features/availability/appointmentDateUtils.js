const datePattern = /^\d{4}-\d{2}-\d{2}$/
export const LAST_CALENDAR_DATE = '9999-12-31'

// UTC Date methods are used only for arithmetic on Gregorian calendar fields.
// These dates are not appointment instants.
function civilDate(date) {
  return new Date(date + 'T00:00:00Z')
}

function civilString(date) {
  return [
    String(date.getUTCFullYear()).padStart(4, '0'),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-')
}

export function isCalendarDate(date) {
  return typeof date === 'string' && datePattern.test(date) && date >= '0001-01-01' &&
    date <= LAST_CALENDAR_DATE && civilString(civilDate(date)) === date
}

export function dateInTimeZone(instant, timeZone) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone, calendar: 'gregory', numberingSystem: 'latn',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(instant))
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return fields.year.padStart(4, '0') + '-' + fields.month + '-' + fields.day
}

export function monthStart(date) {
  return date.slice(0, 7) + '-01'
}

export function addDays(date, days) {
  const value = civilDate(date)
  value.setUTCDate(value.getUTCDate() + days)
  if (value.getUTCFullYear() < 1) return '0001-01-01'
  if (value.getUTCFullYear() > 9999) return LAST_CALENDAR_DATE
  return civilString(value)
}

export function addMonths(date, months) {
  const value = civilDate(monthStart(date))
  value.setUTCMonth(value.getUTCMonth() + months)
  if (value.getUTCFullYear() < 1) return '0001-01-01'
  if (value.getUTCFullYear() > 9999) return LAST_CALENDAR_DATE
  const last = new Date(value)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  value.setUTCDate(Math.min(Number(date.slice(8)), last.getUTCDate()))
  return civilString(value)
}

export function calendarDays(month) {
  const first = civilDate(monthStart(month))
  const leading = (first.getUTCDay() + 6) % 7
  const last = new Date(first)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  const count = last.getUTCDate()
  return Array.from({ length: Math.ceil((leading + count) / 7) * 7 }, (_, index) => {
    const day = index - leading
    return day >= 0 && day < count ? addDays(monthStart(month), day) : null
  })
}

export function formatCalendarDate(date) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
  }).format(civilDate(date))
}

export function formatCalendarMonth(month) {
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(civilDate(month))
}

function appointmentTimeFormatter(timeZone) {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric', minute: '2-digit', timeZone, timeZoneName: 'shortOffset',
  })
}

export function formatAppointmentTime(instant, timeZone) {
  return appointmentTimeFormatter(timeZone).format(new Date(instant))
}

function appointmentTimeParts(instant, timeZone) {
  const parts = appointmentTimeFormatter(timeZone).formatToParts(new Date(instant))
  return {
    time: parts.filter(part => part.type !== 'timeZoneName').map(part => part.value).join('').trim().replace(/\s+/g, ' '),
    offset: parts.find(part => part.type === 'timeZoneName').value,
  }
}

export function formatSlotRange(slot, timeZone) {
  const start = appointmentTimeParts(slot.startsAt, timeZone)
  const end = appointmentTimeParts(slot.endsAt, timeZone)
  const range = start.offset === end.offset
    ? start.time + ' - ' + end.time + ' (' + start.offset + ')'
    : start.time + ' ' + start.offset + ' - ' + end.time + ' ' + end.offset
  const endDate = dateInTimeZone(slot.endsAt, timeZone)
  const nextDate = endDate !== dateInTimeZone(slot.startsAt, timeZone)
  return range + (nextDate ? ' (' + formatCalendarDate(endDate) + ')' : '')
}

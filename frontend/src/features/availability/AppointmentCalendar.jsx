import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui'
import { addDays, addMonths, calendarDays, formatCalendarDate, formatCalendarMonth, LAST_CALENDAR_DATE, monthStart } from './appointmentDateUtils'

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export default function AppointmentCalendar({ month, today, selected, onDateChange, onMonthChange }) {
  const grid = useRef(null)
  const pendingFocus = useRef(false)
  const [focused, setFocused] = useState(null)
  const days = calendarDays(month)
  const availableFocus = [focused, selected, today, month].find(date => date && date >= today && monthStart(date) === month)
  const firstEnabled = availableFocus || days.find(date => date && date >= today)

  useEffect(() => {
    if (pendingFocus.current) {
      grid.current?.querySelector('[data-date="' + firstEnabled + '"]')?.focus()
      pendingFocus.current = false
    }
  }, [month, firstEnabled])

  function handleKey(event, date, index) {
    let target
    switch (event.key) {
      case 'ArrowLeft': target = addDays(date, -1); break
      case 'ArrowRight': target = addDays(date, 1); break
      case 'ArrowUp': target = addDays(date, -7); break
      case 'ArrowDown': target = addDays(date, 7); break
      case 'Home': target = addDays(date, -(index % 7)); break
      case 'End': target = addDays(date, 6 - index % 7); break
      case 'PageUp': target = addMonths(date, -1); break
      case 'PageDown': target = addMonths(date, 1); break
      default: return
    }
    event.preventDefault()
    if (target < today) target = today
    if (target === date) return
    pendingFocus.current = true
    setFocused(target)
    if (monthStart(target) !== month) onMonthChange(monthStart(target))
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" className="shrink-0 px-2" aria-label="Previous month" disabled={month <= monthStart(today)} onClick={() => onMonthChange(monthStart(addMonths(month, -1)))}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </Button>
        <h3 aria-live="polite" className="min-w-0 text-center text-sm font-semibold sm:text-base">{formatCalendarMonth(month)}</h3>
        <Button variant="outline" className="shrink-0 px-2" aria-label="Next month" disabled={month === monthStart(LAST_CALENDAR_DATE)} onClick={() => onMonthChange(monthStart(addMonths(month, 1)))}>
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </Button>
      </div>
      <div ref={grid} role="group" aria-label="Appointment dates" className="grid grid-cols-7 gap-0.5 text-center sm:gap-1">
        {weekdays.map(day => <div key={day} className="py-2 text-[11px] font-semibold text-muted sm:text-xs"><span aria-hidden="true">{day.slice(0, 3)}</span><span className="sr-only">{day}</span></div>)}
        {days.map((date, index) => date ? (
          <button
            key={date}
            type="button"
            data-date={date}
            aria-label={formatCalendarDate(date) + (date === today ? ', today' : '')}
            aria-current={date === today ? 'date' : undefined}
            aria-pressed={date === selected}
            disabled={date < today}
            tabIndex={date === firstEnabled ? 0 : -1}
            onFocus={() => setFocused(date)}
            onKeyDown={event => handleKey(event, date, index)}
            onClick={() => onDateChange(date)}
            className={[
              'flex min-h-11 min-w-0 items-center justify-center rounded-control border text-sm font-medium',
              'disabled:cursor-not-allowed disabled:border-transparent disabled:text-muted disabled:opacity-50',
              date === selected ? 'border-primary bg-primary font-semibold text-surface' :
                date === today ? 'border-primary bg-primary-light text-primary' : 'border-transparent text-foreground hover:bg-primary-light',
            ].join(' ')}
          >{Number(date.slice(8))}</button>
        ) : <span key={'blank-' + index} aria-hidden="true" />)}
      </div>
      <p className="type-caption">Choose a date to check available times. Future dates are selectable before availability is checked.</p>
    </div>
  )
}

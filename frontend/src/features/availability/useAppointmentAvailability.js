import { useEffect, useRef, useState } from 'react'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import { dateInTimeZone, monthStart } from './appointmentDateUtils'
import { loadSelectedDay } from './availabilityApi'

function sameSlot(a, b) {
  return a && b && a.startsAt === b.startsAt && a.endsAt === b.endsAt
}

export default function useAppointmentAvailability(service, initial) {
  const [date, setDate] = useState(initial.from)
  const [month, setMonth] = useState(monthStart(initial.from))
  const [requestKey, setRequestKey] = useState(null)
  const [timeZone, setTimeZone] = useState(initial.timeZone)
  const [selected, setSelected] = useState(null)
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(Date.now)
  const sequence = useRef(0)
  const request = useDiscoveryResource(requestKey, loadSelectedDay)
  const result = requestKey ? request : date ? { status: 'success', data: initial } : { status: 'idle' }
  const zone = result.data?.timeZone || timeZone
  const today = dateInTimeZone(now, zone)
  const visibleMonth = month < monthStart(today) ? monthStart(today) : month
  const currentDate = date && date >= today ? date : null
  const slots = result.status === 'success' && currentDate && result.data.from === currentDate
    ? result.data.slots.filter(slot => Date.parse(slot.startsAt) > now)
    : []
  const matched = selected && selected.date === currentDate && selected.timeZone === zone &&
    slots.some(slot => sameSlot(slot, selected))
  const selection = matched ? selected : null

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (result.status !== 'success') return
    setTimeZone(result.data.timeZone)
    if (selected && !matched) {
      setSelected(null)
      setNotice('The selected time is no longer available. Choose another appointment time.')
    }
  }, [result.status, result.data, selected, matched])

  function requestDate(next) {
    setRequestKey(JSON.stringify([service.id, next, ++sequence.current]))
    setNow(Date.now())
  }

  function chooseDate(next) {
    if (next < dateInTimeZone(Date.now(), zone) || next === currentDate) return
    setDate(next)
    setMonth(monthStart(next))
    setSelected(null)
    setNotice('')
    requestDate(next)
  }

  function changeMonth(next) {
    setMonth(next)
    setDate(null)
    setRequestKey(null)
    setSelected(null)
    setNotice('')
    setNow(Date.now())
  }

  function refresh() {
    if (!currentDate || result.status === 'loading') return
    setNotice('')
    requestDate(currentDate)
  }

  function chooseSlot(slot) {
    if (result.status !== 'success' || !currentDate ||
        Date.parse(slot.startsAt) <= Date.now() || !slots.some(candidate => sameSlot(candidate, slot))) return
    setSelected({
      serviceId: service.id, providerId: service.providerId, date: currentDate,
      startsAt: slot.startsAt, endsAt: slot.endsAt, timeZone: zone,
      durationMinutes: result.data.durationMinutes,
    })
    setNotice('')
  }

  return {
    date: currentDate, month: visibleMonth, today, timeZone: zone, slots,
    status: currentDate ? result.status : 'idle', error: result.error, selection, notice,
    chooseDate, changeMonth, refresh, chooseSlot,
  }
}

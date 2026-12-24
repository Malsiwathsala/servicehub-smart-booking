import { useState } from 'react'
import { Button, Dialog, Input, Textarea } from '@/components/ui'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import { loadProviderPage, loadSchedule, owned } from './providerApi'
import { Notice, Pager, ProviderReady, Resource, panel, useProvider, useProviderWrite, useUnsavedWarning } from './ProviderWorkspace'

const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
const dayLabel = day => day[0] + day.slice(1).toLowerCase()
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export function validateSchedule(periods, zone) {
  try { new Intl.DateTimeFormat('en', { timeZone: zone }).format(0) } catch { return 'Enter a supported IANA time zone.' }
  if (!zone || zone.length > 100) return 'Enter a supported IANA time zone.'
  if (periods.length > 70) return 'Use at most 70 working periods.'
  for (const day of days) {
    const ordered = periods.filter(period => period.dayOfWeek === day).sort((a, b) => a.startTime.localeCompare(b.startTime))
    for (const [index, { startTime, endTime }] of ordered.entries()) {
      if (!timePattern.test(startTime) || !(timePattern.test(endTime) || endTime === '24:00') || startTime >= endTime) return `${dayLabel(day)} periods must use HH:mm and end after they start. Use 24:00 for midnight.`
      if (index && startTime < ordered[index - 1].endTime) return `${dayLabel(day)} periods overlap. Separate them or combine overlapping periods.`
    }
  }
  return ''
}

function ScheduleEditor({ initial, userId }) {
  const [saved, setSaved] = useState(initial)
  const [zone, setZone] = useState(initial.timeZone)
  const [periods, setPeriods] = useState(initial.periods)
  const [confirm, setConfirm] = useState(false)
  const write = useProviderWrite()
  const dirty = zone !== saved.timeZone || JSON.stringify(periods) !== JSON.stringify(saved.periods)
  useUnsavedWarning(dirty)
  function change(index, key, value) {
    setPeriods(current => current.map((period, i) => i === index ? { ...period, [key]: value } : period))
  }
  function save(event) {
    event.preventDefault()
    const error = validateSchedule(periods, zone.trim())
    if (error) write.setNotice({ variant: 'error', text: error })
    else setConfirm(true)
  }
  function commit() {
    setConfirm(false)
    void write.run(async () => {
      const result = await owned('put', 'availability', userId, { body: { timeZone: zone.trim(), periods }, signal: AbortSignal.timeout(20000) })
      setSaved(result)
      setZone(result.timeZone)
      setPeriods(result.periods)
    }, 'Weekly schedule saved.')
  }
  return <section className={panel} aria-labelledby="weekly-schedule">
    <h2 id="weekly-schedule" className="type-section">Weekly schedule</h2>
    <p className="type-secondary">Set local working periods for each day. Leave gaps for recurring breaks and leave a day empty when you are closed.</p>
    <Notice notice={write.notice} />
    <form className="space-y-4" aria-label="Weekly schedule" onSubmit={save}>
      <fieldset className="min-w-0 space-y-4" disabled={write.busy}>
        <Input label="Scheduling time zone" list="provider-timezones" required maxLength={100} value={zone} onChange={event => setZone(event.target.value)} helperText="IANA identifier, for example Asia/Colombo or America/New_York." />
        <datalist id="provider-timezones">{[...new Set([initial.timeZone, ...(Intl.supportedValuesOf?.('timeZone') || [])])].map(name => <option key={name} value={name} />)}</datalist>
        {days.map(day => {
          const rows = periods.map((period, index) => ({ period, index })).filter(({ period }) => period.dayOfWeek === day)
          return <fieldset className="min-w-0 space-y-2 rounded-control border border-line p-3" key={day}>
            <legend className="type-label px-1">{dayLabel(day)}</legend>
            {!rows.length && <p className="type-secondary">Closed</p>}
            {rows.map(({ period, index }, offset) => <div key={index} className="grid min-w-0 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
              <Input label={`${dayLabel(day)} start ${offset + 1}`} required maxLength={5} placeholder="09:00" value={period.startTime} onChange={event => change(index, 'startTime', event.target.value)} />
              <Input label={`${dayLabel(day)} end ${offset + 1}`} required maxLength={5} placeholder="17:00" value={period.endTime} onChange={event => change(index, 'endTime', event.target.value)} />
              <Button variant="outline" aria-label={`Remove ${dayLabel(day)} period ${offset + 1}`} onClick={() => setPeriods(current => current.filter((_, i) => i !== index))}>Remove</Button>
            </div>)}
            <Button variant="ghost" disabled={periods.length >= 70} onClick={() => setPeriods(current => [...current, { dayOfWeek: day, startTime: '', endTime: '' }])}>Add {dayLabel(day)} period</Button>
          </fieldset>
        })}
      </fieldset>
      <Button type="submit" loading={write.busy} disabled={!dirty}>Review schedule changes</Button>
    </form>
    <Dialog open={confirm} onOpenChange={setConfirm} title="Apply weekly schedule?" footer={<><Button variant="outline" onClick={() => setConfirm(false)}>Go back</Button><Button onClick={commit}>Confirm schedule</Button></>}>
      <p>Save {periods.length} working periods in {zone}. The server will reject changes that conflict with active appointments.</p>
    </Dialog>
  </section>
}

// The UTC inputs avoid ambiguity when a local hour repeats during a DST transition.
function utcValue(instant) { return instant ? new Date(instant).toISOString().slice(0, 16) : '' }
function exactInstant(raw, original) { return raw && raw === utcValue(original) ? original : `${raw}:00Z` }
const utcLabel = instant => `${instant.replace('T', ' ').replace(/Z$/, '')} UTC`

function ExceptionEditor({ current, mode, onSave, close, busy }) {
  function submit(event) {
    event.preventDefault()
    if (mode === 'delete') { onSave(); return }
    const fields = new FormData(event.currentTarget)
    const startsAt = exactInstant(fields.get('start'), current?.startsAt)
    const endsAt = exactInstant(fields.get('end'), current?.endsAt)
    const start = Date.parse(startsAt), end = Date.parse(endsAt)
    if (!(end > Date.now() && end > start && end - start <= 366 * 86400000)) {
      event.currentTarget.elements.namedItem('end').setCustomValidity('Use a later end in the future, within 366 days of the start.')
      event.currentTarget.reportValidity()
      return
    }
    onSave({ startsAt, endsAt, reason: fields.get('reason').trim() || null })
  }
  return <form className="space-y-4" onSubmit={submit}>
    {mode === 'delete' ? <p>Remove this closure? The period may become bookable under your regular working hours.</p> : <>
      <p className="type-secondary">Use UTC start and end for holidays, one-off breaks and temporary closures. For a full local day, enter its corresponding UTC boundaries.</p>
      <Input type="datetime-local" name="start" label="Starts at (UTC)" defaultValue={utcValue(current?.startsAt)} required onChange={event => event.currentTarget.form.elements.namedItem('end').setCustomValidity('')} />
      <Input type="datetime-local" name="end" label="Ends at (UTC)" defaultValue={utcValue(current?.endsAt)} required onChange={event => event.currentTarget.setCustomValidity('')} />
      <Textarea name="reason" label="Closure note (optional)" defaultValue={current?.reason || ''} maxLength={500} />
    </>}
    <div className="flex flex-wrap justify-end gap-3"><Button variant="outline" onClick={close} disabled={busy}>Go back</Button><Button type="submit" variant={mode === 'delete' ? 'destructive' : 'primary'} loading={busy}>{mode === 'delete' ? 'Confirm removal' : 'Confirm closure'}</Button></div>
  </form>
}

function Exceptions({ userId, providerId }) {
  const [page, setPage] = useState(0)
  const [dialog, setDialog] = useState(null)
  const resource = useDiscoveryResource(JSON.stringify([userId, providerId, 'availability/exceptions', { page, size: 10 }]), loadProviderPage)
  const write = useProviderWrite()
  function save(body) {
    const { mode, current } = dialog
    const path = current ? `availability/exceptions/${current.id}` : 'availability/exceptions'
    void write.run(async () => {
      await owned({ add: 'post', edit: 'put', delete: 'delete' }[mode], path, userId, { body, signal: AbortSignal.timeout(20000) })
      setDialog(null)
      resource.retry()
    }, 'Availability exceptions updated.', () => { setDialog(null); resource.retry() })
  }
  return <section className={panel} aria-labelledby="provider-exceptions">
    <div className="flex flex-wrap justify-between gap-3"><h2 className="type-section" id="provider-exceptions">Dated closures</h2><Button variant="outline" disabled={write.busy} onClick={() => setDialog({ mode: 'add' })}>Add closure</Button></div>
    <Notice notice={write.notice} />
    <Resource resource={resource} label="closures">{data => <>
      <p className="type-secondary">{data.totalItems ? `${data.totalItems} dated closures` : 'No dated closures on this page.'}</p>
      <ul className="divide-y divide-line">{data.items.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3">
        <div className="min-w-0"><p className="font-medium">{utcLabel(item.startsAt)} to {utcLabel(item.endsAt)}</p>{item.reason && <p className="type-secondary whitespace-pre-wrap">{item.reason}</p>}</div>
        <div className="flex flex-wrap gap-2">{Date.parse(item.endsAt) > Date.now() && <Button variant="outline" onClick={() => setDialog({ mode: 'edit', current: item })}>Edit closure</Button>}<Button variant="ghost" onClick={() => setDialog({ mode: 'delete', current: item })}>Remove closure</Button></div>
      </li>)}</ul>
      <Pager {...{ page, data }} onPage={setPage} />
    </>}</Resource>
    <Dialog open={Boolean(dialog)} title={dialog?.mode === 'delete' ? 'Remove closure?' : dialog?.mode === 'edit' ? 'Edit closure' : 'Add closure'} onOpenChange={open => { if (!open && !write.busy) setDialog(null) }}>
      {dialog && <ExceptionEditor {...dialog} busy={write.busy} onSave={save} close={() => setDialog(null)} />}
    </Dialog>
  </section>
}

function Availability({ providerId }) {
  const { user } = useProvider()
  const schedule = useDiscoveryResource(user.id, loadSchedule)
  return <div className="space-y-6"><h1 className="type-page">Availability</h1><Resource resource={schedule} label="weekly schedule">{initial => <ScheduleEditor initial={initial} userId={user.id} />}</Resource><Exceptions userId={user.id} providerId={providerId} /></div>
}

export default function ProviderAvailabilityPage() {
  return <ProviderReady>{profile => <Availability providerId={profile.id} />}</ProviderReady>
}

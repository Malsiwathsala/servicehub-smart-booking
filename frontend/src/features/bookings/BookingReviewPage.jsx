import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { ArrowLeft, CalendarCheck } from 'lucide-react'
import { Alert, Button, Spinner, Textarea } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import useDiscoveryResource from '@/features/services/useDiscoveryResource'
import BookingSummary from './BookingSummary'
import { buildBookingPayload, loadBookingReview, sameTerms } from './bookingApi'
import { clearBookingFlow, isDraftExpired, readBookingFlow, updateBookingDraft } from './bookingFlowStore'
import { confirmedConflict, submitBooking } from './bookingSubmission'

const resultPath = id => '/customer/booking/result/' + id
const browseClass = 'inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline'
const changePath = selection => '/services/' + selection.serviceId + '?' + new URLSearchParams({ date: selection.date }) + '#appointment-availability'

function readFlowState() {
  try { return { flow: readBookingFlow(), storageError: false } } catch { return { flow: null, storageError: true } }
}

function ReviewMessage({ title, children, selection, onChange }) {
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus() }, [title])
  return (
    <section className="mx-auto max-w-reading space-y-5 rounded-panel border border-line bg-surface p-5 sm:p-8">
      <h1 className="type-page" tabIndex={-1} ref={heading}>{title}</h1>
      <p className="type-body text-muted">{children}</p>
      {selection ? <Link tabIndex={0} className={browseClass} to={changePath(selection)} onClick={onChange}>Choose another appointment time</Link> :
        <Link tabIndex={0} className={browseClass} to="/services">Browse services</Link>}
    </section>
  )
}

function BookingReviewContent({ user, requireReauthentication }) {
  const navigate = useNavigate()
  const [stored, setStored] = useState(readFlowState)
  const flow = stored.flow
  const [override, setOverride] = useState(null)
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [fields, setFields] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(false)
  const mounted = useRef(false)
  const submitting = useRef(false)
  const form = useRef(null)
  const validationController = useRef(null)
  const mismatch = flow?.ownerId && flow.ownerId !== user.id
  const expired = flow?.kind === 'draft' && isDraftExpired(flow)
  const draftReady = flow?.kind === 'draft' && flow.ownerId === user.id && !expired && !failure
  const review = useDiscoveryResource(draftReady ? JSON.stringify(flow.selection) : null, loadBookingReview)
  const snapshot = flow?.kind === 'attempt' ? flow.snapshot : override || review.data
  const changed = flow?.kind === 'draft' && snapshot && !sameTerms(flow.snapshot, snapshot)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; validationController.current?.abort() }
  }, [])

  useEffect(() => {
    if (flow?.kind !== 'draft') return
    try {
      if (mismatch || expired) clearBookingFlow(flow.draftId)
      else if (flow.ownerId === null) setStored({ flow: updateBookingDraft(flow.draftId, user.id), storageError: false })
    } catch {
      setStored({ flow: null, storageError: true })
    }
  }, [flow, mismatch, expired, user.id])

  useEffect(() => {
    if (draftReady && review.status === 'error' && confirmedConflict(review.error)) {
      try { clearBookingFlow(flow.draftId) } catch {}
    }
  }, [draftReady, flow, review.status, review.error])

  useEffect(() => {
    if (Object.values(fields).some(Boolean)) form.current?.querySelector('[aria-invalid="true"]')?.focus()
  }, [fields])

  function acceptTerms() {
    try {
      setStored({ flow: updateBookingDraft(flow.draftId, user.id, snapshot), storageError: false })
      setMessage('')
    } catch {
      setMessage('Unable to save the updated appointment details. Please start again.')
    }
  }

  function abandon() {
    if (flow?.kind === 'draft') clearBookingFlow(flow.draftId)
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting.current || busy || mismatch || expired || changed || !snapshot || flow?.reason === 'blocked') return
    const { payload, errors } = buildBookingPayload(flow.selection, snapshot, address, notes)
    if (Object.keys(errors).length) {
      setFields(errors)
      setMessage('Please review the highlighted fields.')
      return
    }
    submitting.current = true
    setBusy(true)
    setMessage('')
    setFields({})
    let attempted = false
    try {
      // An unresolved replay must reach idempotency lookup even if its slot is
      // now occupied by the booking whose response was lost.
      if (flow.kind === 'draft') {
        validationController.current = new AbortController()
        const fresh = await loadBookingReview(JSON.stringify(flow.selection), validationController.current.signal)
        validationController.current = null
        if (!mounted.current) return
        if (!sameTerms(snapshot, fresh)) {
          setOverride(fresh)
          setMessage('The service details have changed. Review the updated information before requesting an appointment.')
          return
        }
      }
      attempted = true
      const result = await submitBooking(flow.draftId, user.id, payload)
      if (mounted.current) navigate(resultPath(result.bookingId), { replace: true })
    } catch (error) {
      if (!mounted.current) return
      if (confirmedConflict(error)) {
        try { clearBookingFlow(flow.draftId) } catch {}
        setFailure(true)
        return
      }
      if (!attempted) {
        setMessage('Unable to verify the appointment. No booking request was sent. Please try again.')
        return
      }
      const latest = readFlowState()
      if (latest.flow) setStored(latest)
      if (error.status === 401) {
        requireReauthentication(user.id)
        return
      }
      if (error.code === 'ATTEMPT_MISMATCH') {
        setMessage('Enter exactly the original address and notes to recover the same request.')
      } else if (error.code === 'IDEMPOTENCY_CONFLICT') {
        setMessage('The request key is associated with different details. Another booking cannot be safely submitted from this attempt.')
      } else if (error.status === 400) {
        const validation = {}
        for (const issue of error.errors || []) {
          if (['customerAddress', 'customerNotes'].includes(issue.field)) validation[issue.field] = issue.message
        }
        setFields(validation)
        setMessage('The server rejected the appointment details. Review the fields and try again.')
      } else if (error.status === 403) {
        setMessage('Your account is not authorized to request this appointment. Sign in with an eligible customer account.')
      } else if (latest.flow?.kind === 'attempt' || latest.storageError) {
        setMessage('The booking outcome could not be verified. Retry the original request to recover it safely.')
      } else {
        setMessage('The appointment request could not be safely prepared. Please try again.')
      }
    } finally {
      submitting.current = false
      if (mounted.current) setBusy(false)
    }
  }

  if (stored.storageError) return <ReviewMessage title="Unable to recover appointment">Temporary browser storage is unavailable or invalid. You need working session storage to safely submit a booking request.</ReviewMessage>
  if (!flow) return <ReviewMessage title="Choose an appointment first">Select an available date and time from a service page, then return to review your request.</ReviewMessage>
  if (mismatch) return <ReviewMessage title="Appointment belongs to another account">{flow.kind === 'attempt' ? 'Sign in with the original customer account to recover the unresolved booking request.' : 'Choose a new appointment for your current customer account.'}</ReviewMessage>
  if (expired) return <ReviewMessage title="Appointment selection expired" selection={flow.selection} onChange={abandon}>Choose a fresh appointment time before submitting a request.</ReviewMessage>
  if (flow.kind === 'completed') return <Navigate replace to={resultPath(flow.bookingId)} />
  if (failure || (review.status === 'error' && confirmedConflict(review.error))) {
    return <ReviewMessage title="Appointment no longer available" selection={flow.selection} onChange={abandon}>The time or service is no longer available. Choose another available time to make a new request.</ReviewMessage>
  }
  if (flow.kind === 'draft' && review.status === 'error') {
    return <section className="mx-auto max-w-reading space-y-4"><h1 className="type-page">Review appointment</h1><Alert variant="error">Unable to verify your appointment. Your selection has been preserved.</Alert><Button onClick={review.retry}>Retry review</Button><Link className={browseClass} to={changePath(flow.selection)} onClick={abandon}>Change appointment time</Link></section>
  }
  if (!snapshot) return <Spinner label="Checking appointment details" />
  const recovering = flow.kind === 'attempt'
  const blocking = flow.reason === 'blocked'
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      {flow.kind === 'draft' && !busy && <Link to={changePath(flow.selection)} onClick={abandon} className={browseClass}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Change appointment time</Link>}
      <div className="space-y-2">
        <h1 className="type-page">{recovering ? 'Recover appointment request' : 'Review your appointment'}</h1>
        <p className="type-secondary">Review the details before requesting an appointment. Your provider will need to confirm the request.</p>
      </div>
      {recovering && <Alert variant={blocking ? 'error' : 'warning'} title={blocking ? 'Request key conflict' : flow.reason === 'authentication' ? 'Sign-in was required' : 'Booking outcome unverified'}>
        {blocking ? 'A different request used this key. Do not submit another request to recover it.' : 'Retry using exactly the original address and notes. After a refresh, enter those private fields again. If the original values are unavailable, do not submit a different request. The original key is retained and the server will return any booking already created.'}
      </Alert>}
      {changed && <Alert variant="warning" title="Appointment details updated"><div className="space-y-3"><p>Review the current service information and accept the changes before submitting.</p><Button variant="outline" onClick={acceptTerms}>Accept updated details</Button></div></Alert>}
      {message && <Alert variant="error">{message}</Alert>}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <BookingSummary selection={flow.selection} snapshot={snapshot} />
        <form ref={form} noValidate onSubmit={submit} className="min-w-0 space-y-5 rounded-panel border border-line bg-surface p-5 sm:p-6" aria-busy={busy || undefined}>
          <h2 className="type-section">Appointment request</h2>
          {snapshot.deliveryMode === 'ON_SITE' && <Textarea label="Appointment address" name="customerAddress" autoComplete="street-address" required maxLength={500} value={address} error={fields.customerAddress} onChange={event => setAddress(event.target.value)} disabled={busy || blocking} helperText="Required for services at your location. Up to 500 characters." />}
          <Textarea label="Appointment notes (optional)" name="customerNotes" maxLength={1000} value={notes} error={fields.customerNotes} onChange={event => setNotes(event.target.value)} disabled={busy || blocking} helperText="Tell the provider anything relevant to the appointment. Up to 1000 characters." />
          <p className="type-secondary">Your request is subject to availability and provider confirmation. No payment is collected here.</p>
          <Button type="submit" size="lg" leadingIcon={CalendarCheck} loading={busy} disabled={changed || blocking} className="w-full">
            {busy ? 'Processing request...' : recovering ? 'Retry original request' : 'Request appointment'}
          </Button>
          {recovering && !busy && <Link to="/services" className={browseClass}>Return to service discovery</Link>}
        </form>
      </div>
    </section>
  )
}

export default function BookingReviewPage() {
  const auth = useAuth()
  return <BookingReviewContent key={auth.user.id} user={auth.user} requireReauthentication={auth.requireReauthentication} />
}

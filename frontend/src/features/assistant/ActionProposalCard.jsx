import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { CalendarCheck, CheckCircle2, Clock, RefreshCw } from 'lucide-react'
import { Alert, Badge, Button, Card, Dialog, Input, Spinner, Textarea } from '@/components/ui'
import { formatDuration, formatPrice } from '@/features/services/servicePresentation'
import {
  confirmActionProposal,
  dismissActionProposal,
  formatAssistantError,
  formatTimestamp,
  getActionProposal,
} from './assistantApi'

const actionLabels = {
  CREATE: { title: 'Confirm new appointment', badge: 'Create appointment', button: 'Review and confirm' },
  RESCHEDULE: { title: 'Confirm rescheduled appointment', badge: 'Reschedule', button: 'Review and confirm' },
  CANCEL: { title: 'Confirm appointment cancellation', badge: 'Cancel appointment', button: 'Review and cancel' },
}

const statusTone = {
  PENDING: 'warning',
  EXECUTED: 'success',
  DISMISSED: 'neutral',
  EXPIRED: 'error',
}

export default function ActionProposalCard({ ownerId, proposalId }) {
  const [proposal, setProposal] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [dismissing, setDismissing] = useState(false)
  const [actionError, setActionError] = useState(null)

  const loadProposal = useCallback(async (signal) => {
    setLoading(true)
    setError(null)
    try {
      const data = await getActionProposal(ownerId, proposalId, signal)
      setProposal(data)
    } catch (err) {
      const formatted = formatAssistantError(err, 'action')
      if (formatted) setError(formatted)
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [ownerId, proposalId])

  useEffect(() => {
    const controller = new AbortController()
    loadProposal(controller.signal)
    return () => controller.abort()
  }, [loadProposal])

  const expired = Boolean(
    proposal && (proposal.status === 'EXPIRED' || (proposal.status === 'PENDING' && Date.parse(proposal.expiresAt) <= Date.now())),
  )
  const effectiveStatus = expired ? 'EXPIRED' : proposal?.status

  async function handleConfirm(event) {
    event.preventDefault()
    if (!proposal || submitting) return
    setFormError('')
    setActionError(null)
    if (proposal.type === 'CANCEL' && !reason.trim()) {
      setFormError('Please provide a cancellation reason.')
      return
    }
    if (proposal.type === 'CREATE' && proposal.snapshot.terms.deliveryMode === 'ON_SITE' && !address.trim()) {
      setFormError('Please enter the service address for this on-site appointment.')
      return
    }
    if (Date.parse(proposal.expiresAt) <= Date.now()) {
      setProposal(prev => prev ? { ...prev, status: 'EXPIRED' } : prev)
      setDialogOpen(false)
      return
    }
    setSubmitting(true)
    try {
      const result = await confirmActionProposal(ownerId, proposal.id, {
        address: proposal.type !== 'CANCEL' ? address : undefined,
        notes: proposal.type === 'CREATE' ? notes : undefined,
        reason: proposal.type === 'CANCEL' ? reason : undefined,
      })
      setProposal(prev => prev ? { ...prev, status: 'EXECUTED', result } : prev)
      setAddress('')
      setNotes('')
      setReason('')
      setDialogOpen(false)
    } catch (err) {
      const formatted = formatAssistantError(err, 'action')
      if (formatted) setActionError(formatted)
      if (err?.status === 409) {
        await loadProposal()
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDismiss() {
    if (!proposal || dismissing || submitting) return
    setActionError(null)
    setDismissing(true)
    try {
      await dismissActionProposal(ownerId, proposal.id)
      setProposal(prev => prev ? { ...prev, status: 'DISMISSED' } : prev)
    } catch (err) {
      const formatted = formatAssistantError(err, 'action')
      if (formatted) setActionError(formatted)
      if (err?.status === 409) await loadProposal()
    } finally {
      setDismissing(false)
    }
  }

  if (loading && !proposal) {
    return (
      <Card className="mt-3 p-3.5 shadow-none">
        <div className="flex items-center gap-2 text-sm text-muted">
          <Spinner label="Loading appointment proposal" />
          <span>Loading proposal details...</span>
        </div>
      </Card>
    )
  }

  if (error && !proposal) {
    return (
      <div className="mt-3">
        <Alert variant="warning" title="Proposal unavailable">
          <p>{error.message}</p>
          {error.refreshable && (
            <Button variant="outline" size="sm" className="mt-2" onClick={() => loadProposal()}>
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              Retry
            </Button>
          )}
        </Alert>
      </div>
    )
  }

  if (!proposal) return null

  const meta = actionLabels[proposal.type] || actionLabels.CREATE
  const terms = proposal.snapshot.terms
  const zone = proposal.snapshot.timeZone
  const price = formatPrice(terms.price, terms.currency)
  const duration = formatDuration(terms.durationMinutes)
  const isOnSite = terms.deliveryMode === 'ON_SITE'

  return (
    <Card className="mt-3 w-full border-primary/30 bg-surface p-4 shadow-none" aria-label="Appointment action proposal">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarCheck aria-hidden="true" className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">{meta.badge}</span>
        </div>
        <Badge variant={statusTone[effectiveStatus] || 'neutral'}>{effectiveStatus}</Badge>
      </div>

      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
        <div>
          <dt className="text-muted">Service</dt>
          <dd className="font-medium text-foreground">{terms.name}</dd>
        </div>
        {price && (
          <div>
            <dt className="text-muted">Price</dt>
            <dd className="font-medium text-foreground">{price}</dd>
          </div>
        )}
        {duration && (
          <div>
            <dt className="text-muted">Duration</dt>
            <dd className="font-medium text-foreground">{duration}</dd>
          </div>
        )}
        {zone && (
          <div>
            <dt className="text-muted">Provider timezone</dt>
            <dd className="font-medium text-foreground">{zone}</dd>
          </div>
        )}
        {proposal.snapshot.originalStart && (
          <div>
            <dt className="text-muted">Current appointment</dt>
            <dd className="font-medium text-foreground">{formatTimestamp(proposal.snapshot.originalStart, zone)}</dd>
          </div>
        )}
        {proposal.startsAt && (
          <div>
            <dt className="text-muted">{proposal.type === 'RESCHEDULE' ? 'New appointment time' : 'Proposed time'}</dt>
            <dd className="font-medium text-foreground">{formatTimestamp(proposal.startsAt, zone)}</dd>
          </div>
        )}
      </dl>

      {effectiveStatus === 'PENDING' && (
        <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted">
          <Clock aria-hidden="true" className="h-3.5 w-3.5" />
          Proposal expires {formatTimestamp(proposal.expiresAt)}. No appointment change has occurred yet.
        </p>
      )}

      {effectiveStatus === 'EXPIRED' && (
        <Alert variant="warning" className="mt-3" title="Proposal expired">
          Ask the assistant for a new proposal or open the{' '}
          <Link to={`/services/${proposal.serviceId}`} className="font-medium underline">service page</Link> to book directly.
        </Alert>
      )}

      {effectiveStatus === 'DISMISSED' && (
        <p className="mt-3 text-xs text-muted">This proposal was dismissed. No appointment was changed.</p>
      )}

      {effectiveStatus === 'EXECUTED' && proposal.result && (
        <Alert variant="success" className="mt-3" title={`Appointment ${proposal.result.status.toLowerCase()}`}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
              {formatTimestamp(proposal.result.startsAt, zone)}
            </span>
            <Link to={`/customer/bookings/${proposal.result.bookingId}`} className="font-semibold underline">
              View booking details
            </Link>
          </div>
        </Alert>
      )}

      {actionError && !dialogOpen && (
        <Alert variant="error" className="mt-3" title="Action could not be completed">
          <p>{actionError.message}</p>
        </Alert>
      )}

      {effectiveStatus === 'PENDING' && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant={proposal.type === 'CANCEL' ? 'destructive' : 'primary'}
            size="sm"
            disabled={dismissing}
            onClick={() => { setFormError(''); setActionError(null); setDialogOpen(true) }}
          >
            {meta.button}
          </Button>
          <Button variant="outline" size="sm" disabled={dismissing || submitting} onClick={handleDismiss}>
            {dismissing ? 'Dismissing...' : 'Dismiss'}
          </Button>
          <Button variant="ghost" size="sm" disabled={loading} onClick={() => loadProposal()}>
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={open => { if (!submitting) setDialogOpen(open) }}
        title={meta.title}
        description="Details entered here are sent directly to the Serviva booking API and are never shared in chat."
        footer={
          <>
            <Button variant="outline" disabled={submitting} onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form={`confirm-proposal-${proposal.id}`}
              variant={proposal.type === 'CANCEL' ? 'destructive' : 'primary'}
              disabled={submitting}
            >
              {submitting ? 'Confirming...' : proposal.type === 'CANCEL' ? 'Confirm cancellation' : 'Confirm appointment'}
            </Button>
          </>
        }
      >
        <form id={`confirm-proposal-${proposal.id}`} onSubmit={handleConfirm} className="space-y-4">
          <div className="rounded-control border border-line bg-canvas p-3 text-sm">
            <p className="font-semibold text-foreground">{terms.name}</p>
            {price && <p className="text-muted">{price}{duration ? ` · ${duration}` : ''}</p>}
            {proposal.startsAt && (
              <p className="mt-1 text-foreground">
                {formatTimestamp(proposal.startsAt, zone)}{zone ? ` (${zone})` : ''}
              </p>
            )}
            {proposal.snapshot.originalStart && proposal.type === 'CANCEL' && (
              <p className="mt-1 text-foreground">
                {formatTimestamp(proposal.snapshot.originalStart, zone)}{zone ? ` (${zone})` : ''}
              </p>
            )}
          </div>

          {proposal.type !== 'CANCEL' && isOnSite && (
            <Input
              label="Service address"
              required={proposal.type === 'CREATE'}
              helperText={proposal.type === 'RESCHEDULE' ? 'Leave blank to keep your existing appointment address.' : 'Where the provider should arrive.'}
              maxLength={500}
              value={address}
              onChange={event => setAddress(event.target.value)}
              placeholder="Enter street address and landmarks"
            />
          )}

          {proposal.type === 'CREATE' && (
            <Textarea
              label="Booking notes"
              helperText="Optional instructions for the provider (up to 1,000 characters)."
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={event => setNotes(event.target.value)}
              placeholder="Any helpful arrival or preparation notes"
            />
          )}

          {proposal.type === 'CANCEL' && (
            <Textarea
              label="Cancellation reason"
              required
              helperText="Up to 500 characters."
              rows={3}
              maxLength={500}
              value={reason}
              onChange={event => setReason(event.target.value)}
              placeholder="Tell the provider why you are cancelling"
            />
          )}

          {(formError || actionError) && (
            <Alert variant="error" title="Could not confirm">
              <p>{formError || actionError.message}</p>
            </Alert>
          )}
        </form>
      </Dialog>
    </Card>
  )
}

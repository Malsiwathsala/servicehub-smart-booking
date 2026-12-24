import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Alert, Button, Dialog, Input, Select, Textarea } from '@/components/ui'
import { isResourceId } from '@/features/services/serviceQueryParams'
import { RatingSelect, RatingSummary, ReviewCard, ReviewDate, ReviewPages, ReviewResource, reviewLink, reviewPanel } from './ReviewComponents'
import { ReviewFeedback } from './CustomerReviews'
import { useReviewIdentity, useReviewResource } from './reviewApi'
import useReviewWrite from './useReviewWrite'

function Filters({ admin, onApply }) {
  function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = {}
    for (const [name, input] of new FormData(form)) {
      const value = input.trim()
      if (value) values[name] = value
    }
    for (const field of ['providerId', 'serviceId']) {
      if (values[field] && !isResourceId(values[field])) {
        form.elements.namedItem(field).setCustomValidity('Enter a valid record ID.')
        form.reportValidity()
        return
      }
    }
    onApply(values)
  }
  const clearError = event => event.currentTarget.setCustomValidity('')
  return <form className={reviewPanel} onSubmit={submit}>
    <div className="grid gap-3 sm:grid-cols-2">
      <RatingSelect />
      <Input label="Service ID" name="serviceId" maxLength={36} onChange={clearError} />
      {admin && <>
        <Input label="Provider ID" name="providerId" maxLength={36} onChange={clearError} />
        <Input label="Search review text or service" name="q" maxLength={100} />
        <Select label="Moderation status" name="status">
          <option value="">All statuses</option><option value="PUBLISHED">Published</option><option value="HIDDEN">Hidden</option><option value="WITHDRAWN">Withdrawn</option>
        </Select>
      </>}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button type="submit">Apply filters</Button>
      <Button type="reset" variant="outline" onClick={() => onApply({})}>Clear filters</Button>
    </div>
  </form>
}

function FeedbackDirectory({ userId, admin }) {
  const [filters, setFilters] = useState({})
  const [page, setPage] = useState(0)
  const list = useReviewResource(admin ? 'admin/reviews' : 'provider/reviews', userId, { ...filters, page })
  const summary = useReviewResource(admin ? null : 'provider/reviews/summary', userId)
  return <section className="space-y-5">
    <h1 className="type-page">{admin ? 'Review moderation' : 'Customer feedback'}</h1>
    {!admin && <>
      <ReviewResource resource={summary} label="provider ratings">{data => <RatingSummary summary={data} />}</ReviewResource>
      <p className="type-secondary">Ratings reflect published feedback for publicly visible services. Your list also includes hidden feedback.</p>
    </>}
    <Filters admin={admin} onApply={values => { setFilters(values); setPage(0) }} />
    <ReviewResource resource={list} label="review results">{data => <>
      {data.items.length ? data.items.map(review => <ReviewCard key={review.id} review={review} privateView showService>
        {admin ? <Link className={reviewLink} to={review.id}>View moderation details</Link>
          : <Link className={reviewLink} to={`/provider/services/${review.serviceId}`}>View owned service</Link>}
      </ReviewCard>) : <p role="status">No reviews match these filters.</p>}
      <ReviewPages data={data} onPage={setPage} />
    </>}</ReviewResource>
  </section>
}

export function ProviderReviews() {
  const userId = useReviewIdentity()
  return <FeedbackDirectory key={userId} userId={userId} />
}

export function AdminReviews() {
  const userId = useReviewIdentity()
  return <FeedbackDirectory key={userId} userId={userId} admin />
}

function Moderation({ record, userId }) {
  const [current, setCurrent] = useState(record)
  const [open, setOpen] = useState(false)
  const { review, history } = current
  const path = `admin/reviews/${review.id}`
  const write = useReviewWrite(userId,path,setCurrent)
  const restoring = review.status === 'HIDDEN'
  const label = restoring ? 'Restore review' : 'Hide review'

  function submit(event) {
    event.preventDefault()
    const field = event.currentTarget.elements.namedItem('reason')
    const reason = field.value.trim()
    if (!reason) {
      field.setCustomValidity('Enter a moderation reason.')
      field.reportValidity()
      return
    }
    setOpen(false)
    void write.run({ method: 'patch', path: `${path}/moderation`,
      body: { status: restoring ? 'PUBLISHED' : 'HIDDEN', version: review.version, reason }, result: setCurrent,
      message: restoring ? 'Review restored.' : 'Review hidden.' })
  }
  return <div className="space-y-4">
    <ReviewFeedback write={write} />
    <ReviewCard review={review} privateView showService>
      <div className="flex flex-wrap gap-3">
        <Link className={reviewLink} to={`/admin/bookings/${review.bookingId}`}>View appointment</Link>
        <Link className={reviewLink} to={`/admin/services/${review.serviceId}`}>View service</Link>
        <Link className={reviewLink} to={`/admin/providers/${review.providerId}`}>View provider</Link>
      </div>
    </ReviewCard>
    {review.status === 'WITHDRAWN' ? <p className="type-secondary">Customer withdrawal is permanent.</p>
      : <Button variant={restoring ? 'primary' : 'destructive'} onClick={() => setOpen(true)} disabled={write.busy || write.blocked}>{label}</Button>}
    <Dialog open={open} onOpenChange={setOpen} title={`${label}?`}
      description={restoring ? 'This restores the review to public results when the service is visible.' : 'This removes the review and its rating from public results.'}>
      {open && <form className="space-y-4" onSubmit={submit}>
        <Textarea label="Moderation reason" name="reason" required maxLength={300} helperText="Describe the policy reason without private information."
          onChange={event => event.currentTarget.setCustomValidity('')} />
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Go back</Button><Button type="submit">Confirm moderation</Button></div>
      </form>}
    </Dialog>
    <section className={reviewPanel} aria-label="Moderation history">
      <h2 className="type-section">Moderation history</h2>
      {history.length ? <ol className="divide-y divide-line">{history.map((event, index) => <li className="space-y-1 py-3 [overflow-wrap:anywhere]" key={index}>
        <p className="font-semibold">{event.beforeStatus} → {event.afterStatus}</p>
        <p className="type-secondary"><ReviewDate value={event.occurredAt} /> · Administrator {event.actorId}</p>
        <p>{event.reason}</p>
      </li>)}</ol> : <p className="type-secondary">No moderation actions recorded.</p>}
    </section>
  </div>
}

export function AdminReviewDetail() {
  const { reviewId } = useParams()
  const userId = useReviewIdentity()
  const valid = isResourceId(reviewId)
  const resource = useReviewResource(valid ? `admin/reviews/${reviewId}` : null, userId)
  return <section className="space-y-4">
    <Link className={reviewLink} to="/admin/reviews">Back to review moderation</Link>
    <h1 className="type-page">Review moderation details</h1>
    {!valid && <Alert variant="error">This review identifier is invalid.</Alert>}
    <ReviewResource resource={resource} label="review moderation details">{record => <Moderation key={`${userId}:${reviewId}`} record={record} userId={userId} />}</ReviewResource>
  </section>
}

import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Alert, Button, Dialog, Select } from '@/components/ui'
import { isResourceId } from '@/features/services/serviceQueryParams'
import { ReviewCard, ReviewForm, ReviewPages, ReviewResource, reviewLink } from './ReviewComponents'
import { useReviewIdentity, useReviewResource } from './reviewApi'
import useReviewWrite from './useReviewWrite'

export function ReviewFeedback({ write }) {
  return <>
    {write.message && <Alert variant={write.message[0]}>{write.message[1]}</Alert>}
    {write.blocked && <Button variant="outline" loading={write.busy} onClick={write.retry}>Check current review</Button>}
  </>
}

function CustomerEditor({ userId, bookingId, initial, eligible }) {
  const [review, setReview] = useState(initial)
  const [canCreate, setCanCreate] = useState(eligible)
  const [edit, setEdit] = useState(!initial && eligible)
  const [withdraw, setWithdraw] = useState(false)
  const path = review ? `customer/reviews/${review.id}` : `customer/bookings/${bookingId}/review`
  function accept(record) {
    setReview(record)
    setEdit(false)
  }
  const write = useReviewWrite(userId, path, record => {
    if ('eligible' in record) {
      setCanCreate(record.eligible)
      setReview(record.review)
      setEdit(!record.review && record.eligible)
    } else accept(record)
  })
  function save(body) {
    void write.run({ method: review ? 'patch' : 'post', path, body, result: accept, message: review ? 'Review updated.' : 'Review published.' })
  }
  function confirmWithdrawal() {
    setWithdraw(false)
    void write.run({ method: 'patch', path: `${path}/withdraw`, body: { version: review.version }, result: accept, message: 'Review withdrawn.' })
  }
  const changeable = review && review.status !== 'WITHDRAWN'
  return <div className="space-y-4">
    <ReviewFeedback write={write} />
    {review && <ReviewCard review={review} privateView showService>
      <div className="flex flex-wrap gap-3">
        <Link className={reviewLink} to={`/customer/bookings/${review.bookingId}`}>View appointment</Link>
        <Link className={reviewLink} to={`/services/${review.serviceId}`}>View service</Link>
        {changeable && <><Button variant="outline" disabled={write.busy || write.blocked} onClick={() => setEdit(open => !open)}>{edit ? 'Close editor' : 'Edit review'}</Button>
          <Button variant="destructive" disabled={write.busy || write.blocked} onClick={() => setWithdraw(true)}>Withdraw review</Button></>}
      </div>
    </ReviewCard>}
    {review?.status === 'HIDDEN' && <p className="type-secondary">An administrator has hidden this review. Edits leave it hidden.</p>}
    {review?.status === 'WITHDRAWN' && <p className="type-secondary">This review is withdrawn. The appointment cannot be reviewed again.</p>}
    {!review && !canCreate && <p className="type-secondary">Only a completed appointment can be reviewed.</p>}
    {edit && (changeable || (!review && canCreate)) && <ReviewForm key={review?.version ?? 'new'} review={review} onSave={save} busy={write.busy} blocked={write.blocked} />}
    <Dialog open={withdraw} onOpenChange={setWithdraw} title="Withdraw this review?"
      description="Withdrawal removes the review and its rating from public results. This appointment cannot be reviewed again.">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setWithdraw(false)}>Keep review</Button>
        <Button variant="destructive" onClick={confirmWithdrawal}>Confirm withdrawal</Button>
      </div>
    </Dialog>
  </div>
}

export function BookingReviewEntry({ bookingId, userId }) {
  const resource = useReviewResource(`customer/bookings/${bookingId}/review`, userId)
  const [started, setStarted] = useState(false)
  return <section className="space-y-4" aria-label="Appointment review">
    <h2 className="type-section">Appointment review</h2>
    <ReviewResource resource={resource} label="review eligibility">{data => {
      if (data.review && !started) return <Link className={reviewLink} to={`/customer/reviews/${data.review.id}`}>{data.review.status === 'WITHDRAWN' ? 'View review' : 'Edit or view review'}</Link>
      if (data.eligible && !started) return <Button onClick={() => setStarted(true)}>Write a review</Button>
      return <CustomerEditor key={`${userId}:${bookingId}`} userId={userId} bookingId={bookingId} initial={data.review} eligible={data.eligible} />
    }}</ReviewResource>
  </section>
}

export function CustomerReviewDetail() {
  const { reviewId } = useParams()
  const userId = useReviewIdentity()
  const resource = useReviewResource(isResourceId(reviewId) ? `customer/reviews/${reviewId}` : null, userId)
  return <section className="space-y-4">
    <Link className={reviewLink} to="/customer/reviews">Back to my reviews</Link>
    <h1 className="type-page">Review details</h1>
    {!isResourceId(reviewId) && <Alert variant="error">This review identifier is invalid.</Alert>}
    <ReviewResource resource={resource} label="review details">{review =>
      <CustomerEditor key={`${userId}:${review.id}`} userId={userId} bookingId={review.bookingId} initial={review} />
    }</ReviewResource>
  </section>
}

export function CustomerReviews() {
  const userId = useReviewIdentity()
  const [query, setQuery] = useState({ status: '', page: 0 })
  const resource = useReviewResource('customer/reviews', userId, { status: query.status || undefined, page: query.page })
  return <section className="space-y-4">
    <h1 className="type-page">My reviews</h1>
    <Select label="Review status" value={query.status} onChange={event => setQuery({ status: event.target.value, page: 0 })}>
      <option value="">All statuses</option><option value="PUBLISHED">Published</option><option value="HIDDEN">Hidden</option><option value="WITHDRAWN">Withdrawn</option>
    </Select>
    <ReviewResource resource={resource} label="my reviews">{data => <>
      {data.items.length ? data.items.map(review => <ReviewCard key={review.id} review={review} privateView showService>
        <Link className={reviewLink} to={review.id}>{review.status === 'WITHDRAWN' ? 'View review' : 'Manage review'}</Link>
      </ReviewCard>) : <p role="status">No reviews found.</p>}
      <ReviewPages data={data} onPage={page => setQuery({ ...query, page })} />
    </>}</ReviewResource>
  </section>
}

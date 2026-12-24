import { useId } from 'react'
import { Star } from 'lucide-react'
import { Badge, Button, ErrorState, Input, Select, Skeleton, Textarea } from '@/components/ui'

export const reviewPanel = 'min-w-0 space-y-4 rounded-panel border border-line bg-surface p-4 sm:p-6'
export const reviewLink = 'font-semibold text-primary underline underline-offset-4'

export function StarRating({ averageRating, reviewCount }) {
  if (!reviewCount) return <span className="type-secondary">No reviews yet</span>
  return <span className="inline-flex flex-wrap items-center gap-1.5 text-sm font-semibold">
    <Star aria-hidden="true" className="h-4 w-4 fill-current text-primary" />
    <span>{Number(averageRating).toFixed(2)} out of 5</span>
    <span className="type-secondary">({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})</span>
  </span>
}

export function RatingSummary({ summary }) {
  return <section className={reviewPanel} aria-label="Rating summary">
    <h3 className="type-section">Rating summary</h3>
    <StarRating {...summary} />
    {summary.reviewCount > 0 && <ul className="space-y-2" aria-label="Rating distribution">
      {[[5, 'five'], [4, 'four'], [3, 'three'], [2, 'two'], [1, 'one']].map(([rating, key]) => <li key={key} className="grid grid-cols-[4rem_1fr_auto] items-center gap-3 text-sm">
        <span>{rating} {rating === 1 ? 'star' : 'stars'}</span>
        <span aria-hidden="true" className="h-2 rounded-full bg-line"><span className="block h-full rounded-full bg-primary" style={{ width: `${100 * summary[key] / summary.reviewCount}%` }} /></span>
        <span className="tabular-nums">{summary[key]}</span>
      </li>)}
    </ul>}
  </section>
}

export function RatingInput({ value = 0 }) {
  const id = useId()
  return <fieldset className="space-y-2">
    <legend className="type-label">Rating (required)</legend>
    <div className="flex flex-wrap gap-1">{[1, 2, 3, 4, 5].map(star => <label key={star} htmlFor={id + star} className="relative cursor-pointer">
      <input className="peer sr-only" type="radio" name="rating" value={star} id={id + star} required defaultChecked={value === star} />
      <span aria-hidden="true" className="flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-control border border-control-border px-1 text-sm font-semibold text-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
        <Star className="h-4 w-4" aria-hidden="true" />{star}
      </span>
      <span className="sr-only">{star} {star === 1 ? 'star' : 'stars'}</span>
    </label>)}</div>
  </fieldset>
}

export function ReviewStatus({ status }) {
  return <Badge variant={status === 'PUBLISHED' ? 'success' : status === 'HIDDEN' ? 'warning' : 'neutral'}>
    {status.toLowerCase().replace(/^./, letter => letter.toUpperCase())}
  </Badge>
}

export function ReviewDate({ value }) {
  return <time dateTime={value}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value))}</time>
}

export function ReviewCard({ review, showService = false, privateView = false, children }) {
  return <article className={reviewPanel}>
    <header className="flex flex-wrap items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1 text-sm font-semibold"><Star className="h-4 w-4 fill-current text-primary" aria-hidden="true" />{review.rating} out of 5 stars</span>
      {privateView ? <ReviewStatus status={review.status} /> : <Badge variant="success">Verified booking</Badge>}
    </header>
    <p className="type-secondary">{!privateView && 'Verified customer · '}<ReviewDate value={review.createdAt} /></p>
    {showService && <p className="type-secondary [overflow-wrap:anywhere]">{review.serviceName}</p>}
    {review.title && <h3 className="type-card [overflow-wrap:anywhere]">{review.title}</h3>}
    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{review.content}</p>
    {privateView && review.updatedAt !== review.createdAt && <p className="type-secondary">Updated <ReviewDate value={review.updatedAt} /></p>}
    {children}
  </article>
}

export function ReviewForm({ review, onSave, busy, blocked }) {
  function submit(event) {
    event.preventDefault()
    if (busy || blocked) return
    const fields = new FormData(event.currentTarget)
    const rating = Number(fields.get('rating'))
    const title = (fields.get('title') || '').trim()
    const content = (fields.get('content') || '').trim()
    if (!content) {
      const control = event.currentTarget.elements.namedItem('content')
      control.setCustomValidity('Write a review before submitting.')
      control.reportValidity()
      return
    }
    if (rating >= 1 && rating <= 5) onSave({ rating, title, content, ...(review ? { version: review.version } : {}) })
  }

  return <form className={reviewPanel} onSubmit={submit}>
    <fieldset disabled={busy || blocked} className="space-y-4">
      <RatingInput value={review?.rating} />
      <Input name="title" label="Review title (optional)" maxLength={100} defaultValue={review?.title || ''} />
      <Textarea name="content" label="Review text" required maxLength={2000} defaultValue={review?.content || ''}
        helperText="Up to 2,000 characters. Leave out addresses, contact details, and other private information."
        onChange={event => event.currentTarget.setCustomValidity('')} />
    </fieldset>
    <Button type="submit" loading={busy} disabled={blocked}>{review ? 'Save review' : 'Publish review'}</Button>
  </form>
}

export function ReviewResource({ resource, label, children }) {
  if (resource.status === 'loading') return <div className={reviewPanel} role="status"><span className="sr-only">Loading {label}</span><Skeleton className="h-8" /><Skeleton className="h-16" /></div>
  if (resource.status === 'error') return <ErrorState title={`Unable to load ${label}`} description={resource.error.status === 404 ? 'This record is unavailable.' : 'Try again to retrieve the latest information.'} action={<Button onClick={resource.retry}>Try again</Button>} />
  return resource.status === 'success' ? children(resource.data) : null
}

export function ReviewPages({ data, onPage }) {
  return <nav aria-label="Review pages" className="flex flex-wrap items-center gap-2">
    <span className="type-secondary" role="status">{data.totalItems} results · Page {data.page + 1} of {data.totalPages || 1}</span>
    <Button variant="outline" disabled={data.page === 0} onClick={() => onPage(data.page - 1)}>Previous</Button>
    <Button variant="outline" disabled={data.page + 1 >= data.totalPages} onClick={() => onPage(data.page + 1)}>Next</Button>
  </nav>
}

export function RatingSelect({ value, onChange, name = 'rating' }) {
  return <Select label="Filter by stars" name={name} value={value} onChange={onChange}>
    <option value="">All ratings</option>
    {[5, 4, 3, 2, 1].map(rating => <option key={rating} value={rating}>{rating} {rating === 1 ? 'star' : 'stars'}</option>)}
  </Select>
}

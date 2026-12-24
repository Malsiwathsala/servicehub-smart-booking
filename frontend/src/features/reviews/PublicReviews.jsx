import { useState } from 'react'
import { Select } from '@/components/ui'
import { RatingSelect, RatingSummary, ReviewCard, ReviewPages, ReviewResource } from './ReviewComponents'
import { useReviewResource } from './reviewApi'

export default function PublicReviews({ resource, id }) {
  const [filters, setFilters] = useState({ rating: '', sort: 'NEWEST', page: 0 })
  const path = `${resource}/${id}`
  const summary = useReviewResource(`${path}/ratings`)
  const list = useReviewResource(`${path}/reviews`, null, { ...filters, rating: filters.rating || undefined })
  const update = event => setFilters({ ...filters, [event.target.name]: event.target.value, page: 0 })
  return <section className="space-y-5" aria-label="Customer reviews">
    <h2 className="type-section">Customer reviews</h2>
    <ReviewResource resource={summary} label="rating summary">{data => <RatingSummary summary={data} />}</ReviewResource>
    <div className="grid gap-3 sm:grid-cols-2">
      <RatingSelect value={filters.rating} onChange={update} />
      <Select name="sort" label="Sort reviews" value={filters.sort} onChange={update}>
        <option value="NEWEST">Newest first</option><option value="OLDEST">Oldest first</option>
        <option value="HIGHEST">Highest rating</option><option value="LOWEST">Lowest rating</option>
      </Select>
    </div>
    <ReviewResource resource={list} label="customer reviews">{data => <>
      {data.items.length ? data.items.map(review => <ReviewCard key={review.id} review={review} showService={resource === 'providers'} />)
        : <p role="status" className="type-secondary">No published reviews match these options.</p>}
      <ReviewPages data={data} onPage={page => setFilters({ ...filters, page })} />
    </>}</ReviewResource>
  </section>
}

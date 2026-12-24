import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router'
import { api } from '@/features/auth/authSession'
import RequireRole from '@/routes/RequireRole'
import { BookingReviewEntry, CustomerReviews } from './CustomerReviews'
import { RatingInput, ReviewForm, StarRating } from './ReviewComponents'
import PublicReviews from './PublicReviews'
import { AdminReviewDetail, ProviderReviews } from './ReviewWorkspaces'
import { parseServiceQuery, serviceSearchParams } from '@/features/services/serviceQueryParams'

const { session } = vi.hoisted(() => ({ session: { current: null } }))
vi.mock('@/features/auth/AuthContext', () => ({ useAuth: () => session.current }))
vi.mock('@/features/auth/authSession', () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }))

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const actor = { id: id(1) }
const review = { id: id(2), bookingId: id(3), serviceId: id(4), providerId: id(5), serviceName: 'Fixture service',
  rating: 4, title: 'Fixture title', content: '<b>Review text</b>', status: 'PUBLISHED', version: 0,
  createdAt: '2032-03-01T09:00:00Z', updatedAt: '2032-03-01T09:00:00Z' }
const summary = { reviewCount: 1, averageRating: 4, one: 0, two: 0, three: 0, four: 1, five: 0 }
const page = (items = [review]) => ({ items, page: 0, totalPages: 1, totalItems: items.length })
const bookingPath = `customer/bookings/${review.bookingId}/review`
let dialogMethods

beforeEach(() => {
  vi.resetAllMocks()
  session.current = { status: 'authenticated', role: 'CUSTOMER', user: actor }
  dialogMethods = [HTMLDialogElement.prototype.showModal, HTMLDialogElement.prototype.close]
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
  api.get.mockImplementation(async path => {
    if (path === bookingPath) return { eligible: true, review: null }
    if (path.startsWith('admin/reviews/')) return { review, history: [] }
    if (path.endsWith('/ratings') || path.endsWith('/summary')) return summary
    return page()
  })
})

afterEach(() => {
  cleanup()
  ;[HTMLDialogElement.prototype.showModal, HTMLDialogElement.prototype.close] = dialogMethods
})

const inRouter = element => render(<MemoryRouter>{element}</MemoryRouter>)
const bookingEntry = () => inRouter(<BookingReviewEntry bookingId={review.bookingId} userId={actor.id} />)

function enterReview() {
  fireEvent.click(screen.getByRole('radio', { name: '4 stars' }))
  fireEvent.change(screen.getByLabelText(/Review text/), { target: { value: 'Useful service feedback' } })
}

it('uses a named native radio group with the selected rating in form data', () => {
  render(<form><RatingInput value={3} /></form>)
  const group = screen.getByRole('group', { name: /Rating/ })
  expect(within(group).getAllByRole('radio')).toHaveLength(5)
  expect(within(group).getByRole('radio', { name: '3 stars' }).checked).toBe(true)
  const choice = within(group).getByRole('radio', { name: '5 stars' })
  choice.focus()
  fireEvent.click(choice)
  expect(document.activeElement).toBe(choice)
  expect(new FormData(choice.form).get('rating')).toBe('5')
})

it('requires nonblank text before invoking the form submission', () => {
  const save = vi.fn()
  render(<ReviewForm onSave={save} />)
  const control = screen.getByLabelText(/Review text/)
  fireEvent.click(screen.getByRole('radio', { name: '4 stars' }))
  fireEvent.change(control, { target: { value: '  ' } })
  fireEvent.submit(control.form)
  expect(control.validationMessage).toBe('Write a review before submitting.')
  expect(save).not.toHaveBeenCalled()
})

it('uses backend eligibility before displaying a write action', async () => {
  api.get.mockResolvedValueOnce({ eligible: false, review: null })
  bookingEntry()
  expect(await screen.findByText('Only a completed appointment can be reviewed.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Write a review' })).toBeNull()
})

it('publishes a completed booking review once even when the form is submitted twice', async () => {
  let resolve
  api.post.mockImplementation(() => new Promise(done => { resolve = done }))
  bookingEntry()
  fireEvent.click(await screen.findByRole('button', { name: 'Write a review' }))
  enterReview()
  const form = screen.getByRole('button', { name: 'Publish review' }).form
  fireEvent.submit(form)
  fireEvent.submit(form)
  expect(api.post).toHaveBeenCalledExactlyOnceWith(bookingPath, expect.objectContaining({
    expectedUserId: actor.id, body: { rating: 4, title: '', content: 'Useful service feedback' },
  }))
  resolve(review)
  expect(await screen.findByText('Review published.')).toBeTruthy()
  expect(screen.getByText(review.content)).toBeTruthy()
})

it('reads the existing review after an interrupted create and does not repeat the write', async () => {
  api.get.mockResolvedValueOnce({ eligible: true, review: null }).mockResolvedValueOnce({ eligible: false, review })
  api.post.mockRejectedValueOnce(new Error('Interrupted'))
  bookingEntry()
  fireEvent.click(await screen.findByRole('button', { name: 'Write a review' }))
  enterReview()
  fireEvent.click(screen.getByRole('button', { name: 'Publish review' }))
  expect(await screen.findByText(/latest review was retrieved/)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Edit review' })).toBeTruthy()
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(api.get).toHaveBeenLastCalledWith(bookingPath, expect.objectContaining({ expectedUserId: actor.id }))
})

it('edits a review with its version and confirms withdrawal explicitly', async () => {
  api.post.mockResolvedValueOnce(review)
  api.patch.mockResolvedValueOnce({ ...review, status: 'HIDDEN', version: 1 })
    .mockResolvedValueOnce({ ...review, status: 'WITHDRAWN', version: 2 })
  bookingEntry()
  fireEvent.click(await screen.findByRole('button', { name: 'Write a review' }))
  enterReview()
  fireEvent.click(screen.getByRole('button', { name: 'Publish review' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Edit review' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  expect(await screen.findByText(/Edits leave it hidden/)).toBeTruthy()
  expect(api.patch).toHaveBeenCalledWith(`customer/reviews/${review.id}`, expect.objectContaining({ body: expect.objectContaining({ version: 0 }) }))
  fireEvent.click(screen.getByRole('button', { name: 'Withdraw review' }))
  expect(api.patch).toHaveBeenCalledTimes(1)
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm withdrawal' }))
  expect(await screen.findByText('Review withdrawn.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Edit review' })).toBeNull()
})

it('renders public content as literal text and fetches rating filters on the server', async () => {
  inRouter(<PublicReviews resource="services" id={review.serviceId} />)
  expect(await screen.findByText(review.content)).toBeTruthy()
  expect(document.querySelector('article b')).toBeNull()
  expect(screen.getByText('4.00 out of 5')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Filter by stars'), { target: { value: '4' } })
  await screen.findByText(review.content)
  expect(api.get).toHaveBeenCalledWith(`services/${review.serviceId}/reviews`, expect.objectContaining({ query: { rating: '4', sort: 'NEWEST', page: 0 } }))
})

it('labels unrated services and preserves the minimum rating in catalog URLs', () => {
  render(<StarRating averageRating={null} reviewCount={0} />)
  expect(screen.getByText('No reviews yet')).toBeTruthy()
  const { query, invalid } = parseServiceQuery(new URLSearchParams('minRating=4.25&sort=rating'))
  expect(invalid).toBe(false)
  expect(serviceSearchParams(query).get('minRating')).toBe('4.25')
  expect(query.sort).toBe('rating')
})

it('shows loading, error recovery and empty customer review states', async () => {
  api.get.mockRejectedValueOnce({ status: 503 }).mockResolvedValueOnce(page([]))
  inRouter(<CustomerReviews />)
  expect(screen.getByRole('status')).toBeTruthy()
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('No reviews found.')).toBeTruthy()
})

it('loads owner-scoped provider feedback without write controls', async () => {
  session.current.role = 'PROVIDER'
  inRouter(<ProviderReviews />)
  expect(await screen.findByText(review.content)).toBeTruthy()
  expect(api.get).toHaveBeenCalledWith('provider/reviews', expect.objectContaining({ expectedUserId: actor.id }))
  expect(screen.queryByRole('button', { name: 'Hide review' })).toBeNull()
})

it('denies cross-role moderation before requesting data', async () => {
  render(<MemoryRouter initialEntries={[`/admin/reviews/${review.id}`]}><Routes>
    <Route path="/403" element={<h1>Denied</h1>} />
    <Route element={<RequireRole role="ADMIN" />}><Route path="/admin/reviews/:reviewId" element={<AdminReviewDetail />} /></Route>
  </Routes></MemoryRouter>)
  expect(await screen.findByRole('heading', { name: 'Denied' })).toBeTruthy()
  expect(api.get).not.toHaveBeenCalled()
})

it('requires a moderation reason and renders the audited decision', async () => {
  session.current.role = 'ADMIN'
  const hidden = { ...review, status: 'HIDDEN', version: 1 }
  api.patch.mockResolvedValueOnce({ review: hidden, history: [{ actorId: actor.id, beforeStatus: 'PUBLISHED',
    afterStatus: 'HIDDEN', reason: 'Policy review fixture', occurredAt: review.createdAt }] })
  render(<MemoryRouter initialEntries={[`/admin/reviews/${review.id}`]}><Routes>
    <Route path="/admin/reviews/:reviewId" element={<AdminReviewDetail />} />
  </Routes></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: 'Hide review' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Hide review?' }))
  fireEvent.change(dialog.getByLabelText(/Moderation reason/), { target: { value: 'Policy review fixture' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Confirm moderation' }))
  expect(await screen.findByText('Review hidden.')).toBeTruthy()
  expect(screen.getByText('PUBLISHED → HIDDEN')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Restore review' })).toBeTruthy()
})

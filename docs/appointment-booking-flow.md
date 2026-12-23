# Customer appointment booking flow

Milestone 5.10 connects Serviva's public service availability selection to a customer-only review and confirmed submission flow. Guests can check availability and select a slot. Continue to review stores the non-sensitive draft and navigates to /customer/booking/review. The existing CUSTOMER route guard sends guests to login with a validated internal return destination. Registered customers explicitly sign in, review the appointment and submit. Providers and administrators see customer-only guidance on the public calendar, and the role guard and backend enforce authorization.

The review and result routes use the existing PublicLayout. The result URL is /customer/booking/result/:bookingId, distinct from future customer booking management. Change appointment time returns to the same service and provider-local date, with a fresh availability request. Opening review, logging in, restoring a draft, selecting a slot and refreshing a result never submit a booking.

## Backend contracts

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | /api/services/{id} | Public |
| GET | /api/services/{id}/availability?from={date}&to={date} | Public |
| POST | /api/customer/bookings | CUSTOMER bearer token |
| GET | /api/customer/bookings/{id} | Owning CUSTOMER bearer token |

Creation sends serviceId and the exact startsAt timestamp. For ON_SITE services, customerAddress is required (up to 500 characters). customerNotes is optional (up to 1000 characters). The backend calculates endsAt, provider, customer, price, currency, duration, service snapshots and booking status. Review displays public service information and appointment times returned by availability. No price, customer ID, provider ID, end time or status is supplied in the POST. The optional backend Idempotency-Key header is used for every frontend submission, with a secure UUID matching the backend 1–100 character validation. HTTP 201 returns BookingDetail with booking and events. The backend checks ownership for detail requests and responds with 404 to inaccessible bookings.

## Review and revalidation

The calendar passes actual service/provider UUIDs, provider-local date, exact interval timestamps, timezone and duration from its current selection. The draft also stores a public snapshot of material service terms. Review fetches the service and the selected day's availability in parallel, and matches the exact interval, service, provider, timezone and duration. The final Request appointment action revalidates both resources again. If price, service name, provider name, location or delivery terms change, the current details are displayed and the customer must accept them before making another explicit submission. An incompatible slot, duration, provider or timezone requires choosing a new time. No alternate interval is substituted.

A final race can still occur after revalidation. The server transaction and PostgreSQL exclusion constraint remain authoritative, and the returned price and duration snapshots are used for the result.

## Draft and attempt state

bookingFlowStore uses the versioned, tab-scoped sessionStorage key serviva.booking.flow.v1. A normal draft contains only the public selection, service snapshot, creation time and optional verified customer UUID. Guest drafts bind to the first verified customer at review. Drafts expire after 30 minutes or when the appointment starts. A draft belonging to another customer cannot be submitted and must be replaced with a new selection. An unresolved attempt is retained for the tab session, including after the appointment start, because an earlier request may already have committed. A completed record retains the booking ID and public timezone context for safe result navigation; it is replaced by a new explicitly selected draft.

An attempt adds the owner UUID, secure UUID idempotency key, payload digest and recovery reason. The exact normalized JSON payload is hashed with the idempotency key using SHA-256. Address and notes remain in form memory; their raw values are never placed in sessionStorage, URLs or logs. After a reload or reauthentication, the customer re-enters the original private fields, if any, and the digest must match before replay. Restored UUIDs, dates, timestamps, timezone, duration, snapshot and attempt metadata are checked. An unresolved attempt cannot be overwritten by selecting another slot or used under a different account. If temporary storage or secure browser cryptography is unavailable, the frontend cannot safely initiate a recoverable attempt.

## Submission and idempotency

The review form validates address/notes, uses a synchronous submission guard and disables overlapping actions during revalidation and submission. The shared client accepts an idempotency key and an expected authenticated user UUID; it refuses requests if the session belongs to another account. Before the first POST, bookingSubmission persists the attempt and digest. A single in-flight submission per tab prevents parallel repeats; a 20-second timeout aborts waiting and records an uncertain outcome rather than assuming failure. There is no generic mutation retry.

A lost response, cancellation, server error or malformed success response is treated as uncertain. Retry original request is explicit and uses the exact same key and payload. Recovery bypasses the normal availability precheck because a previous successful booking could now make its own interval unavailable. The backend checks idempotency before slot eligibility and returns the original booking for an identical request. A 401 requires fresh sign-in; the authentication session clears its memory token without submitting again, retains the attempt, and the guard returns to review after login with the same customer. A replay of a previously uncertain attempt keeps its uncertainty even if authentication was rejected. No mutation is automatically replayed after refresh or login.

A confirmed SLOT_UNAVAILABLE conflict or missing service clears the invalid attempt; the customer can choose another slot and obtain a distinct key. A definite validation rejection restores the draft so details can be corrected and a new attempt started. IDEMPOTENCY_CONFLICT indicates the key is associated with different payload details; the attempt remains blocked, with no automatic new key or booking. This API exposes no lookup by idempotency key apart from replay. An incompatible recovery therefore requires investigation rather than guessing a different payload. An unresolved attempt without the original private form values cannot be safely replayed. Closing the tab can discard sessionStorage recovery state; preserve the tab or retrieve a known booking reference before beginning another request.

## Result and ownership

The 201 or idempotent replay response is validated for booking/customer/service identity, interval, status and price, and its result reference replaces the review route. The result page performs the owner-scoped GET for a fresh booking snapshot, so reload or browser back navigation never resubmits. PENDING is labeled Pending provider confirmation, with an actual expiration timestamp when returned; CONFIRMED, COMPLETED, CANCELLED and REJECTED have their corresponding labels. No provider acceptance is promised.

The booking DTO does not snapshot the provider business name or scheduling timezone. The result retrieves the current public profile for the name, and uses validated matching completed selection context for the original scheduling timezone. When directly opening a result without that context, it attempts to retrieve the current service scheduling timezone from public availability metadata. If unavailable, UTC is displayed with an explicit explanation. Booking time, price and duration come from the owner booking snapshot. Raw customer notes and address are not displayed on the public result summary.

Phase 5.11 focuses the recovery heading after a definitive conflict and focuses the completed result heading when the user is still on the main landmark or document body. The uncertain outcome instructions explain original private-field re-entry and the case where those values are unavailable. The existing attempt storage, request digest and idempotency implementation continue to govern replay.

## Verification and Phase 6

Run npm ci, npm test and npm run build from frontend. Vitest and React Testing Library cover login return, role restrictions, draft expiration, revalidation, changed material terms, idempotency key reuse, duplicate submissions, conflict recovery, authentication expiry, uncertain outcomes, owner checks, result refresh and the existing service calendar regressions.

For live verification, start Spring Boot in the dev profile scoped to servicehub_test on port 5433 using the dedicated test role, then start Vite. Use temporary provider and customer accounts, services and working hours via existing authorized APIs. Validate genuine browser booking submission, owner retrieval and status snapshots, concurrent conflicts, failed or lost responses, idempotent replay and unexpected account changes. Verify actual booking and event rows and remove only the temporary fixture records. Screenshots contain no account credentials or private appointment fields and remain outside Git. The development database is never used.

Customer booking history, cancellation, rescheduling and provider booking operations remain Phase 6 work. Payments and notifications remain separate future capabilities.

### Milestone verification

The production build and all 128 frontend tests passed. Real Edge browser and PostgreSQL integration checks passed against servicehub_test on port 5433, including guest sign-in return, material price changes, duplicate clicks, concurrent provider conflicts, a deliberately withheld committed response, exact-key replay, explicit reauthentication and ownership enforcement. Six temporary bookings produced six CREATED events. All generated fixture bookings, services, profiles and accounts were removed. Review and result layouts were checked at 320, 375, 768, 1024, 1440 and 1920 pixels, with keyboard focus and validation feedback checks. No unexpected browser console, runtime or network errors were observed.

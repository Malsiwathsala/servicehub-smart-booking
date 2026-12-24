# Serviva customer workspace

The customer workspace uses the existing React Router layout, CUSTOMER role guard, verified authentication context, API client, and Serviva design system. It links to the public catalog and uses the existing logout operation. The provider and administrator workspaces are separate.

| Route | Purpose |
| --- | --- |
| `/customer` | Redirects to the overview |
| `/customer/dashboard` | Account greeting, appointment totals, next appointment and recent booking activity |
| `/customer/bookings` | All appointments, upcoming appointments and past schedules, with status, date and sort controls |
| `/customer/bookings/:bookingId` | Private appointment details, lifecycle events and eligible actions |
| `/customer/account` | Read-only verified display name, email, role and registration date when provided |
| `/customer/reviews`, `/customer/reviews/:reviewId` | Review history, status filtering, editing, withdrawal and related appointment links |
| `/customer/booking/review`, `/customer/booking/result/:bookingId` | Existing appointment creation and result routes |

## Data and presentation

Completed appointments load review eligibility from the backend. A review can be submitted once, and editing keeps its current moderation state. Withdrawal is permanent. See [ratings and reviews](ratings-and-reviews.md).

The overview requests `GET /api/customer/bookings` with `size=1` for upcoming, pending, confirmed and completed totals and uses each response's `totalItems`. The next appointment comes from the first upcoming row sorted by `startsAt` ascending. Recent activity is the four most recently updated appointments. Status totals cover all appointments in that status. Upcoming follows the server's definition of future pending or confirmed schedules.

The list uses `upcoming`, `status`, `from`, `to`, `page`, `size`, `sort` and `direction` from the same endpoint. Date filters use inclusive UTC calendar days translated into an inclusive first instant and an exclusive next-day instant. Past appointments use an exclusive cutoff captured when the list opens. All appointments can show terminal records whose scheduled start is still in the future. The API has no customer booking text search. Pagination and counts come from the server.

The detail route uses `GET /api/customer/bookings/{id}` and renders its booking and event records. Names, price, duration and delivery details come from booking snapshots. The display shows the saved start and end instants, using UTC in lists and the current provider scheduling time zone when available in details. Exact timestamps are retained. Provider name comes from the current public `GET /api/providers/{id}` response. The booking contract carries neither a historical provider name nor a historical time zone. When the public profile or availability is unavailable, details keep the original booking data and use labeled UTC for the schedule. `EXPIRED` events mark pending holds that the backend transitioned to `CANCELLED`. A pending record whose hold has elapsed is ineligible regardless of when that transition appears.

## Changes to appointments

Only future confirmed bookings and future pending bookings with an active hold offer change controls. The backend rechecks ownership, status and timing. A dialog requires explicit confirmation for either action.

- Cancellation sends `PATCH /api/customer/bookings/{id}/cancel` with a required reason of at most 500 characters. The details and history update from the returned record.
- Rescheduling loads current public service details with `GET /api/services/{id}` and reuses the public availability calendar backed by `GET /api/services/{id}/availability`. The customer reviews the original appointment, the exact replacement interval in the provider's time zone, the current service price and duration, and the address for an on-site appointment. Confirmation rechecks the original owner-scoped record, service terms and selected interval, then sends only the selected `startsAt` and applicable address to `PATCH /api/customer/bookings/{id}/reschedule`. The backend performs the change atomically, updates the snapshot and returns the new status. A confirmed appointment returns to pending for provider review. A rejected replacement leaves the original booking intact. The public calendar excludes occupied slots, including slots overlapping the appointment being moved.
- The UI prevents duplicate submissions while a request is in flight. After a mutation error or interrupted response it reads the booking again before enabling changes and displays the latest authorized record. If the read fails, changes stay disabled until a status check succeeds. The user must explicitly start a new attempt. Mutations never use the API client's automatic GET refresh replay path.

Booking requests include the expected authenticated account ID. Changing accounts invalidates the private resource key and removes previously rendered details. A malformed booking identifier or a server ownership rejection shows an unavailable state. Addresses, notes, cancellation reasons and pending edits stay in component memory. The account page does not offer profile editing, password changes or email verification because those APIs are unavailable.

## Verification

Run `npm.cmd --prefix frontend ci`, `npm.cmd --prefix frontend test`, `npm.cmd --prefix frontend run build` and `mvn -f backend/pom.xml clean verify` using Java 21 and the dedicated test configuration. For browser verification, use the [test environment and database checks](frontend-testing-and-quality-assurance.md#test-environment-and-commands) and disposable owner, rival customer and provider identities. Verify role redirects, owner-only details, both mutation outcomes, conflict rollback, mobile navigation, logout and fixture cleanup. Keep fixture artifacts in the ignored cache.

Phase 6.1 passed 148 frontend tests across 13 files and the production build. The 12 workspace regressions cover authoritative overview counts, empty accounts, filters and pagination, roles, account switches, cancellation, stale transitions, rescheduling, interrupted responses and session loss. The existing auth test now waits for the session check to enable the form before entering credentials. The complete Maven suite passed 47 tests with zero failures, errors or skips on Java 21 and PostgreSQL 17.12 (`servicehub_test`, port 5433).

The live Edge journey passed 50 checks. It verified session restoration, guest and provider denial, cross-account detail denial, list filters and history, read-only account information, cancellation, and rescheduling. A rival customer booked the chosen replacement after preflight, causing a real backend conflict while preserving the original confirmed appointment. A subsequent change moved the same booking and recorded one `RESCHEDULED` event. A separate cancellation committed with its response deliberately withheld, and the UI reconciled through the customer GET without sending a second mutation. Fixture records and events were removed.

Overview, list, details and account reflow passed at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 CSS pixels with long fixture names. Axe found zero violations across these four pages and both confirmation dialogs. Edge verified native overview zoom at 200% and 400%, keyboard navigation from the mobile customer menu and reduced-motion preference handling. These checks provide automated accessibility evidence. Screen readers, Safari and physical mobile devices were outside this run.

A separate live Edge regression passed 213 checks, including public discovery and profiles, original appointment creation and same-key recovery after a withheld response, provider and administrator route protection, and verified session handling. Browser evidence remains under the ignored `.cache/phase-6.1/` directory.

The Phase 5.12 jsdom/parse5 and backend dependency advisories remain open. See the [existing dependency audit](frontend-testing-and-quality-assurance.md#dependency-and-security-review).

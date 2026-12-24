# Serviva provider workspace

The provider workspace uses the shared React Router dashboard layout and PROVIDER role guard. Its lazy routes reuse the authenticated API client, accessible dialogs and form controls, and booking status and schedule presentation from the customer workspace.

| Route | Purpose |
| --- | --- |
| `/provider` or `/provider/dashboard` | Overview, business identity, onboarding and booking insights |
| `/provider/profile` | Create or edit a business profile and open its public view |
| `/provider/services`, `/provider/services/new`, `/provider/services/:serviceId` | Browse, create, edit and manage owned services |
| `/provider/availability` | Weekly hours, time zone and dated closures |
| `/provider/bookings`, `/provider/bookings/:bookingId` | Filter, inspect and act on owned appointments |
| `/provider/reviews` | Read-only customer feedback with service and star filters, and a public rating summary |

## Onboarding and catalog

`GET /api/provider/profile` treats `PROVIDER_PROFILE_NOT_FOUND` as the expected setup state. Dependent pages require an existing profile. Providers explicitly create or edit one with `PUT /api/provider/profile`, including public name, description, city, service area, optional contact details and activation status. Public contact fields are separate from the authenticated account. Profile, service and weekly schedule forms warn on browser reload or exit while edits are unsaved. Changes require an explicit save. Internal navigation can discard unsaved edits.

Services use `GET` and `POST /api/provider/services`, `GET` and `PUT /api/provider/services/{id}`, `PATCH /api/provider/services/{id}/status`, and `DELETE /api/provider/services/{id}` for archival. Active category choices come from `GET /api/categories`. Services are created inactive and may later be activated or deactivated. Archival is confirmed explicitly and leaves a read-only record. There is no permanent deletion action. Existing booking snapshots remain readable even when the current service or profile is no longer public. The owned service list supports server sorting and pagination. It has no server-side status filter.

## Availability

`GET` and `PUT /api/provider/availability` read and replace weekly hours and the IANA time zone. Providers can enter multiple periods on a day, leave gaps for recurring breaks, and leave days empty to close them. Each period ends on the same local day, with `24:00` accepted as the end. The editor rejects invalid and overlapping periods before confirmation. The backend validates the zone, exact hours and active booking conflicts before replacing the schedule. A conflict preserves the prior schedule and appointments.

`GET` and `POST /api/provider/availability/exceptions` list and create dated closures, and `PUT` and `DELETE /api/provider/availability/exceptions/{id}` update and remove them. These fields use explicitly labeled UTC timestamps to avoid ambiguous local times during daylight-saving transitions. Existing timestamps keep their original precision when their inputs are left unchanged. Holidays and temporary closures are ordinary exception ranges. The backend determines available slots and overlap rules. The provider API does not expose configurable slot intervals or a recurring holiday calendar.

## Appointments and insights

`GET /api/provider/bookings` supports server-side status, upcoming view, UTC start-date bounds, order and pagination. `GET /api/provider/bookings/{id}` returns the owner-scoped booking and lifecycle events. Details show snapshot service terms, authorized customer address and notes, and the current provider time zone when available. UTC is the fallback. The API does not return a customer display name or email for this view. Pending holds that have elapsed are ineligible for changes and can appear later as a cancellation with an expiry event.

Eligible actions use `PATCH /api/provider/bookings/{id}/confirm`, `/reject`, `/cancel` and `/complete`. Pending appointments can be confirmed or rejected while the start and hold are in the future. Eligible future active appointments can be cancelled. Confirmed appointments can be completed after their end. Rejection and cancellation require a reason. Every action requires confirmation. The UI rereads the appointment before sending the change, prevents duplicate submissions, and displays the returned booking status. If a response is uncertain or the server rejects a stale state, it performs an authorized read before enabling another action. A failed read leaves changes blocked until a successful refresh. The frontend never retries a mutation automatically.

Overview totals use the server's `totalItems` for services, upcoming, pending, confirmed and completed appointments. Recent activity is the four most recently updated appointments. The next appointment comes from the earliest row of the upcoming query. Active and inactive service counts are explicitly limited to the newest services shown by that request. The API does not supply business-wide service-status aggregates, revenue, conversion or service-popularity data. The dashboard makes no income claims from booking amounts.

## Security and verification

The backend derives ownership from the authenticated provider. Requests bind to the expected account in the existing API client. A changed account remounts provider state and stale data clears. Appointment details, private notes, reasons and addresses stay in memory. The provider workspace does not grant access to customer or administrator routes. Authentication, CSRF, cookies, logout and refresh remain unchanged.

Run `npm.cmd --prefix frontend ci`, `npm.cmd --prefix frontend test -- --maxWorkers=2`, `npm.cmd --prefix frontend run build` and `mvn -f backend/pom.xml clean verify` with Java 21. Follow the [test environment and database checks](frontend-testing-and-quality-assurance.md#test-environment-and-commands). Use only PostgreSQL 17 on port 5433 and the dedicated `servicehub_test` database. A completion fixture may use an isolated test booking whose end is deliberately in the past. Do not relax production lifecycle checks. Remove only the fixtures made for verification.

Previously reported jsdom/parse5 and backend dependency advisories remain open. See the [dependency audit](frontend-testing-and-quality-assurance.md#dependency-and-security-review).

## Phase 6.2 verification

- Clean npm installation and production build passed. All 164 frontend tests passed, including 16 provider workspace tests. Maven clean verification passed all 47 tests using Java 21 and PostgreSQL 17.12 on `localhost:5433/servicehub_test`.
- The Edge provider workflow passed 73 checks. It covered profile and service management, public catalog visibility, weekly breaks, dated closures, schedule conflict rollback, session restoration, logout and role and ownership boundaries. For each of the four provider appointment actions, the browser check verified the customer-visible status and the matching PostgreSQL booking event.
- The Edge customer dashboard and public regression runs passed 50 and 213 checks respectively. Coverage included booking creation and idempotent recovery, appointment history, cancellation, rescheduling and overlapping appointment rejection.
- Eight provider axe scans reported zero violations. Six provider surfaces were checked for horizontal overflow at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 CSS pixels. The overview passed native 200% and 400% zoom checks. Keyboard navigation and reduced motion were also checked. Physical mobile devices, Safari and assistive technology were outside the browser test environment.

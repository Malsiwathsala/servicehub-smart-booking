# Availability and booking engine

ServiceHub Phase 4 implements the appointment engine behind Serviva. The backend remains a modular monolith using native PostgreSQL 17. Phase 5.9 connects the React public appointment availability calendar; Phase 5.10 connects customer review and idempotent booking submission.

## Availability model

Availability belongs to a provider profile and defaults to Asia/Colombo until configured. A schedule is a list of recurring periods with ISO weekdays (MONDAY through SUNDAY) and local HH:mm times. An empty list means no working hours. Omit a weekday to make it non-working. Leave gaps between periods for breaks. A period must end after it starts on the same local date. The special end time 24:00 represents midnight; split overnight work into periods on consecutive days. A booking must fit in one continuous working period.

Availability exceptions block absolute half-open time ranges, including holidays, days off and temporary unavailability. An all-day holiday is represented by the two consecutive local-day boundaries converted to ISO 8601 timestamps, for example 2030-01-07T00:00:00+05:30 through 2030-01-08T00:00:00+05:30. Ranges must have positive duration, end in the future, use at most microsecond precision and span no more than 366 days. Exceptions for the same provider cannot overlap.

Schedule replacements and new or edited exceptions reject HTTP 409 if they would invalidate an unexpired pending or confirmed appointment that has not ended. Providers must cancel or reschedule affected appointments through the booking workflow first. Deleting an exception only increases capacity. Existing service archives, price changes or provider profile deactivation do not alter booking snapshots or cancel appointments.

## Slot calculation

GET /api/services/{id}/availability accepts inclusive local dates from and to (YYYY-MM-DD), up to 31 dates. The frontend calendar consumes this public response as described in [appointment availability](appointment-availability.md). The service must be active, its category active, and its provider profile and PROVIDER user account active. The engine reads the schedule, exceptions and active reservations for that provider in one consistent read transaction.

For each local working period, generate starts on a configurable interval grid anchored at its start (default 15 minutes). Map local starts to all valid zone offsets, skip nonexistent times during daylight-saving gaps, and keep both distinct instants during repeated clock hours. Split the local working period into continuous instant ranges at offset transitions, joining adjacent ranges where the local working period remains valid. Add the service duration in elapsed minutes to each start. The entire appointment must fit inside a continuous range, start strictly after the current Clock time, and avoid all overlapping exceptions and unexpired pending/confirmed reservations across the provider's services. Return sorted UTC ISO 8601 timestamps. No generated slots are persisted.

## Lifecycle

| Current status | Action | Result | Actor |
| --- | --- | --- | --- |
| New | Create | PENDING | Customer |
| PENDING | Confirm | CONFIRMED | Provider |
| PENDING | Reject | REJECTED | Provider |
| PENDING or CONFIRMED | Cancel | CANCELLED | Customer or provider |
| PENDING or CONFIRMED | Reschedule | PENDING | Customer |
| CONFIRMED | Complete | COMPLETED | Provider |
| PENDING | Expire | CANCELLED | System |

Completed, cancelled and rejected bookings are terminal. Confirm, reject, cancel and reschedule require a future appointment start. Completion requires a confirmed appointment whose end time has been reached. Cancel and reject require a nonblank reason of up to 500 characters. Rescheduling must pass the same slot validation as creation, ignores the booking's own old reservation, and returns it to PENDING for confirmation. It uses the current eligible service price, duration, name, delivery mode and location. Earlier terms remain in the event history. A failed reschedule rolls back the entire update and preserves the original slot and snapshots.

Pending bookings reserve capacity until the earlier of appointment start or the configured pending TTL (default 30 minutes). Expiry updates status to CANCELLED, records the reason Pending request expired, and inserts a SYSTEM event atomically. The scheduled worker sweeps due providers every 60 seconds by default; successful booking mutations also expire due requests under the provider lock, and authorized reads sweep due reservations in their scope. Public slots exclude expired pending requests immediately. If a mutation rolls back, its housekeeping rolls back too and the next sweep/read/mutation releases overdue rows. Confirmation clears pending expiry.

Set optional environment overrides APP_BOOKING_SLOT_INTERVAL_MINUTES (1–60), APP_BOOKING_PENDING_TTL_MINUTES (1–1440) and APP_BOOKING_EXPIRY_SWEEP_MS (positive milliseconds). Use the Spring Clock abstraction for deterministic testing.

## Concurrency and security

The [booking assistant](ai-booking-agent.md#history-and-actions) invokes the same booking and lifecycle operations only after customer confirmation of a stored proposal. Its confirmation result and the booking event share a transaction.

The provider profile row is the shared transaction lock for schedule/exception writes, booking creation, reschedule, transitions and expiry. Booking creation and reschedule take that lock before reading eligible service/category/provider-account records under shared row locks. This serializes same-provider mutations and avoids stale availability decisions. The database additionally enforces:

```sql
EXCLUDE USING gist (
    provider_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
) WHERE (status IN ('PENDING', 'CONFIRMED'))
```

The existing btree_gist extension supports provider UUID equality. Half-open intervals allow one appointment to start exactly when another ends. PostgreSQL SQLSTATE 23P01 maps to 409 SLOT_UNAVAILABLE for booking writes. Application-level conflicts use the same code. The exclusion constraint also protects direct or concurrent database writers that bypass application checks.

Optional Idempotency-Key (1–100 letters, digits, dot, underscore, colon or hyphen) on creation is scoped to the customer. An identical normalized request with the same key returns the original booking and history (201); reuse for different inputs returns 409 IDEMPOTENCY_CONFLICT. A unique constraint enforces this across concurrent requests. Clients should use a new key for each distinct booking request. The frontend persists each unresolved key and request digest, and explicitly replays only the original payload. See [appointment booking flow](appointment-booking-flow.md).

The JWT subject determines the account, and public application services also check active account role. Provider access resolves the profile associated with the authenticated provider. Customer and provider queries are ownership-scoped and return 404 for other users' bookings. Administrators have read-only list, monitoring and detail endpoints that omit private customer addresses, notes and reasons. Public slots contain only service ID, zone, requested dates, interval, duration and start/end times. Cookie authentication retains CSRF protection, and booking and availability management use explicit bearer tokens. Incoming payloads contain only permitted fields, and private notes, addresses and reason DTOs redact their string representations.

## Database migration

V4__availability_and_bookings.sql adds:

- provider_availability_settings: provider time zone and update time.
- provider_working_hours: ISO weekdays and local minute ranges, with an exclusion constraint preventing overlapping periods.
- provider_availability_exceptions: absolute block ranges, reason and timestamps, with an exclusion constraint preventing overlapping exceptions.
- bookings: customer, provider and service UUIDs; timestamptz interval, status and pending expiry; BigDecimal-compatible price and current service snapshots; address, notes, reason, optional idempotency key; timestamps. A composite foreign key ensures the referenced service belongs to the recorded provider.
- booking_events: actor and role, event type, previous and resulting status, appointment interval, service terms, reason and event timestamp.

Foreign keys preserve referenced records, the booking duration check verifies end equals start plus elapsed duration, and partial indexes support active intervals, expiry and customer/provider lists. No prior migration is modified.

## API contracts

Swagger UI at /swagger-ui.html and /v3/api-docs expose the operations. Public availability is anonymous. Private requests use the Authorization: Bearer header.

| Method | Path | Access | Success |
| --- | --- | --- | --- |
| GET | /api/services/{id}/availability | Public | 200 |
| GET | /api/provider/availability | Provider | 200 |
| PUT | /api/provider/availability | Provider | 200 |
| GET | /api/provider/availability/exceptions | Provider | 200 |
| POST | /api/provider/availability/exceptions | Provider | 201 |
| PUT | /api/provider/availability/exceptions/{id} | Owner | 200 |
| DELETE | /api/provider/availability/exceptions/{id} | Owner | 204 |
| POST | /api/customer/bookings | Customer | 201 |
| GET | /api/customer/bookings | Customer | 200 |
| GET | /api/customer/bookings/{id} | Owner | 200 |
| PATCH | /api/customer/bookings/{id}/cancel | Owner | 200 |
| PATCH | /api/customer/bookings/{id}/reschedule | Owner | 200 |
| GET | /api/provider/bookings | Provider | 200 |
| GET | /api/provider/bookings/{id} | Owner | 200 |
| PATCH | /api/provider/bookings/{id}/confirm | Owner | 200 |
| PATCH | /api/provider/bookings/{id}/reject | Owner | 200 |
| PATCH | /api/provider/bookings/{id}/complete | Owner | 200 |
| PATCH | /api/provider/bookings/{id}/cancel | Owner | 200 |
| GET | /api/admin/bookings | Admin | 200 |

Booking list filters: status, from (inclusive start), to (exclusive start), upcoming (true for future active appointments), page (zero-based, default 0), size (default 20, maximum 100), sort (startsAt, createdAt or updatedAt) and direction (asc or desc). Default sort is startsAt, descending for customers/admin and ascending for providers. UUID is the stable tie-breaker. Exception lists accept from/to overlap bounds and page/size; order is start time ascending. Lists use PageResponse. Booking creation, detail and mutations return {booking, events} where events are chronological by event ID. HTTP 400 indicates invalid input, 401 missing/invalid authentication, 403 wrong role, 404 unavailable or non-owned resource and 409 a slot conflict, availability conflict, idempotency conflict or invalid transition. Errors use ProblemDetail.

Example schedule replacement:

```json
{
  "timeZone": "Asia/Colombo",
  "periods": [
    {"dayOfWeek": "MONDAY", "startTime": "09:00", "endTime": "12:00"},
    {"dayOfWeek": "MONDAY", "startTime": "13:00", "endTime": "17:00"}
  ]
}
```

Example availability exception:

```json
{
  "startsAt": "2030-01-07T00:00:00+05:30",
  "endsAt": "2030-01-08T00:00:00+05:30",
  "reason": "Holiday"
}
```

Example booking (replace serviceId with a real service UUID and select a future returned slot):

```json
{
  "serviceId": "00000000-0000-4000-8000-000000000001",
  "startsAt": "2030-01-07T03:30:00Z",
  "customerAddress": "Example service address",
  "customerNotes": "Optional appointment notes"
}
```

The customer address is required for ON_SITE appointments (up to 500 characters) and omitted for other modes; customer notes are optional (up to 1000 characters). The server derives all ownership and service terms. Reschedule accepts startsAt and optional customerAddress; existing address and notes are retained where applicable. Cancel and reject accept {"reason":"Schedule changed"}; confirm and complete take no body.

## Testing

Load the existing development/test environment variables using the root README. With PostgreSQL 17 on localhost:5433, run:

```powershell
mvn -f backend/pom.xml clean verify
npm --prefix frontend run build
```

The PostgreSQL tests use servicehub_test, isolated fixture data, a mutable test Clock and independent transactions for concurrent booking, availability changes and direct exclusion constraint enforcement. The dev profile applies V4 to servicehub automatically on startup. Verify Flyway history in both databases and OpenAPI operations in the running dev API.

# Appointment availability

Milestone 5.9 connects a read-only appointment calendar to the existing public service details route /services/:serviceId. The Check availability link navigates to the calendar section below the service details and provider information. The existing booking summary continues to show the service price, currency and duration.

## Backend API

| Method | Endpoint | Authentication |
| --- | --- | --- |
| GET | /api/services/{id}/availability?from=YYYY-MM-DD&to=YYYY-MM-DD | Public |

The service UUID is the sole resource identifier; the booking engine derives the provider from the service. There is no caller-supplied timezone parameter. Both dates are inclusive local dates in the provider's scheduling timezone. The backend permits at most 31 dates per request, calendar years 1–9999 subject to supported absolute timestamp bounds, and rejects reversed ranges. There is no fixed future business-day horizon or minimum advance period beyond slots starting strictly after the backend Clock instant.

The response has serviceId, timeZone (IANA identifier), from, to, intervalMinutes, durationMinutes, and slots containing startsAt and endsAt as absolute ISO timestamps. It contains only available slots. It does not identify booked, blocked or reserved slots or expose their associated users. Private provider schedules, booking records and availability exceptions remain private. HTTP 404 indicates an unavailable service or related hidden resource. Invalid ranges return 400.

The existing availability calculator checks recurring working periods, breaks, provider exceptions, durations, and active pending/confirmed capacity across the provider's services. The frontend displays the returned intervals and does not calculate working hours or conflicts.

## Calendar and timezone

AppointmentAvailability loads the public availability API using the centralized credential-free Fetch client and cancellable resource hook. The public service DTO does not contain the scheduling timezone. Initialization requests the current UTC calendar date solely to discover the provider timezone. If the date differs from today in that timezone, it requests the correct provider-local date before rendering any slots. The calendar is initialized only after this response.

AppointmentCalendar uses Gregorian YYYY-MM-DD strings for date selection and displays month and weekday labels. UTC date methods operate on civil fields only, never to reinterpret the provider's local appointment date as an absolute instant. Intl.DateTimeFormat with the returned explicit IANA timezone derives the current provider-local date and renders slot times. Each time includes the GMT offset to distinguish repeated clock times during daylight-saving transitions. If a slot ends on a different local day, its end day is identified. The original backend start and end timestamps are retained.

Past dates are disabled according to the current provider-local date. Month navigation has no arbitrary booking horizon; it is bounded by the calendar years supported by the backend. Availability is requested only for the selected date rather than all visible calendar days. A date button indicates a selectable date, not that appointments are available. Native buttons expose the selected date and current date. The calendar uses roving focus, arrow keys, Home/End and PageUp/PageDown in addition to Tab and normal button activation.

The frontend uses the device clock to indicate the current local calendar day and exclude elapsed starts, because the response does not contain the server's current instant. The backend remains authoritative for actual time and availability. Device clock skew or a provider changing timezone can require a refresh.

## Selection and refresh

Date, month, service or provider changes clear incompatible selections. useAppointmentAvailability holds the exact selection locally, associates each request with a unique key, and aborts obsolete requests. Refresh preserves the selected date while hiding old slots and the appointment summary until the new response arrives. A selected slot is preserved only if its exact start, end, date and timezone still match the returned availability; otherwise an accessible message prompts the user to choose again. A local minute timer updates the current-date and elapsed-time guards without automatically polling the backend.

The response normalizer verifies the echoed service and range, timezone, interval/duration and each offset-aware interval. It rejects malformed or out-of-range data, deduplicates matching absolute intervals and sorts the returned starts chronologically. An empty valid response is distinct from a failed response.

Loading skeletons, a date-selection empty state, an empty available-times state and retryable errors use the existing design system. Retry preserves the requested date. Slot buttons expose aria-pressed and include their provider-local start/end times. The responsive calendar and slot panel use the same controls at mobile and desktop widths.

Phase 5.11 adds full weekday names for assistive technologies and a single time-slot tab stop. Arrow keys and Home/End move slot focus, Enter or Space selects the focused slot, and Tab leaves the group. Returning to the calendar after booking conflict focuses the availability heading while the request is loading, avoiding late focus jumps when the slots arrive. See [frontend quality and accessibility](frontend-quality-and-accessibility.md).

## Phase 5.10 integration boundary

The hook exposes a selection object containing serviceId, providerId, date, startsAt, endsAt, timeZone and durationMinutes. The summary reads the current service DTO for the displayed name, provider and price. Phase 5.10 consumes these exact timestamps and service UUID through Continue to review, without parsing display strings. See [appointment booking flow](appointment-booking-flow.md). Selection remains in memory while choosing a date and time. Continuing stores a temporary non-sensitive draft, routes through the CUSTOMER guard, and requires revalidation and explicit submission.

## Testing

Run npm ci, npm test and npm run build in frontend. Vitest and React Testing Library cover leap years, month and year transitions, local date and daylight-saving formatting, the inclusive 31-day range restriction, public requests, malformed and duplicate slots, calendar accessibility, service changes, cancellation, refresh reconciliation, retry, empty results and read-only selection.

For live testing, run the existing Spring Boot dev profile against servicehub_test on localhost:5433 and Vite. Create temporary providers, services, recurring schedules, holidays and working-period breaks through authorized APIs. Separately create controlled temporary pending and confirmed booking fixtures using the authenticated customer and provider APIs, and verify conflict exclusion across services, cancellation and expired pending behavior. Scope all cleanup to the generated fixture accounts, schedules, services and bookings. Verify the browser network sends only public availability GET requests, and compare the fixture booking count before and after the browser interaction. Do not use the development database.

Calendar and availability selection are implemented in Phase 5.9. Actual booking submission is implemented in Phase 5.10. Booking history and provider schedule editing remain future work.

Real milestone verification used native PostgreSQL 17 on port 5433, Spring Boot dev profile scoped to servicehub_test, Vite and headless Edge. Fifty-seven checks passed, including recurring hours, service duration, breaks, all-day exceptions, pending and confirmed capacity, cross-service provider conflicts, cancelled and expired pending capacity, dates without working hours, past dates, the 31-date maximum, far-future dates and a repeated daylight-saving hour. Browser timezone was Pacific/Kiritimati while the provider timezone was America/New_York. The browser passed date/slot keyboard interaction, refresh preservation and invalidation after a real backend exception, hidden-resource handling, authenticated/guest access and all six responsive widths. The three controlled booking fixtures were created separately through the authorized API; the booking count remained three throughout browser interaction, with zero frontend booking mutation requests. Expected guest refresh 401 and hidden-service 404 responses were observed, with no unexpected failed browser resources or runtime errors. All five temporary services, two provider profiles, three accounts, three booking fixtures, related events, availability records and email-specific login-attempt rows were cleaned up. Network and server failures and stale responses were also verified through mocked frontend tests.

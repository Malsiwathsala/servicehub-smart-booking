# Service details and public provider profiles

Milestone 5.8 implements the public /services/:serviceId and /providers/:providerId routes. Both use the existing PublicLayout, servicesApi, shared Fetch client and useDiscoveryResource request lifecycle. CatalogBreadcrumbs provides Home and Services links plus the current resource label. ServiceCard and servicePresentation share valid currency formatting, duration formatting and category-slug illustrations.

## Backend contracts

| Method | Endpoint | Public response |
| --- | --- | --- |
| GET | /api/services/{id} | PublicService |
| GET | /api/providers/{id} | PublicProfile |
| GET | /api/services?providerId={id}&page=0&size=6&sort=createdAt&direction=desc | PageResponse of PublicService |

PublicService includes the service UUID, provider profile UUID, provider business name, category UUID/name/slug, service name, full description, price, ISO currency, duration in minutes, delivery mode, optional service location and creation timestamp. The service details page shows the full description, category, provider name, duration, service location and delivery mode. Price and duration use the same display conventions as discovery. Online services can omit a physical location.

PublicProfile includes the public provider profile UUID, business name, description, city, service location and optional explicitly published email and phone. Service detail loads this public profile separately for its provider summary; the full profile page displays its public contact fields as text. Private account identifiers, account email, password hashes, status and timestamps from management DTOs are never displayed. Service and provider descriptions are rendered as ordinary text.

The backend permits only ACTIVE services with active categories, active provider profiles and active PROVIDER accounts. A provider may be publicly visible even when it has no public services. Missing, inactive or archived services and unavailable provider profiles return 404. Malformed route identifiers are rejected locally using UUID validation. Public requests omit cookies and bearer headers, including when a user is authenticated.

## Layout and navigation

The service detail page uses a two-column desktop layout with information, provider summary and sticky booking summary. Mobile presents the service, booking summary and provider information in document order. Category icons reuse the discovery presentation without fabricated service photography.

Provider profiles use a business icon, a public information panel and a responsive service-card grid. ProviderServicesSection requests a bounded preview of six services, sorted newest first, with the actual total and preview count from PageResponse. View all services links to /services?providerId={id}, where the existing nine-item server pagination and filters are available.

Discovery cards, provider summaries and preview cards link directly to public resource UUIDs. Breadcrumb links offer Home and Services navigation. Browser history restores the previously committed discovery query parameters; the explicit Services breadcrumb and Back to services link open unfiltered discovery. PublicLayout preserves route-level focus and scroll behavior.

## Request states

The shared request hook aborts obsolete requests and guards against stale responses using the current resource key. Skeletons identify loading with a status announcement. HTTP 404 has a distinct unavailable-resource page; transient network, server and protocol failures offer retry for the same ID. Profile and preview requests have independent loading and error feedback. The preview loads only after the public profile is retrieved successfully. A successful empty preview explains that the provider has no currently visible services.

## Booking preparation

BookingSummary displays the real service price, duration and location. Phase 5.9 connects the Check availability action to the public calendar using GET /api/services/{id}/availability and the service UUID. See [appointment availability](appointment-availability.md). Phase 5.10 connects the selected slot to customer review and explicit submission via the existing booking API. See [appointment booking flow](appointment-booking-flow.md). The backend controls slot validity, idempotency and the PENDING-to-CONFIRMED provider workflow. The calendar retrieves available slots without reserving capacity. Only explicit submission from customer review creates a booking.

## Verification

Run npm ci, npm test and npm run build in frontend. Vitest and React Testing Library cover public resource response mapping, price/duration formatting, missing information, UUID validation, loading, 404 and temporary failures, retries, navigation, credential-free public requests, read-only availability action, bounded provider preview and stale-request cancellation.

For live browser tests, run the existing Spring Boot dev profile against the dedicated servicehub_test database on port 5433 and start Vite. Create disposable providers and services via the existing provider APIs, including active services, inactive and archived services, an inactive provider and an active provider with no services. Verify direct URLs, discovery and profile navigation, filter history, refresh, public/authenticated access, visibility, responsive layouts and absence of booking requests. Clean up only test fixture records and keep screenshots outside tracked production files. The development database is not used.

Phase 5.9 connects availability selection and Phase 5.10 implements booking review and submission. Phase 5.11 corrects description-list semantics and long-name wrapping. Phase 6.2 adds provider onboarding. Phase 8 adds verified customer feedback and public rating summaries to both pages. See [ratings and reviews](ratings-and-reviews.md).

Real milestone verification used Spring Boot in the dev profile against servicehub_test, native PostgreSQL 17, Vite and headless Edge. Three temporary providers and eleven services exercised an eight-service active catalog with a six-card preview, inactive and archived services, an inactive provider, and an active provider with no services. Both pages passed all six viewport widths, keyboard focus and navigation, filter-history restoration, authenticated and guest public access, and missing-resource checks. No availability or booking requests were sent and the fixture providers had zero booking records. Expected guest refresh 401 responses and unavailable-resource 404 responses were observed; there were no unexpected HTTP resource failures or runtime errors. All temporary services, profiles, accounts and email-specific login-attempt entries were removed.

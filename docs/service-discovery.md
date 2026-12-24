# Service discovery

Milestone 5.7 implements Serviva's public service marketplace at /services. ServiceDiscoveryPage composes a search form, responsive filters, active-filter indicators, service cards, result states and pagination. ServiceCard uses the public DTO and category-slug Lucide icons, with a neutral icon for unfamiliar categories. The cards contain real service names, category names, provider business names, descriptions, prices, durations and optional locations. Online services identify their delivery mode. Descriptions are rendered as text and visually truncated. Milestone 5.8 connects service detail and public provider pages to the backend.

## API integration

The servicesApi module uses the shared Phase 5.5 Fetch client for public requests. Credentials are omitted, so discovery works without a session and never triggers authentication refresh itself. The backend enforces service, category, provider-profile and provider-account visibility.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | /api/categories | Load active categories, following server pagination with up to 100 items per request |
| GET | /api/services | Fetch the matching visible services and total counts, in pages of nine |

Cards link to /services/:serviceId. The service details page links to the corresponding public provider profile, and the profile links to provider-filtered discovery. See [service details and provider profiles](service-details-and-provider-profiles.md).

## URL state and supported filters

React Router search parameters are the source of truth for committed search, filters, sorting and pagination. Search and filter forms hold draft inputs until submission. Editing a committed criterion resets the page to zero. Browser refresh, back/forward navigation and direct URLs restore committed values.

| Parameter | Behavior |
| --- | --- |
| q | Trimmed keyword, up to 200 characters; matches literal case-insensitive substrings of service name or description |
| categoryId | Active category UUID from the public category endpoint; omitted for All services |
| location | Up to 200 characters; matches service location and applicable provider city or location |
| minPrice / maxPrice | Inclusive decimal bounds, 0 to 9999999999.99, up to two fractional digits |
| currency | Optional three-letter ISO 4217 code recognized by the browser; the backend validates the final value |
| providerId | Optional UUID for scoped browse links; the active indicator can remove it |
| minRating | Minimum published average from 1 to 5, with up to two decimals |
| sort | createdAt, price, name, rating or reviewCount |
| direction | asc or desc |
| page | Zero-based page index; omitted for the first page |

Sorting offers newest or oldest, low or high price, ascending or descending name, highest rating and most reviews. The default is newest first. The server compares listed monetary amounts without conversion. A currency filter restricts results to that currency. Public discovery sorts and filters the full result set before pagination. Provider ID is available as a URL scope. Unrated services are placed last for rating and review-count sorts and excluded by a minimum rating filter. See [ratings and reviews](ratings-and-reviews.md).

Invalid URL values are ignored with an informational warning. Known-format but unavailable category UUIDs show an unavailable selection and the backend's empty results. Filter submissions validate price bounds, currency and location before navigation.

The landing-page search and seeded category-card URLs work with the discovery route. Discovery retrieves current category data from the backend; the landing page retains its original curated category presentation.

## Pagination and request states

The backend PageResponse contains items, page, size, totalItems and totalPages. The frontend sends size=9 and the zero-based page; visible page labels use one-based numbering. Previous/next and nearby numbered buttons follow the response boundaries. Out-of-range pages provide a first-page recovery action. An empty successful result provides a clear-filter action.

useDiscoveryResource cancels obsolete requests with AbortController and associates data with its current request key. Strict Mode effect replay does not start redundant requests. Loading displays a responsive skeleton grid; errors show an explicit retry while preserving URL state. Categories load independently and have their own retry action.

The mobile filter disclosure uses a native button with aria-expanded and aria-controls and the same form as the desktop sidebar. Result announcements use a polite live status, inputs have visible labels and associated validation errors, and pagination exposes the current page.

## Verification

From frontend, run npm ci, npm test and npm run build. Vitest and React Testing Library cover API response mapping, public credentials, category pagination, search and URL state, combined filters, sorting, pagination, loading/errors, retry, stale-request cancellation and navigation.

To repeat real browser verification, run the documented dev profile against servicehub_test on localhost:5433 with the dedicated test role, start Vite and inspect /services. Use authorized temporary provider accounts and the provider profile and service APIs described in service-management.md. Create enough active services for multiple pages and include inactive and archived services, plus an inactive provider. Verify public visibility, search, category, location, currency, price and all six sort options, pagination and history. Remove only the temporary test service records, profiles, users and their email-specific login attempt entries. Keep screenshots outside tracked production files. The production database and credentials are never used for fixture testing.

Phase 5.11 keeps search and filter controls mounted during URL updates, focuses the first invalid filter, and moves focus to the results heading for explicit pagination. The mobile filter disclosure restores focus to its toggle after filtering. See [frontend quality and accessibility](frontend-quality-and-accessibility.md).

Milestone verification used native PostgreSQL 17 on port 5433, Spring Boot dev profile isolated to servicehub_test, Vite and headless Edge. Fourteen active services provided two browse pages; an inactive service, archived service and service owned by an inactive provider were excluded. All six sort combinations matched the actual backend results. Registration and authorized fixture management used the existing API, and all 17 fixture services, two profiles and two accounts were cleaned up. Responsive browser checks passed at 320, 375, 768, 1024, 1440 and 1920 pixels. Expected guest refresh HTTP 401 responses were the only reported HTTP errors; there were no unexpected failed resources or runtime errors.

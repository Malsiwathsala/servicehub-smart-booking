# Serviva ratings and reviews

The Spring review module owns review lifecycle and its PostgreSQL projections. React uses the existing authenticated API client, native radio controls, dialogs and pagination. Service and provider detail pages load public reviews separately from their existing booking and profile data.

## Eligibility and lifecycle

A CUSTOMER can review only their own completed appointment after its end. The API derives the association from the booking. PostgreSQL allows only one review per booking, even under concurrent submissions. Review text is required and limited to 2,000 characters. The optional title is limited to 100 characters. Ratings are integers from 1 to 5. Clients render review text as plain text.

| Status | Public visibility | Available changes |
| --- | --- | --- |
| PUBLISHED | Visible when the service is public | Owner can edit or withdraw. Administrator can hide. |
| HIDDEN | Excluded | Owner can edit or withdraw. Administrator can restore. Edits preserve HIDDEN. |
| WITHDRAWN | Excluded | Terminal. The record and its booking uniqueness are retained. |

Updates carry the latest version. The backend locks the review and rejects stale updates. The UI prevents repeat submissions and retrieves the authorized server record after an interrupted write before enabling another change. Moderator reasons and previous and next statuses are committed with the review change via the existing administrative audit service.

## Endpoints and routes

| Consumer | REST endpoints |
| --- | --- |
| Customer | `GET/POST /api/customer/bookings/{id}/review`, `GET /api/customer/reviews`, `GET/PATCH /api/customer/reviews/{id}`, `PATCH /api/customer/reviews/{id}/withdraw` |
| Public service | `GET /api/services/{id}/reviews`, `GET /api/services/{id}/ratings` |
| Public provider | `GET /api/providers/{id}/reviews`, `GET /api/providers/{id}/ratings` |
| Provider workspace | `GET /api/provider/reviews`, `GET /api/provider/reviews/summary` |
| Administration | `GET /api/admin/reviews`, `GET /api/admin/reviews/{id}`, `PATCH /api/admin/reviews/{id}/moderation` |

Customers can write reviews on completed appointment details and manage them at `/customer/reviews` or `/customer/reviews/:reviewId`. Provider feedback at `/provider/reviews` is read-only and scoped to the authenticated business. Providers can inspect published and hidden feedback, with withdrawn content reserved for its owner and administrators. Administrators search, filter and manage reviews at `/admin/reviews` and `/admin/reviews/:reviewId`. Their detail view shows up to 50 recent moderation changes.

Review lists accept zero-based `page` and a `size` from 1 to 50. Public review lists also accept `rating` and `sort` with `NEWEST`, `OLDEST`, `HIGHEST` or `LOWEST`. Customers can filter by `status`. Providers can filter by `rating` and `serviceId`. Administrators can also filter by `status` and `providerId`, or search title, text and service name with `q`.

Create and edit accept `rating`, `title` and `content`. Editing and withdrawal require the last-read `version`. Moderation requires `version`, a target `status` of `HIDDEN` or `PUBLISHED`, and a reason of up to 300 characters. Successful creation returns HTTP 201. Duplicate creation and stale versions return HTTP 409. Unauthorized ownership lookups return HTTP 404.

Public responses return the review text, rating, date and eligible service name, with a generic verified customer label in the UI. They exclude customer names, emails, booking IDs, addresses and private notes. Authenticated views are independently guarded by role and, for customers and providers, ownership. Existing JWT session revocation and provider visibility restrictions apply.

## Ratings and discovery

Summaries report the count, two-decimal PostgreSQL average and one-through-five distribution. Provider ratings aggregate individual reviews across publicly visible services. Inactive and archived services, inactive categories, restricted provider profiles, hidden reviews and withdrawn reviews contribute nothing to public counts. The public list uses the same eligibility criteria. Removing a provider restriction can make otherwise eligible feedback visible again.

The existing discovery API returns an average and review count for each service in the same query. `minRating` filters by the published two-decimal average. `sort=rating` and `sort=reviewCount` are server-side, with unrated entries last and service ID as the tie-breaker. The existing search, category, provider, location, currency and price filters still apply. New discovery controls persist in the URL. An unrated service has a null average and a count of zero.

## Migration and verification

V6 adds the review table, booking foreign key, status and rating constraints, indexes and REVIEW audit target. Customer, provider and service associations are read from the existing booking. V1–V5 are unchanged. Apply and verify V6 using PostgreSQL 17 on port 5433 and the dedicated `servicehub_test` database. Wait for explicit approval before starting the updated development profile against the development database.

Use Java 21 and the existing test database environment to run `mvn -f backend/pom.xml clean verify`. Run `npm.cmd --prefix frontend ci`, `npm.cmd --prefix frontend test -- --maxWorkers=1 --testTimeout=15000`, and `npm.cmd --prefix frontend run build`. The serial run accommodates workstation timing without changing assertions. For live checks, provision temporary accounts through the existing operator procedure, use genuinely eligible completed appointments, and remove only the test fixtures.

The Phase 8 run applied V6 from V5 in `servicehub_test` on PostgreSQL 17.12 and verified all six migrations. Maven passed 58 tests, including concurrent review creation, authorization, moderation rollback and database aggregates. The clean npm installation, all 190 frontend tests and the production build passed.

The live Edge review journey passed 67 checks. It completed a controlled past appointment through the existing provider endpoint, then exercised customer publication and editing, both public rating summaries, discovery filters, moderation with audit verification, restoration, and terminal withdrawal. It also checked account suspension, provider restrictions, category management, appointment monitoring and platform analytics. Seven representative axe scans reported zero violations. Five review surfaces passed overflow checks at 320–1920 CSS pixels. The moderation screen passed native 200% and 400% browser zoom, and keyboard star selection and dialog focus passed.

Separate Edge runs passed 73 provider, 50 customer and 213 public and booking regression checks. PostgreSQL reported zero remaining Phase 8 fixture users, providers, services, categories, bookings, booking events, reviews or audit records. Browser verification used desktop Edge with viewport and zoom testing. Physical devices, Safari and screen readers remain outside this verification.

Provider replies remain future work. Existing dependency advisories remain documented in the [dependency review](frontend-testing-and-quality-assurance.md#dependency-and-security-review).

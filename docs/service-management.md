# Provider and service management

ServiceHub is the backend project. Serviva is the public frontend brand. The provider and catalog modules use the existing Spring Security JWT authentication, native PostgreSQL, Spring Data JPA and Flyway. Administrative provider restrictions apply to public profiles, services and booking eligibility, while provider edits retain their existing ownership rules. See [administrator moderation policies](admin-dashboard.md#account-and-visibility-policies).

## Database

V3__provider_and_services.sql creates provider_profiles, service_categories and services. A provider profile has a unique user_id foreign key to users. Each service references the provider profile and category by UUID. Foreign keys restrict deletion of referenced rows, and ARCHIVED services remain in the database for future booking references.

The migration seeds seven active categories with fixed UUIDs and unique slugs: Home Cleaning, Beauty and Wellness, Vehicle Maintenance, Electrical Services, Plumbing, Professional Consultations, and IT and Technical Support. Flyway applies V3 once to every database. Running the application against a fresh database reproduces this seed automatically; existing category edits are preserved on restarts.

## API endpoints

All API schemas appear in Swagger UI at /swagger-ui.html and OpenAPI at /v3/api-docs. Public requests require no credentials. Private requests require the explicit bearer token from /api/auth/login or /api/auth/refresh and the appropriate role. Spring Security exempts bearer-authenticated management requests from CSRF checks because management does not authenticate with cookies. Cookie-based authentication mutations still require the CSRF cookie and X-XSRF-TOKEN header from /api/auth/csrf, as described in [Authentication API](authentication.md).

| Method | Path | Access | Success |
| --- | --- | --- | --- |
| GET | /api/categories | Public | 200, active categories |
| GET | /api/services | Public | 200, visible services |
| GET | /api/services/{id} | Public | 200, service details |
| GET | /api/providers/{id} | Public | 200, public profile |
| GET | /api/provider/profile | PROVIDER | 200, own profile |
| PUT | /api/provider/profile | PROVIDER | 200, created or updated profile |
| GET | /api/provider/services | PROVIDER | 200, own services including archived |
| GET | /api/provider/services/{id} | PROVIDER | 200, own service |
| POST | /api/provider/services | PROVIDER | 201, new inactive service |
| PUT | /api/provider/services/{id} | PROVIDER | 200, updated service |
| PATCH | /api/provider/services/{id}/status | PROVIDER | 200, updated service status |
| DELETE | /api/provider/services/{id} | PROVIDER | 204, archived |
| GET | /api/admin/categories | ADMIN | 200, all categories |
| POST | /api/admin/categories | ADMIN | 201, active category |
| PUT | /api/admin/categories/{id} | ADMIN | 200, updated category |
| PATCH | /api/admin/categories/{id}/status | ADMIN | 200, updated category status |

### Provider profiles

PUT creates or replaces the profile for the authenticated account. It preserves the original profile ID and creation time. A unique constraint and atomic upsert prevent duplicate profiles, including concurrent requests. Providers may set status to ACTIVE or INACTIVE.

Request body:

```json
{
  "businessName": "Example Professional Services",
  "description": "Residential and professional services.",
  "publicEmail": "contact@example.test",
  "publicPhone": "0112345678",
  "city": "Colombo",
  "serviceLocation": "Colombo district",
  "status": "ACTIVE"
}
```

Public contact fields are optional and explicitly supplied by the provider. Private responses add the associated user ID, status and timestamps. Public profiles expose only the profile ID, business name, description, public contacts, city and service location. Account email and credential data are excluded.

### Categories

Create and update use name, description and slug. Slugs are lowercase alphanumeric words separated by hyphens, and must be unique. Categories begin active. Send {"active":false} or {"active":true} to the status endpoint. Disabling a category hides its services from discovery without deleting them. Re-enabling it restores visibility only for otherwise visible services.

### Services

Create and update accept categoryId, name, description, price, optional currency, durationMinutes, deliveryMode and serviceLocation. Use an active category UUID from GET /api/categories. Price is a positive decimal with at most ten integer and two fractional digits. Currency defaults to LKR and accepts ISO 4217 currency codes. Duration is 1–1440 minutes. Delivery modes are ON_SITE (travels to the customer within the service location), AT_PROVIDER (customer visits the provider location) and ONLINE. In-person modes require a location; online services may omit it.

New services begin INACTIVE. PATCH accepts {"status":"ACTIVE"} or {"status":"INACTIVE"}. DELETE archives a service, is idempotent, and leaves the row available for future booking references. Archived services cannot be edited or reactivated. The provider ID is derived from the JWT subject, never from request ownership fields. Private reads and mutation queries are scoped to the provider profile ID, with row locks serializing updates and archival.

### Discovery

GET /api/services accepts optional q, categoryId, providerId, minPrice, maxPrice, location and currency filters. Search matches case-insensitive literal substrings in name and description. Location matches the service location and, for in-person services, the provider city or service location. Price bounds are inclusive, between 0 and 9999999999.99 with up to two decimal places; currency filtering can restrict results to one currency. Amounts are compared numerically without currency conversion.

Use page (zero-based, default 0), size (default 20, maximum 100), sort (price, name or createdAt, default createdAt), and direction (asc or desc, default desc). A UUID tie-breaker provides stable sorting. List endpoints return items, page, size, totalItems and totalPages using PageResponse. Category lists are sorted by name. The provider service list supports the same pagination and sorting as public services.

Parameterized PostgreSQL queries use pg_trgm GIN indexes on lowercased service name, description and location for substring searches, plus indexes on category, provider, price, name and creation time. All discovery queries require an active service, category, profile and active PROVIDER account. Public detail uses the identical visibility rules.

### Errors

400 indicates invalid input, pagination, sort or category references; 401 indicates missing or invalid authentication; 403 indicates wrong role or CSRF failure; 404 indicates a missing or hidden resource, including services owned by another provider; 409 indicates duplicate category slug or attempted modification of archived services. Responses use the existing ProblemDetail infrastructure.

## Verification

With PostgreSQL 17 running on localhost:5433, load the environment variables as instructed in the root README. Run:

```powershell
mvn -f backend/pom.xml clean verify
npm --prefix frontend run build
```

Integration tests use servicehub_test, create isolated fixtures, and clean up only their own data. The application dev profile automatically applies migrations to servicehub. Both databases must have successful V1 through V3 migration records.

Booking, payments, reviews and frontend management screens are future milestones.

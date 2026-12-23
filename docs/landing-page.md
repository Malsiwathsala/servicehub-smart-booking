# Serviva landing page

Milestone 5.4 implements the public home page using the existing Serviva design system, public header and footer. The landing route composes HeroSection, ServiceCategorySection, HowItWorksSection, PlatformBenefitsSection and ProviderCTASection from frontend/src/features/landing. ServiceCategoryCard is the reusable category navigation component. The hero uses the shared Input and Button primitives, and the booking journey uses Card.

## Navigation contracts

| Action | Destination | Future integration |
| --- | --- | --- |
| Search | /services?q=<encoded search> | Milestone 5.7 reads q and forwards it to GET /api/services |
| Empty search | /services | Milestone 5.7 shows unfiltered active services |
| Category card | /services?categoryId=<seed UUID> | Milestone 5.7 resolves the category and forwards categoryId to GET /api/services |
| View all services | /services | Milestone 5.7 connects live discovery |
| Become a provider | /register?role=PROVIDER | Milestone 5.6 preselects the PROVIDER registration role |

The hero trims the search term, limits the input to 200 characters and uses URLSearchParams for encoding. The services and registration routes are existing placeholders in this milestone. The query parameters express navigation intent; no service results or registration submissions are simulated. The backend allows CUSTOMER and PROVIDER registration roles only. The frontend registration integration must validate role inputs against these supported values.

## Category presentation

The seven entries in frontend/src/features/landing/serviceCategories.js are static presentation configuration aligned with the fixed UUIDs and initial descriptions in backend/src/main/resources/db/migration/V3__provider_and_services.sql.

| Category | Seed UUID |
| --- | --- |
| Home Cleaning | 33000000-0000-4000-8000-000000000001 |
| Beauty and Wellness | 33000000-0000-4000-8000-000000000002 |
| Vehicle Maintenance | 33000000-0000-4000-8000-000000000003 |
| Electrical Services | 33000000-0000-4000-8000-000000000004 |
| Plumbing | 33000000-0000-4000-8000-000000000005 |
| Professional Consultations | 33000000-0000-4000-8000-000000000006 |
| IT and Technical Support | 33000000-0000-4000-8000-000000000007 |

These entries describe the seeded catalog and do not indicate current service availability or live category status. In milestone 5.7, fetch active categories from GET /api/categories, reconcile the links against the returned IDs and render appropriate loading, empty and error states. The backend remains the source of truth for visibility and filters.

The booking journey describes the actual backend lifecycle: customers request appointments, providers confirm them, and eligible bookings may be cancelled or rescheduled. The benefits section identifies implemented backend capabilities and the frontend integration still to come.

## Asset provenance

- frontend/src/assets/serviva-service-illustration.svg is an original, locally authored SVG made for Serviva from standard geometric shapes, calendar elements, a search symbol and home-maintenance imagery. No external images or generated photography are used on the page. The SVG has a 1200 × 900 viewBox, is approximately 4.5 KB, and is served from the project bundle. Its image element specifies intrinsic dimensions and alternative text.
- Category, journey and CTA icons use the existing Lucide React package under its ISC license. The existing Inter variable font is bundled locally through Fontsource under the SIL Open Font License. See the [design system](design-system.md) for typography and token conventions.

The illustration is decorative thematic artwork rather than an actual booking, service listing or provider profile. The palette and responsive layout use the existing Serviva design tokens.

## Verification

Run npm ci and npm run build in frontend, then use npm run dev to check the home page at mobile, tablet and desktop sizes. Verify search/category/provider link destinations, focus, image loading, existing routes and reduced-motion behavior. Live services, provider availability calendars and authentication are outside this milestone.

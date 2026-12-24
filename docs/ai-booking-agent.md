# Serviva booking assistant

Phase 9.1 adds a non-streaming customer API. Phase 9.2 adds the customer-only React chat interface at `/customer/assistant`. The AI module uses Spring AI 2.0.4 and its Google GenAI starter, which resolves Google GenAI Java SDK 1.65.0. The application retains Spring Boot 4.1.2, Spring Framework 7.0.10 and Java 21. Spring AI 2.0 supports the Boot 4.1 line. Its 2.0.4 release was built against Boot 4.1.4. [Compatibility](https://docs.spring.io/spring-ai/reference/2.0/getting-started.html) · [Release notes and security fixes](https://spring.io/blog/2026/12/18/spring-ai-2-1-1-and-2-0-4-available-now/) · [Google GenAI integration](https://docs.spring.io/spring-ai/reference/2.0/api/chat/google-genai-chat.html)

## Configuration and provider privacy

Set `AI_ENABLED=true` and provide `GEMINI_API_KEY` in the backend process environment. The default `GEMINI_MODEL` is `gemini-3.1-flash-lite`. This is the Gemini Developer API with API-key authentication, using version `v1beta`. Google documents the model as stable with function calling and a Free Tier, subject to account, quota and region eligibility. The app does not initiate a request merely to report status. Missing credentials leave generation disabled and ordinary booking available. [Model capabilities and pricing](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite)

Chat text and minimal tool outputs are sent to Google. Keep addresses, credentials, payment details and private notes out of chat. Common sensitive patterns are rejected, but automated detection cannot identify all private text. Addresses, booking notes and cancellation reasons go directly to the booking API confirmation flow. Booking tools use temporary references and omit account IDs, booking IDs, addresses and private notes in model tool results. The Free Tier can use submitted and generated content to improve Google products, subject to the terms and regional exceptions. Local deletion does not affect copies held by Google. Use synthetic data on the Free Tier. [Gemini data terms](https://ai.google.dev/gemini-api/terms)

| Environment setting | Default and scope |
| --- | --- |
| `AI_ENABLED`, `GEMINI_API_KEY`, `GEMINI_MODEL` | Disabled, no key, Flash-Lite model |
| `AI_MAX_INPUT_LENGTH`, `AI_MAX_CONTEXT_MESSAGES` | 1,500 characters and eight completed messages, with a separate 10,000-character history cap |
| `AI_MAX_OUTPUT_TOKENS`, `AI_REQUEST_TIMEOUT_SECONDS` | 700 output tokens per model round and a 20-second generation deadline |
| `AI_REQUESTS_PER_MINUTE`, `AI_REQUESTS_PER_DAY` | Three turns per customer per minute, 12 globally per UTC day, persisted in PostgreSQL |
| `AI_MAX_CONCURRENT_REQUESTS` | Two active generation workers per application process |
| `AI_MAX_TOOL_CALLS`, `AI_MAX_TOOL_ROUNDS` | Six calls and three tool rounds per turn |

Limits are app-side, capped at startup and independent of provider quota. Spring and the SDK are configured for a single attempt per model round. Prior turns are loaded separately from persistent history and tool results are scoped to one generation. No database transaction is held across a provider call. Safe logs contain duration, model, failure category and reported token counts when present.

## History and actions

V7 creates owner-scoped conversations, message history and usage buckets. A customer can retain up to 50 conversations, each with up to 200 turns. History is retained until customer deletion. Deleting a conversation cascades to messages and proposals in the active database. It preserves already executed bookings. Usage counters survive deletion and are pruned during subsequent generation requests when older than two days.

A turn reserves sequence numbers and a short lease before dispatch. The caller supplies a UUID `requestId`. A completed duplicate returns the existing assistant message. An uncertain or failed request ID is never sent upstream again. Expired leases recover on the next fresh turn, including after restart. Transactional completion writes the assistant reply and optional action proposal or rolls both back if persistence fails. A deleted conversation cannot be recreated by a late reply.

V8 stores proposals with a ten-minute expiry. Tools can prepare one CREATE, CANCEL or RESCHEDULE proposal per turn. Chat text and tool calls cannot execute one. The caller reviews the stored proposal and explicitly sends its ID to the confirmation endpoint. Confirmation locks the conversation and proposal, rechecks the authenticated active customer's account, locks the provider, and compares current appointment state, latest event, service terms and provider timezone with the stored snapshot. The booking engine validates availability and lifecycle and handles exact slot conflicts. New and rescheduled bookings report the actual status, including PENDING.

Booking mutation, lifecycle event and saved action result commit in the same database transaction. A successful confirmation can be recovered with GET or a repeat confirmation, which returns the stored result. A conflict rolls back the booking operation and leaves a reschedule's original booking intact. Confirmation does not call Gemini and continues to work for persisted eligible proposals when generation is unavailable.

## Tools and endpoints

The assistant has explicit Spring AI callbacks for `searchServices`, `getServiceDetails`, `getProviderDetails`, `compareProviders`, `checkAvailability`, `getMyBookings`, `getMyBookingDetails` and `proposeAppointment`. Existing visibility, ratings, availability and ownership rules apply. Search supports category, location, price, currency, provider and rating. Comparison shows separate currencies and preserves null ratings. The system prompt supports Sinhala and English and supplies the local date in Asia/Colombo. Availability uses the provider's timezone. An available slot is not a reservation. Typed allowlisted tools reduce prompt-injection impact. Model text remains untrusted.

All paths below are under `/api/customer/ai` and require a valid CUSTOMER session. Guest and wrong-role access use existing security responses. Missing or foreign records return 404.

| Methods | Path and body |
| --- | --- |
| GET | `/status` for configuration availability and the privacy notice |
| POST, GET | `/conversations`, with optional `title` on create and zero-based `page` and `size` on list |
| GET, PATCH, DELETE | `/conversations/{id}`, with `title` on PATCH |
| GET, POST | `/conversations/{id}/messages`, paged newest first. POST body contains `requestId` and `message`. |
| GET | `/actions/{id}` for the exact terms, state and result |
| POST | `/actions/{id}/confirm`, with structured `address`, `notes` or cancellation `reason` as applicable |
| POST | `/actions/{id}/dismiss` |

Messages include stable sequence, role, status, visible plain text and timestamp. Assistant metadata contains a response type, typed facts from tools, an optional proposal ID and an explicit mutation flag. Confirmation returns the booking ID, actual status, exact start and end instants and lifecycle event ID. Clients should handle 409 for stale or conflicting changes, 429 for local usage limits, 503 for unavailable generation or upstream quota, and 504 for generation timeout.

## Frontend chat interface (Phase 9.2)

The React client exposes the assistant at `/customer/assistant` inside the existing `CUSTOMER`-guarded workspace layout (`DashboardLayout`). All code is JavaScript/JSX under `frontend/src/features/assistant/`:

- `assistantApi.js`: reuses the authenticated `api` client for all `/api/customer/ai/**` endpoints, validates response shapes, generates UUID `requestId` values, and maps HTTP `400`, `401`, `403`, `404`, `409`, `429`, `502`, `503`, `504`, and network errors to clear recovery actions.
- `ConversationSidebar.jsx`: supports creating, selecting, renaming, deleting (with confirmation dialog), and paginating conversations, with a collapsible drawer on mobile viewports.
- `AssistantCards.jsx`: renders plain-text structured cards for `SERVICES`, `SERVICE`, `PROVIDER`, `COMPARISON`, `AVAILABILITY`, `BOOKINGS`, and `BOOKING` tool outputs without HTML injection, preserving `Unrated` services and linking to existing Serviva pages.
- `ActionProposalCard.jsx`: loads authoritative proposal state from `GET /api/customer/ai/actions/{id}`, displays exact terms, timezone, and expiry, provides **Dismiss**, and opens an explicit confirmation dialog that sends `address`, `notes`, or cancellation `reason` directly to `/confirm` (never through chat).
- `AssistantPage.jsx`: syncs the active conversation ID to `?conversation=` so refreshes restore history, prevents stale responses from leaking across conversation switches, reuses `requestId` on network retries while issuing a fresh UUID for uncertain upstream failures (`409`/`504`), supports English and Sinhala text, surfaces the privacy notice and disabled-assistant state, auto-scrolls new messages while respecting `prefers-reduced-motion`, and announces status/errors to screen readers.

## Verification and live smoke test

Run the Maven suite with Java 21 and the dedicated `localhost:5433/servicehub_test` database. Ordinary tests use a deterministic model or leave AI disabled. Run the frontend suite and production build as regressions. V1–V6 remain unchanged.

### Phase 9.3 verification snapshot (2026-12-24)

- **Automated backend (`mvn -f backend/pom.xml -o -B verify`, PostgreSQL `17.12` port `5433`):** `66/66` passed (`AiIntegrationTest` `6/6` including dismissed-proposal rejection & foreign dismiss `404`; `GeminiModelTest` `2/2`). Both use deterministic/mocked AI transports.
- **Automated frontend (`npm --prefix frontend test`, mocked API):** `17/17` files, **`200/200` passed in one run** (`40.69s`), including `PublicResourcePages.test.jsx` (`19/19`, Colombo header race fixed) and `AssistantPage.test.jsx` (`10/10`, `0` `axe-core` violations).
- **Frontend production build:** Passed (`8.10s`, lazy `AssistantPage` chunk `43.18 kB` / `12.18 kB` gzip).
- **Real browser verification (headless Microsoft Edge via cached `playwright-core`):** Passed `9/9` checks across `320`, `375`, `768`, `1024`, `1440`, and `1920px` with `0` horizontal overflows and `0` WCAG 2.0/2.1/2.2 A/AA `axe-core` violations (live auth/status/conversation CRUD with `AI_ENABLED=false` + mocked card/proposal visual pass). Fixed 4 visual issues discovered in screenshots (service card wrapping, composer `<Textarea>` width, duplicate Privacy icon, and cramped chat pane height). Only console error was the expected pre-login `401`.
- **Pending external verification:** Live Gemini API calls (`AI_ENABLED`/`GEMINI_API_KEY` unset locally).

For a controlled live run, start a local backend explicitly pointed at the test database. Set the key in the PowerShell process without echoing or saving it to a tracked file:

```powershell
$env:GEMINI_API_KEY = [Net.NetworkCredential]::new('', (Read-Host 'Gemini key' -AsSecureString)).Password
$env:AI_ENABLED = 'true'
$env:AI_REQUESTS_PER_DAY = '4'
```

Use an unbilled Gemini project where available, and keep the test data synthetic. Check `/status`, create a disposable conversation and submit one English and one Sinhala catalog query using fresh UUIDs. Ask for a real provider slot, then request a proposal and verify the bookings table stays unchanged before explicit confirmation. Stop on a quota response. Delete the synthetic conversation and remove `Env:GEMINI_API_KEY` from the shell. No live calls were made in this workspace because a key was unavailable.

The release review covers Spring's published 2.0.4 fixes and the resolved Google SDK release. Existing project advisories remain tracked separately. This is not an exhaustive dependency scan. [Spring advisories](https://spring.io/security/) · [Google SDK releases](https://github.com/googleapis/java-genai/releases)

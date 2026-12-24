# Frontend quality and accessibility

Phase 5.11 targets WCAG 2.2 Level AA for the existing Serviva frontend. It retains the emerald tokens, Inter typography, Lucide icons, JavaScript/JSX and business functionality. Verification includes rendered-page axe-core checks, keyboard interaction, browser layout measurement, unit tests and a disposable real backend journey. The audit provides evidence toward the target. Full compliance and certification remain outside the verified scope.

## Initial findings and corrections

| Severity | Route/component and reproduction | Correction |
| --- | --- | --- |
| Serious | Service details, provider profile and appointment review. Run axe against the description lists containing icons outside the definition terms and nested groups. Rules definition-list and dlitem report invalid native structure. | Place decorative icons within dt and keep each dt/dd pair directly in its group. Booking results reuse the corrected summary. |
| Serious | Development design system. Inspect the labeled generic skeleton wrapper with axe. Rule aria-prohibited-attr reports an invalid accessible name. | Give the wrapper the status role. |
| Serious | Service and provider pages at 320–768 CSS pixels. Use long unbroken names approaching the 150-character contract. Breadcrumb content extends beyond the viewport. | Bound the flex item, allow its child to shrink, use overflow wrapping and modest mobile padding. |
| Moderate | Public and dashboard layouts. Tab from the address bar or navigate to another workspace page. No skip link, and dashboard navigation does not move focus. | Add a shared visible-on-focus skip link, focus main after pathname navigation, and provide route document titles. |
| Moderate | Service discovery. Submit search, change filters or select pagination using the keyboard. Query-only navigation moves focus to main and keyed form replacement drops focused controls. | Preserve search and filter controls across URL updates, focus the first invalid filter, restore focus to the mobile disclosure on apply, and move focus to results on explicit pagination. |
| Moderate | Public header at intermediate widths or short landscape heights. Open navigation and tab through controls. The account and navigation rows compete for space and the sticky header occupies the limited height. | Use the mobile disclosure below 1024px and normal-flow header positioning at viewport heights up to 480px. |
| Moderate | Login and registration desktop heading order. The promotional panel places an h2 before the page h1. Password visibility changes both the accessible name and pressed state. | Treat promotional copy as text and use the descriptive Show/Hide action name for the password control. |
| Moderate | Calendar and time slot selection. Abbreviated weekday text gives less context, and tabbing through a full day's slot inventory requires dozens of key presses. | Present full accessible weekday names, retain native buttons and selected states, and use one time-slot tab stop with arrows, Home and End. The bounded slot panel keeps the appointment summary near the controls. |
| Moderate | Booking conflict and successful result. Dynamic replacement can remove the focused button. The uncertain-outcome message needs explicit refresh recovery guidance. | Focus conflict heading on transition, focus the result heading when the user has not moved focus elsewhere, explain original private-field re-entry and blocked recovery if values are unavailable. |
| Moderate | WebKit keyboard checks. The default Tab policy skips some native links, and the availability heading can receive focus after a customer has already reached the refreshed slots. | Make the skip and recovery links explicit zero-index tab stops, and focus the calendar on return while availability loads. |
| Moderate | Native dialog in Chromium. Shift+Tab from the first modal action can leave the document focus. | Wrap focus between first and last visible enabled dialog controls at the Tab boundaries, retaining native modal and Escape behavior. |
| Performance | Production entry loads all feature modules, including booking screens. Session loading replaces entire login/register forms and asynchronous resource routes move the footer into and out of the viewport. | Split resource-heavy routes, preserve the disabled auth form while restoring a session, and reserve viewport-height main content on resource routes. |

## Responsive and keyboard strategy

Shared containers constrain content width, permit long words to wrap and use content-driven grids. At 320, 375, 390, 768, 1024, 1280, 1440 and 1920 CSS pixels, inspect document scrolling width and interactive layouts including long names and a large currency amount. Test a short landscape viewport, effective reflow at 640 and 320 CSS pixels and increased text spacing. Preserve zoom support through the standard viewport declaration.

Native links, inputs, labels and buttons provide normal Tab, Shift+Tab, Enter and Space behavior. The public and dashboard skip links focus the main landmark. General pathname navigation moves focus to main. Query-only updates preserve focused form controls. The mobile navigation disclosure closes on Escape or focus leaving the header, and returns focus to its toggle on Escape. The native modal handles the top layer and restores the trigger on close. Boundary Tab and Shift+Tab wrap around its visible enabled controls.

Calendar roving focus uses arrow keys, Home/End and PageUp/PageDown. Dates retain full accessible names, selected/current states and disabled past-date behavior. Slot buttons retain exact server timestamps and selected state, with one tab stop and arrow/Home/End focus navigation. Tab exits the slot collection naturally. Select with Enter or Space and proceed to review explicitly. Booking recovery and result headings communicate major changes, while routine status updates use the existing status and alert components. Reduced-motion media queries disable unnecessary animations and transitions.

## Contrast

The axe browser checks use WCAG 2.x A and AA rule tags, including WCAG 2.2 AA. Theme pair ratios were calculated from sRGB relative luminance, and rendered states were inspected through axe. Normal text requires 4.5:1, applicable control boundaries and indicators require 3:1.

| Pair | Ratio |
| --- | ---: |
| Primary emerald on white / white on primary emerald | 5.48:1 |
| Muted text on canvas | 7.24:1 |
| Success text on success surface | 4.79:1 |
| Warning text on warning surface | 4.84:1 |
| Error text on error surface | 5.91:1 |
| Information text on information surface | 6.16:1 |
| Control border on white | 4.76:1 |

The focus indicator uses the primary token. Selected dates and slots have accessible pressed state and visible text. Booking badges communicate status in words. Disabled-date contrast is subject to the inactive-control exception.

## Verification procedure

Run npm ci, npm test and npm run build from frontend. axe-core is a development-only dependency and the semantic regression test exercises native form names and booking-summary definition lists. The entire prior frontend suite remains in place, including authentication and booking safety tests. Browser audits load the saved preceding production artifact and current production artifact under local preview origins, and use the development application for the full route matrix and interaction checks.

Start Spring Boot with JDK 21 and the dev profile, set DB_URL to jdbc:postgresql://localhost:5433/servicehub_test and use only the dedicated test role. Permit the explicit local preview origins for the audit process where needed. Use temporary API-provisioned providers, services, schedules and customer accounts. For an administrator fixture, promote only the newly registered dedicated fixture according to the existing administrator provisioning procedure. Cleanup targets each generated fixture identity and its related records. Keep disposable screenshots, browser tooling and raw reports under the ignored .cache/phase-5.11 directory.

The booking check covers guest discovery/filtering, actual registration and login return, keyboard calendar/slot selection, address error focus, real booking creation, owner result retrieval, refresh, wrong-role access, customer ownership, conflict recovery and logout. The interrupted-response scenario deliberately commits a request, withholds its reply, then recovers the same request key and payload using the original fields. No private values are included in snapshots or persisted recovery state.

## Production performance measurements

Lighthouse 13.9.1 desktop configuration ran against the saved Phase 5.10 production build and the current production build, using real PostgreSQL fixtures. The authenticated review run used a separate temporary browser session and the original public draft. Service details includes the appointment calendar and its availability request. Scores and durations are laboratory measurements and can vary with local CPU and network conditions.

| Route | Performance before → after | Accessibility before → after | LCP ms before → after | CLS before → after | TBT ms before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Landing | 100 → 98 | 100 → 100 | 498 → 506 | 0.0024 → 0.0115 | 60 → 127 |
| Service discovery | 100 → 100 | 100 → 100 | 585 → 678 | 0.0099 → 0.0040 | 0 → 17 |
| Service details and availability | 89 → 100 | 92 → 100 | 589 → 658 | 0.2211 → 0.0016 | 0 → 8 |
| Booking review | 96 → 100 | 92 → 100 | 548 → 534 | 0.1009 → 0.0044 | 108 → 2 |

The final measured scores exceeded the performance and accessibility targets, with LCP below 2.5 seconds and CLS below 0.1 on these local desktop runs. The landing score and blocking time regressed slightly in this run, and discovery LCP increased. The strongest improvements were layout stability and the corrected accessibility semantics on resource and review pages. These are single-run laboratory results. Field Core Web Vitals and INP require real-user measurements.

Vite's initial JavaScript entry shrank from 446.40 kB (134.47 kB gzip) to approximately 380.02 kB (118.74 kB gzip), reducing initial uncompressed JS by 14.9% and gzip by 11.7%. Lazy feature and shared chunks load as needed. The total JavaScript across all chunks is slightly larger because dynamic imports introduce shared entry references. Route navigation can make additional smaller static chunk requests. Public API request freshness and mutation safety remain governed by the existing client. Fonts remain local, use unicode ranges and require no external runtime requests. The existing hero already declares dimensions and fetch priority.

An independent unthrottled browser run measured CLS of 0.2240 → 0.0014 for the service details and availability page and 0.7135 → 0.0000 for booking review. The baseline and final routes used identical public fixture data and local preview routing. Raw public Lighthouse reports and browser audit JSON are retained in the ignored audit cache.

## Final verification results

Clean npm ci, all 135 frontend tests (128 existing plus seven new regressions), the production build, development server and git diff --check passed. The seven new tests cover skip navigation, semantic axe checks, search focus, calendar weekday names, time-slot keyboard navigation, early calendar focus and dialog focus wrapping. Existing authentication, calendar and booking safety tests remain green.

| Browser environment | Full journey checks | Width checks | Rendered axe states | Findings |
| --- | ---: | ---: | ---: | ---: |
| Headless Microsoft Edge / Chromium | 202 passed | 168 passed | 31 | 0 |
| Playwright Firefox | 196 passed | 168 passed | 29 | 0 |
| Playwright WebKit | 198 passed | 168 passed | 29 | 0 |

Each full width matrix includes 21 routes or page states at the eight requested widths. Guest, customer, provider and administrator routes, validation and conflict states, mobile navigation, filters, calendar, modal and booking results were exercised. No unexpected browser runtime, console or resource failures were observed in the completed runs. Expected guest refresh 401 and booking conflict 409 responses were recorded. The Edge audit also deliberately interrupted one successful response and replayed the exact original request. All fixture accounts, profiles, services and bookings were removed from servicehub_test, with zero generated records remaining. Backend and migration files are unchanged.

Native Edge browser zoom was exercised through its tabs zoom API with a 1280-pixel viewport. Discovery, service details including calendar, provider profile, login, registration, appointment review and result passed at 200% and 400% zoom, with additional increased text spacing at 400%. The initial landing zoom assertions failed while the viewport was settling. An isolated retest confirmed actual zoom factors of 2 and 4, effective viewport and document widths of 640 and 320 pixels respectively, and successful increased-spacing reflow. Portrait and short landscape layouts passed. All 13 additional keyboard checks passed, including reverse Tab, skip activation, password visibility, password focus in a short mobile viewport, reduced-motion spinner styling, modal focus loop and Escape restoration. The final modal boundary regression also passed in Firefox and WebKit.

The only new tracked dependency is axe-core 4.14.1 as a development dependency. npm audit --omit=dev reported zero vulnerabilities. A full npm audit reported four existing development-tool advisories, three high (jsdom, parse5 and postcss) and one critical (Vite). Review and update those versions in a dedicated dependency-maintenance change with regression testing. Browser tooling and Lighthouse were installed in the ignored cache rather than the application dependency tree.

## Evidence and remaining verification scope

The ignored `.cache/phase-5.11/` directory contains desktop/mobile screenshots of landing, discovery, service details, calendar, login, registration, booking review and result, plus the browser and Lighthouse results. Representative screenshots contain generated fixture content. Private form values and credentials were excluded from screenshots and reports.

NVDA is unavailable in the environment. Windows Narrator is installed, but its speech and interactive desktop behavior were unavailable to headless browser automation. Real screen reader verification remains open. WebKit automation exercises the WebKit engine on Windows and does not establish Safari device compatibility. Physical mobile keyboard behavior was approximated with a reduced-height viewport. Browser zoom was tested using the native Chromium browser zoom setting. Reflow, axe and keyboard checks provide partial evidence toward WCAG 2.2 Level AA, with comprehensive manual assistive-technology verification remaining necessary.

For Phase 5.12, repeat the suite after the manual milestone commit, extend reproducible test automation and documentation, test NVDA or VoiceOver on real devices, and collect performance measurements across more network and CPU conditions. The existing Web Locks fallback caveat and private-field re-entry requirement remain documented in the authentication and booking guides.

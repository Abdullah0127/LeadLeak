# LeadLeak Final Handover

## 1. Project architecture

LeadLeak is a two-package JavaScript monorepository.

```text
LeadLeak/
  backend/
    config/          MongoDB connection
    constants/       Alert retry configuration
    controllers/     Express request handlers
    middleware/      JWT authentication and Zod request validation
    models/          Mongoose schemas
    routes/          Express route mounting
    scripts/         Manual diagnostic scripts
    services/        Monitoring, SSL, browser, analytics, and email services
    test-pages/      Controlled contact-form fixture
    tests/           Node test runner suites
    utils/           Validation and secure networking helpers
  frontend/
    src/
      components/    Shared layout and UI components
      pages/         Authentication, workspace, website, analytics, and alert pages
      routes/        React Router configuration
```

The backend is ES-module Node.js with Express 5. The frontend is React 19 with Vite. MongoDB is used through Mongoose.

## 2. Technology stack

- Node.js ES modules
- Express 5
- Mongoose/MongoDB
- JWT authentication
- Zod
- Node.js built-in HTTP/HTTPS/TLS networking
- node-cron
- Nodemailer
- Playwright Chromium
- React 19
- React Router
- Vite
- Tailwind CSS

## 3. Main API routes

| Route prefix | Purpose |
|---|---|
| `/api/auth` | Registration and login |
| `/api/users` | Current user |
| `/api/organizations` | Workspace management |
| `/api/websites` | Website CRUD and monitoring toggle |
| `/api/verification` | Ownership verification |
| `/api/monitoring` | Manual checks and monitoring history |
| `/api/analytics` | Uptime analytics |
| `/api/alerts` | Organization alert history |
| `/api/contact-form-monitors` | Contact-form monitor CRUD and manual tests |
| `/api/health` | Server health response |

Important website routes include `GET /api/websites/organization/:organizationId`, `PATCH /api/websites/:id`, `DELETE /api/websites/:id`, and `PATCH /api/websites/:id/monitoring`.

Important monitoring routes are `POST /api/monitoring/:id/check` and `GET /api/monitoring/:id/history`.

Contact-form listing routes are both:

- `GET /api/contact-form-monitors/organization/:organizationId`
- `GET /api/contact-form-monitors/:organizationId`

Both routes are intentionally mounted for frontend and compatibility use.

## 4. Authentication and permissions

JWTs are read from the `Authorization: Bearer <token>` header. The auth middleware verifies the signature and finds an active user. Missing, invalid, and expired tokens receive HTTP 401.

Organization access is checked through active `Membership` records. The organization, website, monitoring, analytics, alert, and contact-form handlers generally require active membership. Website updates, monitoring configuration, and website deletion require owner or admin membership where implemented. Workspace updates and deletion require owner membership.

Archived websites and contact-form monitors are excluded from normal listings and retrieval.

## 5. Website monitoring flow

1. A website is created and validated.
2. Ownership verification is started and completed through verification routes.
3. Monitoring is enabled only after verification.
4. Manual or scheduled monitoring checks the configured monitoring URL.
5. HTTP availability, response time, HTTP status, and SSL status are recorded in `MonitoringCheck`.
6. The service requires consecutive failures before a website is confirmed down.
7. Recovery is confirmed immediately on a successful check.
8. Monitoring status changes create downtime or recovery alerts.

The scheduler runs every five minutes and processes pending email retries before selecting verified, monitoring-enabled, non-archived websites.

## 6. SSL monitoring flow

The SSL service resolves and pins a public destination, opens a TLS connection with certificate validation, reads `valid_to`, and returns `valid`, `invalid`, or `unknown`. HTTP websites return SSL status `unknown`. Expired, malformed, self-signed, mismatched-chain, and certificate-alt-name errors are represented as invalid or unknown according to the observed Node.js error.

SSL expiry alerts are unique per website and certificate-expiry date.

## 7. Contact-form monitoring flow

The contact-form monitor service validates:

- Organization and website ObjectIds
- Monitor name and form type
- Verified, non-archived website ownership
- HTTP/HTTPS form URL
- Public network destination
- Form hostname matches the monitored website hostname

Manual tests run a Playwright-controlled browser submission. The browser is restricted to the fixed local fixture port `4179` for `testLocalContactForm`. Public form-page inspection also validates the initial URL and redirects before navigating.

Each manual test stores a `ContactFormCheck` and updates the monitor's status, response time, checked time, and error.

Automatic contact-form monitoring is implemented in Phase 3 (see section 22).

## 8. Scheduler architecture

`startMonitoringScheduler()` creates one node-cron task scheduled every five minutes. A module-level running flag prevents overlapping cycles. Each website check is isolated so one failure does not stop the remaining websites.

The active check set in `websiteMonitoringService` prevents duplicate concurrent checks for the same website.

The scheduler also recovers stuck email deliveries in `sending` status and processes pending retries.

## 9. Email and alert architecture

Alerts are stored in MongoDB. Alert email delivery atomically claims an alert by changing `pending` to `sending`, sends to active organization members, and then changes it to `sent` or schedules it back to `pending`.

Retry limits and delays are defined by `backend/constants/alertConfig.js`.

Stuck `sending` alerts are recovered by the scheduler. A delivery that exceeds the configured attempt limit is marked `failed`.

Automated tests do not send real email. Existing manual email scripts require SMTP configuration and should not be run against customer recipients.

## 10. Database models

| Model | Main relationships |
|---|---|
| `User` | User account |
| `Organization` | Workspace owned by a user |
| `Membership` | Joins users and organizations with role/status |
| `Website` | Belongs to an organization and was added by a user |
| `MonitoringCheck` | Belongs to a website and organization |
| `ContactFormMonitor` | Belongs to an organization and website |
| `ContactFormCheck` | Belongs to a monitor, website, and organization |
| `Alert` | Belongs to an organization and website |

Duplicate websites are prevented per organization by a unique organization/URL index. Monitoring and retry indexes are present for history and scheduler queries. SSL alerts have a unique partial index for a website/type/expiry combination.

## 11. Environment variables

Names only:

- `PORT`
- `NODE_ENV`
- `MONGODB_URI`
- `CLIENT_URL`
- `JWT_SECRET`
- `JWT_EXPIRES_IN`
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_USER`
- `SMTP_PASS`
- `FAILURE_CONFIRMATION_COUNT`
- `DNS_RESOLUTION_TIMEOUT_MS`
- `VITE_API_URL`

Do not commit or report secret values.

## 12. Test setup and commands

Tests use Node 24's built-in `node:test` runner. Playwright Chromium is used for the controlled local contact-form fixture.

Run from `backend/`:

```powershell
npm test
npm run test:unit
npm run test:integration
npm run test:security
npm run test:coverage
```

Run the frontend build from `frontend/`:

```powershell
npm run build
```

The test suite does not connect to MongoDB and does not send SMTP email. It uses isolated units and a loopback-only browser fixture.

## 13. Test results

Current executed results:

- Full backend suite: 12 passed, 0 failed.
- Unit suite: 8 passed, 0 failed.
- Integration suite: 1 passed, 0 failed.
- Security suite: 3 passed, 0 failed.
- Local Playwright form inspection/submission: passed.
- Frontend production build: passed.
- Backend syntax checks: passed.

Not executed:

- Live MongoDB CRUD and transaction tests
- Live authentication API integration tests
- End-to-end scheduler cycles
- SMTP email delivery tests
- Production customer traffic tests

These were blocked to avoid using real credentials or production/customer data.

## 14. Files modified during the stabilization session

- `backend/package.json`
- `backend/config/db.js`
- `backend/server.js`
- `backend/routes/contactFormMonitorRoutes.js`
- `backend/services/contactFormBrowserService.js`
- `backend/tests/unit/authMiddleware.test.js`
- `backend/tests/unit/analytics.test.js`
- `backend/tests/unit/contactFormRoutes.test.js`
- `backend/tests/unit/modelValidation.test.js`
- `backend/tests/integration/contactFormFixture.test.js`
- `backend/tests/security/websiteSecurity.test.js`
- `LEADLEAK_FINAL_HANDOVER.md`

## 15. Security improvements

- The contact-form listing compatibility route was restored.
- Browser form inspection validates public URLs.
- Browser redirects are revalidated before navigation.
- Local contact-form submission is restricted to loopback on the fixed controlled test port.
- MongoDB startup no longer calls process exit inside the database module, allowing callers to handle startup failures.
- The server app is exportable for isolated testing.
- Existing HTTP request logic pins DNS destinations to resolved public addresses and revalidates redirects.
- Existing private, reserved, loopback, link-local, and local-hostname restrictions remain in force.

Browser DNS rebinding is not fully eliminable by application-level route callbacks alone. The HTTP monitoring implementation is stronger because it resolves and pins the destination while preserving Host and TLS server name.

## 16. Known bugs and limitations

- Live database integration is not installed or verified in the test suite.
- Automatic contact-form monitoring is incomplete.
- The frontend has no contact-form monitor UI.
- Mongoose model validation tests originally triggered a `validateSync()` deprecation; tests now use `validate()`.
- Frontend builds emit a bundle-size warning for JavaScript over 500 KB.
- The production CORS origin configuration must include the deployed frontend origin.
- MongoDB startup currently uses public DNS servers for MongoDB SRV lookups.

## 17. Features not implemented

- Scheduled contact-form monitoring
- Contact-form monitor history UI
- Notification preferences
- Down-alert deduplication at the database level for repeated alert types
- Dedicated isolated MongoDB test container or memory database
- Full live API authorization integration suite

## 18. Recommended next priorities

1. Add an isolated test MongoDB URI and live integration suite.
2. Add controller/API tests for JWT, memberships, cross-organization access, and archived resources.
3. Add local HTTP and TLS fixture tests for monitoring and SSL states.
4. Implement the contact-form scheduler only after defining retry and alert semantics.
5. Add database-level down/recovery alert deduplication if concurrent manual and scheduled checks can create duplicates.
6. Add frontend contact-form monitor screens and API calls if intended.
7. Split frontend chunks to resolve the build-size warning.
8. Add a global Express error handler for unexpected routing and server errors.

## 19. Local running instructions

1. Copy `backend/.env.example` to `backend/.env`.
2. Set environment variable names described above without replacing existing credentials.
3. Install dependencies:

```powershell
cd backend
npm install

cd ..\frontend
npm install
```

4. Start from the repository root:

```powershell
npm run dev
```

This starts the frontend and backend concurrently. Do not start against production MongoDB or SMTP credentials for testing.


## 20. Phase 1: Production foundation (2026-12-08)

Branch: `phase-1-production-foundation` (from `backup/leadleak-2026-11-26`).

### Backend

- Unknown `/api/*` routes return JSON 404 (`middleware/errorHandlers.js`).
- Global error handler: malformed JSON returns 400, oversized bodies return 413, other client errors keep their 4xx status with a generic message, and unexpected errors return a generic 500. Stack traces and internal messages are only logged on the server.
- `GET /api/health/ready` returns 200 when MongoDB is connected and 503 when it is not. `GET /api/health` is unchanged.
- Startup check (`config/env.js`): the server refuses to start when `MONGODB_URI` or `JWT_SECRET` is missing. It checks presence only.
- Graceful shutdown (`utils/gracefulShutdown.js`): on SIGTERM/SIGINT the server stops accepting connections, stops the scheduler, waits up to 20 s for a running monitoring cycle, closes MongoDB and exits. A 25 s timeout forces exit. Uncaught exceptions are logged and trigger a clean shutdown with exit code 1. Unhandled rejections are logged.
- `stopMonitoringScheduler()` was added to `services/monitoringScheduler.js`.
- Auth rate limits are unchanged in production (10 per route, 20 per `/api/auth`, per 15 minutes). The values live in `config/rateLimits.js`. `AUTH_RATE_LIMIT_MAX` overrides them **only** when `NODE_ENV=test`.

### Frontend

- Pages load on demand (React.lazy). The main bundle dropped from 588 KB to 413 KB and the build size warning is gone. The homepage stays in the main bundle.
- A styled 404 page (`pages/NotFound.jsx`).
- A crash recovery screen (`components/common/ErrorBoundary.jsx`), app-wide and inside the app shell (the sidebar stays usable). A page file that fails to load after a new deployment shows "A new version is available, reload".
- `/admin` shows the 404 page in production builds until the admin panel is built (Phase 5; now built, see section 24).
- The unused `pages/legacy/WebsitesLegacy.jsx` was removed (it remains in git history).

### Tests

- Backend: 52/52 passing, up from 28/30. The two previous failures were the rate limiter blocking the suite's own requests.
- New suites: `tests/unit/serverLifecycle.test.js`, `tests/integration/serverHardening.test.js` and `tests/security/authRateLimit.test.js`. The last one proves the 11th login attempt is blocked with the production limit.
- Browser QA: 33/33 checks (desktop and mobile) against an isolated in-memory backend. Screenshots are in `E:/LeadLeak-design-review/phase-1-production-foundation-final-2`.

### Deployment notes (not yet deployed)

- With pm2, set `kill_timeout` to at least 25000 ms. pm2's default of 1.6 s kills the process before graceful shutdown can finish. systemd's default stop timeout of 90 s is sufficient.
- Graceful shutdown was verified by unit tests. Real signal delivery cannot be exercised on Windows and should be checked once on the Linux VPS during the next planned deploy.
- Uptime monitors may use `/api/health/ready` to detect database outages.


## 21. Phase 2: Account essentials (2026-12-08)

Branch: `phase-2-account-essentials` (from `phase-1-production-foundation`).

### Backend

- **One-time links** (`utils/secureTokens.js`, `models/AuthToken.js`, `services/authTokenService.js`): 256-bit random tokens. Only their SHA-256 hash is stored. Each link works once and only the newest link per purpose works. Lifetimes: verification and email change 24 h, password reset 1 h, invitation 7 days. Expired records are removed by a TTL index.
- **Email delivery** (`services/emailService.js`): SMTP when configured (production unchanged). In development without SMTP, or with `EMAIL_DELIVERY=outbox`, emails are saved to `backend/.dev-outbox/` (git-ignored) and never sent. Under `NODE_ENV=test` they are kept in memory. Production without SMTP still fails as before.
- **Templates** (`services/accountEmailService.js`): verification, password reset, password-changed notice, email-change confirmation and notice, and invitation. Each has text and HTML versions, with all user values escaped. Links use `APP_URL`, falling back to the first `CLIENT_URL`.
- **Email verification**: new registrations store `emailVerified: false` and receive a link. Accounts created earlier have no value and count as verified, so no data migration is needed. Unconfirmed accounts cannot add websites or invite teammates (`requireVerifiedEmail`, 403 `EMAIL_NOT_VERIFIED`), and alert emails skip unconfirmed addresses.
- **Password reset**: `forgot-password` gives the same answer whether or not the account exists. A reset or password change sets `passwordChangedAt`. `protect` rejects any JWT issued before it, so all other sessions end.
- **Profile and account** (`controllers/accountController.js`, `/api/users/me...`): update name; change password (current password required, returns a fresh token); change email (password required, link sent to the new address, notice sent to the old one, cancellable); delete account. Deletion is a soft delete: it needs the password, is blocked while the user owns a workspace with other members, closes solo workspaces, ends memberships, anonymises the user and frees the email address.
- **Team** (`controllers/memberController.js`, `models/Invitation.js`): members, invitations (send, resend, revoke), accept, role change, remove, leave and transfer ownership.
  - Owner: everything.
  - Admin: invite and remove members only.
  - Member: view the team and leave.
  - The owner cannot be removed or demoted.
  - Only the invited address can accept an invitation, and accepting confirms that address.
- **Workspace deletion** now also revokes pending invitations (`services/workspaceService.js`, shared with account deletion).
- **Rate limits** (production values in `config/rateLimits.js`): account emails 5, link submissions and invitation lookups 30, password-checked actions 10, invitations 20, each per IP per 15 minutes.

New endpoints:

| Method | Path | Access |
|---|---|---|
| POST | `/api/auth/verify-email` | public (link) |
| POST | `/api/auth/resend-verification` | signed in |
| POST | `/api/auth/forgot-password` | public |
| POST | `/api/auth/reset-password` | public (link) |
| POST | `/api/auth/confirm-email-change` | public (link) |
| PATCH | `/api/users/me` | signed in |
| PATCH | `/api/users/me/password` | signed in |
| POST / DELETE | `/api/users/me/email` | signed in |
| DELETE | `/api/users/me` | signed in |
| GET | `/api/organizations/:id/members` | member |
| PATCH / DELETE | `/api/organizations/:id/members/:memberId` | owner / owner, admin |
| POST | `/api/organizations/:id/leave` | admin, member |
| POST | `/api/organizations/:id/transfer-ownership` | owner |
| GET / POST | `/api/organizations/:id/invitations` | owner, admin |
| POST | `/api/organizations/:id/invitations/:invitationId/resend` | owner, admin |
| DELETE | `/api/organizations/:id/invitations/:invitationId` | owner, admin |
| GET | `/api/invitations/:token` | public (link) |
| POST | `/api/invitations/:token/accept` | signed in as the invited address |

New environment variables (all optional): `APP_URL`, `EMAIL_DELIVERY`, `EMAIL_OUTBOX_DIR`.

### Frontend

- New pages: `/forgot-password`, `/reset-password`, `/verify-email`, `/confirm-email`, `/invite/:token` (public layout), and `/settings` and `/workspace` (app shell). The sidebar's Settings and Workspace items are now enabled, and the account menu links to Settings.
- Login has a "Forgot password?" link. Login and Register accept `?next=`, validated by `lib/safeRedirect.js` so only same-site paths are allowed, and `?email=` to pre-fill the address.
- Pages that receive a link remove the token from the address bar after reading it.
- Unconfirmed accounts see a banner with "Resend email".
- `lib/api.js` now ends the session on a 401 only if the rejected token is still the current one. Previously, a request still in flight during a password change could sign the user out of their new session.

### Tests

- Backend: 96/96 (52 existing + 44 new). New files: `tests/integration/accountFlows.test.js` (18), `tests/integration/teamFlows.test.js` (15), `tests/unit/accountUnits.test.js` (10), and a forgot-password limit test in `tests/security/authRateLimit.test.js`. The shared helper is `tests/helpers/testServer.js`.
- Browser QA against the isolated stack, with emails read from a local outbox:
  - signup, verification and reset: 17/17
  - settings: 12/12
  - team: 16/16
  - Phase 1 regression: 33/33
- Screenshots are in `E:/LeadLeak-design-review/phase-2-*`.

### Deployment notes (not yet deployed)

- No data migration is required. Existing users count as verified.
- Set `APP_URL` to the production frontend origin if it differs from the first `CLIENT_URL`.
- New registrations, resets and invitations send email through the existing SMTP account.
- Local development with SMTP configured in `.env` will send real emails. Set `EMAIL_DELIVERY=outbox` locally to avoid that.


## 22. Phase 3: Core product, contact-form automation and scale (2026-12-17)

Branch: `phase-3-core-product` (from `phase-2-account-essentials`).

### Contact-form testing (`services/contactFormBrowserService.js`)

- Real public forms are now tested (previously only the local fixture on port 4179). Playwright opens the page, picks the most likely contact form (search and login forms are ignored), fills it with clearly labelled test data, submits it and looks for confirmation.
- Detection, in order: the customer's own success text; Contact Form 7 status classes; Elementor, WPForms, Gravity Forms, Ninja Forms, HubSpot, Formidable and Fluent Forms messages; new "thank you / sent" wording; the submit request's HTTP status; a redirect after a successful POST; the form clearing itself.
- Results: `working`, `failed` (with `errorCode`, e.g. `SUBMIT_HTTP_ERROR`, `CF7_FAILED`, `NO_SUBMISSION`, `NO_CONFIRMATION`, `VALIDATION_BLOCKED`, `FORM_NOT_FOUND`, `PAGE_HTTP_ERROR`) or `blocked` (`CAPTCHA_DETECTED`, `FILE_UPLOAD_REQUIRED`). Blocked results never count as failures.
- Hidden honeypot fields are left empty. Customers can set custom test values per field and a custom success message.
- Security: every page, redirect and sub-request must resolve to public IPs; downloads and service workers are off; each test has an isolated browser context and a 90 s hard limit. Loopback is reachable only under `NODE_ENV=test` (and port 4179 under `development`, as before).
- Speed: one shared Chromium per process (`services/browserPool.js`), images/fonts/media are not downloaded, and the browser restarts every 200 tests.

### Confirmed state and alerts (`services/contactFormRunService.js`)

- A form is "not working" only after `FORM_FAILURE_CONFIRMATION_COUNT` (2) failures in a row. After a first failure the scheduler re-tests in `FORM_RETRY_MINUTES` (15) instead of waiting a full interval.
- New alert types `form_failed` and `form_recovered` (with `contactFormMonitor`). Emails include the contact page.
- Status transitions for forms **and websites** are conditional database updates, so two checks finishing together (two servers, or Test now during a scheduled run) can never send the same alert twice. The website check also no longer reads the previous history row (one query less per check).

### Scheduler (`services/jobRunner.js`, `services/monitoringScheduler.js`)

- Replaced the 5-minute cron loop that checked every website one after another. Each website/form now stores `nextCheckAt` and `checkLeaseUntil`; workers claim due items with one atomic update, keep up to `MONITOR_CONCURRENCY` (20) website checks and `FORM_CHECK_CONCURRENCY` (2) form tests in flight, and pull the next item as soon as a slot frees.
- Safe to run on several processes/servers at once (leases); a crashed worker's items are picked up again after the lease (2 min websites, 5 min forms).
- `SCHEDULER_ENABLED=false` makes `server.js` API-only; `npm run worker` (`worker.js`) runs only the scheduler.
- Websites keep their 5-minute interval (`checkIntervalMinutes`). Turning monitoring on schedules the first check immediately. Existing websites (no `nextCheckAt`) are due straight away; no migration is needed.
- Email retries run every minute.
- Benchmark (in-memory MongoDB, laptop): 20,000 due websites scheduled at ~676 claims/s using the partial index `scheduler_due_websites`. The real limit is the checks themselves: one worker with 20 parallel checks handles roughly 5,000-10,000 websites at a 5-minute interval; add workers beyond that.

### History retention (`config/retention.js`)

- `HISTORY_RETENTION_DAYS` (min 31) adds TTL indexes on `MonitoringCheck.checkedAt` and `ContactFormCheck.testedAt`. Off by default. **Enabling it on an existing database deletes older rows immediately.** Recommended before launch: 90.

### API

| Method | Path | Access |
|---|---|---|
| POST | `/api/contact-form-monitors` | owner, admin (verified email) |
| POST | `/api/contact-form-monitors/inspect` | owner, admin |
| GET | `/api/contact-form-monitors/organization/:orgId?website=` | member |
| GET | `/api/contact-form-monitors/:orgId/:monitorId` | member |
| PATCH | `/api/contact-form-monitors/:orgId/:monitorId` | owner, admin |
| DELETE | `/api/contact-form-monitors/:orgId/:monitorId` | owner, admin |
| GET | `/api/contact-form-monitors/:orgId/:monitorId/history` | member |
| POST | `/api/contact-form-monitors/:orgId/:monitorId/test` | owner, admin |
| GET / PATCH | `/api/organizations/:orgId/notifications` | member (own preferences) |

- Test now returns 202 and runs in the background (a browser test can exceed proxy timeouts); `manualTestStartedAt` is set while it runs and only one manual test per form runs at a time. `?wait=true` waits for the result.
- Inspect and Test now are limited to 30 per user per 15 minutes; when the browser queue is full the API answers 503 `BUSY`.
- Creating, editing, deleting and testing forms now require owner or admin (previously any member). Members can view.
- Max 20 forms per website (`MAX_FORMS_PER_WEBSITE`). `www.` is ignored when matching the form page to the website.
- Alert filters accept the new types and the `skipped` delivery status.

### Notification preferences

- `Membership.notifications` (`websiteDown`, `websiteRecovered`, `sslExpiring`, `formFailed`, `formRecovered`), missing = on. Alert emails go only to members who want that type; when every member opted out the alert is stored with status `skipped`.

### Other backend changes

- `config/loadEnv.js` is the first import of `server.js`/`worker.js`, so `.env` is loaded before other modules read it. Previously `FAILURE_CONFIRMATION_COUNT` was read before `.env` was loaded and always used its default (2).
- Graceful shutdown also closes the shared browser.
- New index: `Membership {organization, status}`.

### Frontend

- Website details: new **Contact forms** panel (add with "Find forms", Test now with live progress, automatic switch, interval, history, edit, delete; view-only for members).
- New **Form Monitoring** page (`/forms`, sidebar item enabled): all forms in the workspace, failing first.
- Settings: new **Notifications** tab.
- Alerts page, notification bell and dashboard show the new alert types.

### Tests

- Backend: 136 passing (96 existing + 40 new): `tests/integration/formBrowser.test.js` (14 browser scenarios against `tests/helpers/formFixtures.js`), `tests/integration/contactFormFlows.test.js` (18: API, permissions, alerts, preferences, scheduler leases, website alert de-duplication), `tests/unit/phase3Units.test.js` (8).
- Each test file now uses its own uniquely named in-memory database (one full run of four showed cross-file failures before this change).
- Browser QA against the isolated stack (in-memory MongoDB, ports 5055/5199): 19/19. Screenshots: `E:/LeadLeak-design-review/phase-3-contact-forms-r7`.

### Deployment notes (not yet deployed)

- The VPS needs Chromium for Playwright: `npx playwright install --with-deps chromium` in `backend/`. Each parallel form test uses ~150 MB RAM; keep `FORM_CHECK_CONCURRENCY=1` on a 1 GB server.
- Set `NODE_ENV=production` on the VPS (never `test`).
- Choose `HISTORY_RETENTION_DAYS` before launch (see warning above).
- Mongoose builds the new indexes on startup (`autoIndex`); on a large database build them first during a quiet period.
- Each form test sends one real message to the customer's inbox. The UI explains this; once a day is the default.
- Limitation: forms inside iframes (e.g. some embedded third-party widgets) are not tested yet.


## 23. Phase 4: Billing (2026-12-17)

Branch: `phase-4-billing` (from `phase-3-core-product`).

### Plans (`config/plans.js`)

| Plan | Card (Stripe) | Bank / EasyPaisa | Websites | Contact forms |
|---|---|---|---|---|
| Starter | $5 / month | Rs 1,500 / month | 1 | no |
| Pro | $15 / month | Rs 4,500 / month | 5 | yes |
| Agency | $39 / month | Rs 11,000 / month | 20 | yes |

- PKR prices can be changed with `PRICE_PKR_*`; USD prices live in Stripe (`STRIPE_PRICE_*` hold the Price IDs).
- Every workspace gets a **14-day Pro trial**. The subscription record is created the first time a workspace's billing is read, so existing workspaces also get a fresh trial at launch; no migration.
- After a paid period ends there is a **3-day grace period**, then monitoring pauses. Nothing is deleted.

### Enforcement (`services/billingService.js`)

- Adding a website: blocked over the plan's limit (402 `PLAN_LIMIT`) or without an active plan (402 `SUBSCRIPTION_INACTIVE`). Checked before any URL lookup.
- Turning monitoring on, Check now, adding/enabling/testing contact forms: the website must be covered by the plan (the oldest N websites); forms need Pro or Agency.
- Scheduler: websites and forms that are not covered are skipped (re-checked every 15/60 minutes). Entitlements are cached per workspace for 60 s, so this adds almost no database load. After a downgrade the newest extra websites stop being checked; nothing is deleted.

### Bank transfer and EasyPaisa (`services/manualPaymentService.js`)

- Methods appear only when their account details are configured (`BANK_*`, `EASYPAISA_*`).
- The customer chooses plan and 1/3/6/12 months; the amount is calculated on the server. They submit the transaction ID (unique per method unless rejected; max 3 pending per workspace). Staff are emailed.
- LeadLeak staff (`PLATFORM_ADMIN_EMAILS`, verified address) review at `/admin/payments` (sidebar "Payment review"). The approval claim is atomic, so a payment can only be approved once.
- Approval: the paid months start after any remaining trial and after the current period when renewing the same plan; a different plan applies immediately. The customer is emailed (approved / not confirmed, with the staff note).
- Not possible while an active card subscription exists (409 `STRIPE_ACTIVE`).

### Stripe (`services/stripeService.js`, Stripe SDK 23.2.0, API 2026-11-18)

- `POST /api/billing/:orgId/stripe/checkout` creates (once) a Stripe customer and a subscription Checkout session; `POST .../stripe/portal` opens the Customer Portal (change card or plan, cancel).
- Webhook: `POST /api/billing/stripe/webhook`, mounted **before** the JSON parser (raw body), signature-verified with `STRIPE_WEBHOOK_SECRET`. Events are stored (`StripeEvent`, 30-day TTL) so each is processed once; a failed event is un-stored and returns 500 so Stripe retries.
- Handled: `checkout.session.completed`, `customer.subscription.created|updated|deleted`, `invoice.paid`, `invoice.payment_failed`. The subscription is re-read from Stripe on every event (safe against out-of-order delivery). Period end is read from the subscription item (new API) with a fallback to the old field.
- Card failure: status `past_due`, access continues through the grace period, owners/admins are emailed.

### Reminders (`services/billingReminderService.js`)

Hourly from the scheduler: trial ending (3 days, ended) and manual renewal (7 days, 3 days, expired). Each reminder is recorded on the subscription before sending, so it goes out once even with several workers.

### API

| Method | Path | Access |
|---|---|---|
| GET | `/api/billing/:orgId` | member |
| POST | `/api/billing/:orgId/stripe/checkout` | owner, admin |
| POST | `/api/billing/:orgId/stripe/portal` | owner, admin |
| POST | `/api/billing/:orgId/manual-payments` | owner, admin |
| POST | `/api/billing/stripe/webhook` | Stripe (signature) |
| GET | `/api/billing/admin/payments?status=` | LeadLeak staff (404 for others) |
| POST | `/api/billing/admin/payments/:id/approve` / `reject` | LeadLeak staff |

`GET /api/users/me` now includes `isPlatformAdmin`.

### Frontend

- `/billing`: current plan, trial/renewal status, website usage, plan cards (USD and PKR), Pay by card / Bank transfer / EasyPaisa, payment modal with account details and copy buttons, payment history with Stripe invoice links. Members see it read-only.
- `/admin/payments`: staff review queue (waiting / approved / rejected) with approve/reject and a note.
- A banner in the app shell when the trial ends within 3 days, a renewal is overdue, a card failed, or monitoring is paused.
- Homepage FAQ updated (trial, payment methods, form tests).

### Tests

- Backend: 148 passing (136 + 12 in `tests/integration/billingFlows.test.js`: trial, limits, inactive plans, Starter coverage, grace/past-due/cancel rules, manual submit/approve/extend/reject, validation, Stripe checkout, signed webhooks incl. forged signature and duplicates, invoices, failed card, reminders). Stripe is a fake client; webhook signatures use the real Stripe library offline.
- Browser QA (isolated stack, fake Stripe): 20/20. Screenshots: `E:/LeadLeak-design-review/phase-4-billing-r2`.

### Before going live

1. Stripe dashboard: create the product with three monthly USD prices, put their IDs in `STRIPE_PRICE_*`; add the webhook endpoint `https://<api-domain>/api/billing/stripe/webhook` with the five events above; enable the Customer Portal (plan switching between the three prices, cancellation). Test end to end with test keys first, then switch to live keys.
2. Fill in the bank and EasyPaisa details and `PLATFORM_ADMIN_EMAILS`. (Since Phase 5 staff work in `/admin` and need no workspace.)
3. Stripe availability depends on where the business is registered; Stripe does not onboard Pakistan-registered businesses directly.
4. EasyPaisa is manual (transaction ID). Automatic EasyPaisa needs a merchant account and its API; it can be added later.


## 24. Phase 5: Platform admin panel (2026-12-18)

Branch: `phase-5-admin-ops` (from `phase-4-billing`).

LeadLeak staff (emails in `PLATFORM_ADMIN_EMAILS`, address confirmed) get a separate admin panel at `/admin` with its own layout. They land there after login and can open the normal app with "Back to app". Everyone else gets the normal 404 page in the browser and a 404 from every `/api/admin` route, so the panel is not advertised. Customers register, sign in and work exactly as before.

### What the admin can do

- **Overview:** users (today, this week, suspended, unconfirmed), active/suspended workspaces, paying workspaces by plan, trials, revenue this month vs last month (PKR, plus USD by card), estimated monthly revenue, 30-day sign-up chart, websites down, failing forms, newest users, recent admin actions, and a callout when payments wait for review.
- **Users:** search (name, email, ID), filter (active, unconfirmed, suspended, deleted), 25 per page. User page: workspaces with role and plan, payments, admin history. Actions: **suspend** (reason required; signed out at once and login blocked with a clear message), **lift suspension**, **confirm email**, **send password reset link**. Admins cannot suspend themselves or another platform admin.
- **Workspaces:** search, filter by status and by plan state (on trial, paying, no active plan). Workspace page: owner, members, websites and forms with status, plan, payments, admin history. Actions: **suspend** (monitoring and alerts stop, nothing new can be added, members still sign in and see a banner; the plan is kept), **lift suspension**, **extend trial** (3–30 days), **give plan** (Starter/Pro/Agency for 7 days–12 months, reason required). Card (Stripe) subscriptions are left to the Stripe dashboard.
- **Payments:** review queue for bank transfer / EasyPaisa (oldest first) plus every payment; filters by status and method; search by transaction ID; approve/reject with a note to the customer. The sidebar shows how many are waiting.
- **Monitoring:** whether checks are on time (items more than 10 minutes overdue mean the worker is stopped or overloaded), checks in the last hour, websites down and forms failing now (with their workspace), failed alert emails, and the API server's database, uptime, memory and configured integrations.
- **Audit log:** every admin action with who, when, what, details and reason. Entries cannot be edited or deleted. User and workspace pages show their own history.

### Backend

- `routes/adminRoutes.js` (`/api/admin`, `protect` + `requirePlatformAdmin`, 900 requests per admin per 15 min), `controllers/adminController.js`, `services/adminService.js`, `utils/adminValidation.js`, `models/AdminAuditLog.js`.
- `User`: `suspendedAt`, `suspendedReason`, `suspendedBy`, `lastLoginAt` (set on login). A suspended user also has `isActive=false`, so every existing check blocks them; `protect` and login answer with `code: "ACCOUNT_SUSPENDED"`.
- `Organization`: `suspendedAt`, `suspendedReason`, `suspendedBy`. A suspended workspace is skipped by the scheduler and contact-form runs; `getAccess` reports `state: "suspended"`, so adding websites/forms and turning monitoring on are refused with a clear message. Caches are cleared in the process that made the change; other processes notice within a minute.
- New indexes: `users.createdAt`, `organizations.createdAt` and `owner`, partial indexes for down websites and failing forms, audit log indexes. Lists are paginated and per-row details are loaded only for the visible page. Hourly check counts use the `_id` index, so they stay cheap on large collections. Searching names/emails scans the users collection, which stays fast up to around a million accounts; beyond that, add a search index.
- `/api/billing/admin/payments/:id/approve|reject` still work and now go through the admin service, so they are audited too.
- Login now includes `isPlatformAdmin` in its user object.

| Method | Path |
|---|---|
| GET | `/api/admin/overview` |
| GET | `/api/admin/users?q=&status=&page=&limit=` |
| GET | `/api/admin/users/:id` |
| POST | `/api/admin/users/:id/suspend` `{ reason }` · `/unsuspend` · `/verify-email` · `/password-reset` |
| GET | `/api/admin/workspaces?q=&status=&billing=&page=` |
| GET | `/api/admin/workspaces/:id` |
| POST | `/api/admin/workspaces/:id/suspend` `{ reason }` · `/unsuspend` · `/extend-trial` `{ days }` · `/grant-plan` `{ plan, months or days, reason }` |
| GET | `/api/admin/payments?status=&method=&q=&page=` |
| POST | `/api/admin/payments/:id/approve` · `/reject` `{ note }` |
| GET | `/api/admin/monitoring` |
| GET | `/api/admin/audit?action=&targetId=&page=` |

### Frontend

- `components/admin/`: `AdminShell` (layout, admin check, pending-payment badge), `ActionDialog` (one dialog for every action: reason, errors, toast), `AuditList`, `adminUi.jsx` (search, filter chips, pagination, tables, status pills), `adminMeta.js` (data hook, URL filters, labels), `admin.css`.
- `pages/admin/`: Overview, Users, UserDetail, Workspaces, WorkspaceDetail, Payments, Monitoring, Audit. Filters are kept in the URL. All pages are loaded on demand.
- The customer sidebar shows "Admin panel" to platform admins only (replaces "Payment review"). The old `/admin/payments` page and the `AdminLogin` placeholder were removed.
- A suspended user who is signed out is told why on the login page; members of a suspended workspace see a banner and the Billing page shows "Suspended".

### Tests

- Backend: 159 passing (148 + 11 in `tests/integration/adminFlows.test.js`: access rules, overview figures, user search/filters/pagination, suspend/unsuspend with login blocked, self/admin protection, confirm email, reset email, workspace filters, workspace suspension effects on scheduler/billing/website creation, trial extension and plan grants, Stripe guard, payment review and audit entries, monitoring health).
- Browser QA on the isolated stack: 19/20 checks pass. The one flagged item is the expected 403 that the browser logs when a suspended account tries to sign in. Screenshots: `E:/LeadLeak-design-review/phase-5-admin-final`.

### Not included

- "Sign in as a user" (impersonation). This was left out on purpose; it can be added later with an audit entry.
- Editing user profiles or deleting accounts/workspaces from the panel. Users still do this themselves.
- Showing every worker process's health. The Monitoring page reports what the database shows (overdue items), which covers stopped workers.


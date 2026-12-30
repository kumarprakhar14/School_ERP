# Notifications, Integrations, Media, and Error Reporting

Use this reference when auditing the notification engine, outbox, Inngest, Resend/Svix webhooks, Web Push, Cloudinary uploads, generated documents, cron jobs, or the n8n/Gemini error-reporting pipeline. Baseline: commit `0beff4e` (2026-12-28). Re-verify all file paths, event keys, and behaviors at HEAD; new events/adapters are expected and must be added to this file.

## Contents

1. [System map](#1-system-map)
2. [Notification event catalogue (47 events)](#2-notification-event-catalogue-47-events)
3. [Outbox and Inngest pipeline](#3-outbox-and-inngest-pipeline)
4. [Audience resolution and tenant isolation](#4-audience-resolution-and-tenant-isolation)
5. [Policy evaluator and delivery channels](#5-policy-evaluator-and-delivery-channels)
6. [Resend and Svix webhook](#6-resend-and-svix-webhook)
7. [Templates and message safety](#7-templates-and-message-safety)
8. [Web Push and SSRF](#8-web-push-and-ssrf)
9. [Cloudinary and file uploads](#9-cloudinary-and-file-uploads)
10. [CSV, PDF, and print document safety](#10-csv-pdf-and-print-document-safety)
11. [Error reporting and n8n/Gemini](#11-error-reporting-and-n8ngemini)
12. [Cron jobs](#12-cron-jobs)
13. [Test matrix and maintenance](#13-test-matrix-and-maintenance)

## 1. System map

```text
Domain controller/service
  └─ emits event (notificationService / outbox insert in same DB tx)
        NotificationOutbox row (schoolId, eventType, payload, idempotencyKey, status PENDING)
          └─ outbox/publisher.js  (BACKEND loop, claims via FOR UPDATE SKIP LOCKED, lease/backoff)
                └─ Inngest event send (inngest client, cloud mode by default)
                      └─ inngest functions -> consumer.js / dispatcher.js
                            ├─ audienceResolver.js (SQL queries, school-scoped)
                            ├─ policyEvaluator.js (channel gates, kill switches, per-school config)
                            ├─ inAppAdapter -> NotificationLog + UserNotification (single log per event)
                            ├─ emailAdapter  -> Resend (if user.email present) + NotificationDelivery/Attempt
                            ├─ webPushAdapter -> web-push (VAPID) to PushSubscription endpoints
                            └─ whatsappAdapter (policy stub, channelWhatsappEnabled false)
        Delivery receipts/events:
          POST /api/webhooks/resend (Svix signature, raw body) -> resendWebhook.js updates delivery state
```

Key files at baseline: `backend/src/notifications/{eventRegistry.js, notificationService.js?, audienceResolver.js, policyEvaluator.js, dispatcher.js, consumer.js, deliveryRepository.js, inngest.js, index.js, formatters.js, types.js, errors.js}`, `channels/` (in-app, email, web-push, whatsapp), `outbox/{repository.js,publisher.js}`, `templates/`, `webhooks/resendWebhook.js` (verify exact names under `backend/src/notifications/` and `backend/src/routes/webhook.routes.js` or similar). `backend/src/workflows/Error_Reporting_System.json` is the n8n export.

## 2. Notification event catalogue (47 events)

Verified keys in `backend/src/notifications/eventRegistry.js` at `0beff4e` (count them with `rg -c "new EventDefinition" backend/src/notifications/eventRegistry.js`; update this table whenever events change):

| Group | Event keys |
|---|---|
| Notices | `NOTICE_CREATED`, `NOTICE_UPDATED`, `NOTICE_DELETED` |
| Assignments | `ASSIGNMENT_CREATED`, `ASSIGNMENT_SUBMITTED` |
| Fees | `FEE_INVOICE_CREATED`, `FEE_INVOICE_UPDATED`, `FEE_INVOICE_DELETED`, `FEE_PAYMENT_RECORDED`, `FEE_PAYMENT_UPDATED`, `FEE_PAYMENT_DELETED`, `FEE_UPI_PAYMENT_SUBMITTED`, `FEE_PAYMENT_VERIFIED` |
| Identity & access | `USER_CREATED`, `PASSWORD_CHANGED`, `USER_DISABLED`, `USER_ENABLED`, `USER_ARCHIVED`, `USER_RESTORED`, `USER_DELETED`, `ROLE_CHANGED`, `PRIMARY_TRANSFERRED` |
| School & subscription | `SCHOOL_CREATED`, `SCHOOL_DISABLED`, `SCHOOL_ENABLED`, `SCHOOL_ARCHIVED`, `SCHOOL_RESTORED`, `SUBSCRIPTION_ACTIVATED`, `SUBSCRIPTION_FAILED` |
| Bugs | `BUG_REPORTED`, `BUG_STATUS_CHANGED` |
| Attendance | `ATTENDANCE_MARKED`, `ATTENDANCE_LOCKED`, `ATTENDANCE_UNLOCKED`, `ATTENDANCE_SAVED` |
| Academic structure | `CLASS_CREATED`, `SECTION_CREATED`, `SECTION_DELETED`, `SUBJECT_CREATED`, `SUBJECT_ARCHIVED` |
| Timetable | `TIMETABLE_ENTRY_CREATED`, `TIMETABLE_ENTRY_UPDATED`, `TIMETABLE_ENTRY_DELETED` |
| Academic calendar | `ACADEMIC_CALENDAR_OVERRIDE_CREATED`, `ACADEMIC_CALENDAR_OVERRIDE_UPDATED`, `ACADEMIC_CALENDAR_OVERRIDE_DELETED` |
| Reports / scheduled | `WEEKLY_RETROSPECTIVE_REPORT` (workflow reportedly unwired), `ATTENDANCE_AUTO_SAVED` (emitted by cron? baseline reported unwired — verify whether it exists as an event definition; if absent, treat cron's reference as dead code/omission) |

For each event definition capture: `key`, `category`, `audience` type/resolver, `channels` (`in_app`, `email`, `whatsapp`), `gate`/policy gate, `idempotencyKey` expression, template IDs, `module`/feature dependency, and whether any emitter actually calls it. At baseline 47 keys exist; some workflows are unwired (`NotificationConfig` admin CRUD, import-completion, retrospective/reconciliation). Dead events or emitters referencing undefined keys are release blockers for notification QA (tests: `eventRegistry.test.js`).

**Per-event audit questions**:
- Who is the audience and how is it resolved? Does the resolver scope by `schoolId` (or platform role with `schoolId = null`) and exclude archived/disabled users as intended?
- Can the triggering actor inject recipient IDs, school IDs, or template variables via payload/metadata?
- Idempotency key: is it stable per logical event and unique per occurrence? Creation events can use entity ID; repeatable lifecycle events (e.g., attendance mark, payment updates) must include a varying sequence/version or they will collide and suppress legitimate later notifications. Baseline reportedly uses raw `String(date)` in attendance keys — verify uniqueness per day/event and whether re-marking the same day should notify.
- Which channel policy gates apply, and do `isWhatsAppEntitled`, `channelWhatsappEnabled`, `PLATFORM_KILL_SWITCHES` behave correctly?
- Does the payload contain PII beyond what each channel needs? Email/push payloads can traverse third parties (Resend, browser push services, Google) — minimize names/amounts/IDs.

## 3. Outbox and Inngest pipeline

### 3.1 Transactional outbox

- Verify event emission writes `NotificationOutbox` in the same transaction as the domain change where consistency matters (payment verification, user create/delete). Find where notification emission is called after/before commit.
- `outbox/repository.js` uses raw SQL (`$queryRawUnsafe`?) for claim: confirm all SQL fragments are static allowlisted and only values (limit, lease interval) are bound parameters. Claim query should use `FOR UPDATE SKIP LOCKED` with `status = 'PENDING'` and `nextAttemptAt <= now()`; verify two publisher instances/loops don't claim same row (integration test with two concurrent claim calls on local DB).
- Claim sets status `CLAIMED` with lease; on success -> `PUBLISHED`; on failure -> `FAILED` with `nextAttemptAt` backoff, eventually `PERMANENTLY_FAILED`.
- **Baseline crash gap** (`outbox/publisher.js` ~116-123): if process crashes or error occurs between `markOutboxFailed` and `scheduleOutboxRetry`, row can stay `FAILED` with `nextAttemptAt = NULL` and never be retried. Test by fault injection in unit/integration (mock repository throwing on second call) and verify; remediation: single atomic UPDATE or claim query reclaiming stuck `FAILED` with expired lease.
- Stuck `CLAIMED` rows after crash: verify lease expiry/reclaim logic exists; if not, rows stuck forever.
- `outbox.test.js` exists — read it to see what is covered; extend real-DB tests.

### 3.2 Inngest

- `backend/src/notifications/inngest.js`: client id, `isDev`/`INNGEST_DEV` handling. Baseline defaults to cloud mode; with missing/invalid `INNGEST_SIGNING_KEY` cloud mode fails closed. Verify `INNGEST_DEV` must **not** be `true` in staging/production (dev mode disables signature verification — anyone could invoke functions). Check `app.js` mounts `serve` at `/api/inngest` **before** global limiter, after JSON parser.
- Test unsigned and bad-signature requests to `/api/inngest` in local non-dev config -> 401/403; in dev mode, note risk and confirm env. There is no rate limiter on this endpoint; signature verification is the control.
- Verify function definitions validate event payloads (Zod or manual), handle unknown events safely, are idempotent (Inngest may retry steps), and do not log tokens/PII.
- If `INNGEST_EVENT_KEY`/signing key absent locally, use Inngest dev server only on localhost; never point staging at dev mode. Document mock/sinkhole strategy.
- Unwired workflows: import completion, weekly retrospective, reconciliation — check whether registered functions exist; if not, mark feature status/drift in docs.

## 4. Audience resolution and tenant isolation

Targets: `backend/src/notifications/audienceResolver.js`, `dispatcher.js`, `deliveryRepository.js`.

- `audienceResolver.js` resolves roles (e.g., school admins, platform admins, teachers of section, student, specific user) via DB queries with metadata interpolation `${entity.id}`, `${metadata.x}` at baseline. Verify every interpolation is from validated internal payload, not raw client input. Cross-tenant risk if a payload's `schoolId` can be spoofed or if resolver omits `schoolId` filters.
- High-risk events:
  - `BUG_REPORTED`, `BUG_STATUS_CHANGED`: reporter's school `schoolId ?? null`; super admins platform-wide. Ensure the reporter's school admins don't learn other schools' bugs and that `schoolId = null` recipients are platform admins only.
  - `SCHOOL_*`, `SUBSCRIPTION_*`: platform admins and/or school admins of that school only.
  - `USER_DELETED`: audience `schoolAdminsOrPlatform` — ensure deleted user's school admins only, and copy is correct (see §7).
  - `ATTENDANCE_*`, `FEE_*`, `NOTICE_*`: section/student/parent scoping; verify students only get their own, teachers only assigned sections (baseline resolver may not check `TeacherAssignment`).
- `UserNotification` and `NotificationLog` writes: verify each resolves recipients within `schoolId` and never sends one school's fee/student data to another school's admin with same role.
- Test with synthetic School A/School B events: emit an event for School B metadata while resolving audiences as School A context; verify only School B recipients exist. Check `deliveryRepository` queries scope by `schoolId`/`recipientUserId`.
- `NotificationDelivery.recipientUserId`, `NotificationDeliveryAttempt.deliveryId` have no DB FKs at baseline — orphan rows possible; see `database-and-tenancy.md`.

## 5. Policy evaluator and delivery channels

Targets: `backend/src/notifications/policyEvaluator.js`, `channels/*`, `backend/prisma/schema.prisma` (`NotificationConfig`, `NotificationDelivery`, etc.).

Baseline observations to verify:

1. **`NotificationConfig` unwired**: model exists, but no admin CRUD API/UI at baseline. Check whether defaults are used (hardcoded) and whether read/write mismatch exists.
2. **`isWhatsAppEntitled` missing date checks**: `EventDefinition`/policy date windows (e.g., subscription validity) reportedly not checked in WhatsApp entitlement; WhatsApp adapter is policy stub (`channelWhatsappEnabled: false` by default) so impact is latent unless flag enabled. Verify default false in code and seed; test toggling in local to see if policy allows without active subscription.
3. **Module-load `PLATFORM_KILL_SWITCHES`**: read once at import time, so env/config changes require restart; more importantly verify no cross-tenant/global kill switch bypass. Check what env vars exist by name only (e.g., `NOTIFICATION_KILL_SWITCH` etc. in `env.js`/code).
4. **`event.gate` vs `eventDef.gate`**: dispatcher reportedly trusts caller-supplied `event.gate` instead of registry definition; if external callers can supply events with a permissive gate, policy could be bypassed. Verify code; if so, report as Medium (internal only unless Inngest/event injection can reach dispatcher).
5. **Email channel**: `emailAdapter` marks delivery `SKIPPED` when `user.email` is null while still delivering in-app; verify no crash and correct status. Verify from-address/domain, Reply-To, unsubscribe not needed for transactional. Ensure Resend API key only server-side.
6. **In-app channel**: single `NotificationLog` shared across channels per event; `UserNotification` per user unread state; `GET /api/notifications` pagination, `PUT /api/notifications/read` only own IDs (see API matrix). Verify duplicate in-app notifications on Inngest retries prevented by idempotency/dedup.
7. **Web Push channel**: see §8.
8. **WhatsApp**: schema/policy stub only; do not send real messages; verify flag default false and no live provider call.

## 6. Resend and Svix webhook

Targets: `backend/src/notifications/webhooks/resendWebhook.js` (verify path), `backend/src/app.js` raw route, `backend/src/config/env.js` variable names.

- **Route placement**: `POST /api/webhooks/resend` registered before `express.json()` with `express.raw({ type: '*/*' })`; body is Buffer; signature verified via Svix (`verifyResendWebhook`) using `RESEND_WEBHOOK_SECRET`. Empty secret -> fail closed (400 `Invalid webhook`). No rate limiter — verify signature verification happens before JSON parse/DB work and malformed requests are cheap.
- **Signature tests** (local, using test secret in local env; never real secret):
  - valid Svix-signed synthetic payload -> 200 and expected delivery state update;
  - missing `svix-id`/`svix-timestamp`/`svix-signature`, invalid signature, tampered body -> 400;
  - stale timestamp (old `svix-timestamp`) -> reject (replay window);
  - replay of same valid event -> idempotent (no state regression/duplicate attempts);
  - wrong content-type (JSON sent as parsed object?) — since raw route is before json, all content types hit raw; JSON.parse failure -> 400.
- **State transitions** (`email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`, `email.opened`, `email.clicked`, `email.failed`):
  - Baseline defect candidate: `resendWebhook.js` (~99-102) may regress `FAILED`/`SUPPRESSED` delivery back to `SENDING` on delayed `email.sent` event; and `email.opened`/`email.clicked` may overwrite `'delivered'` status. Test by sending synthetic signed events out of order: delivered -> delayed sent -> opened -> failed -> sent; assert state monotonicity (terminal states not regressed) and timestamps recorded per event.
  - Verify lookup by provider message ID is scoped correctly and unknown IDs return 200 (to stop retries) without side effects.
  - Delivery attempts log must not store full email body/PII beyond needed metadata; inspect `NotificationDeliveryAttempt`.
- Ensure webhook handler catches errors and does not leak stack/SQL in response.

## 7. Templates and message safety

Targets: `backend/src/notifications/templates/*`, `formatters.js`.

- **`USER_DELETED` copy**: baseline email template reportedly tells admins "Your account has been deleted" (wrong recipient/copy; should say a user was deleted). Verify template and rendered output for a synthetic deleted user; Low functional/reputational.
- **Email subject CRLF/header injection**: subject built from user/school names; verify CRLF (`\r\n`) stripping/sanitization on all interpolations into subject. Test synthetic user/school name containing CRLF and newline (if DB allows) through rendered template.
- **`buttonHtml` scheme check**: CTA URL built from config/app URLs; verify only `https:` (and expected app scheme) allowed, not from user input. Check HTML escaping in `renderEmailMessage`: all interpolated names/remarks/amounts escaped (`& < > " '`) to prevent HTML injection into emails. Test with synthetic names containing `<script>`, quotes, `</a>`.
- **PII minimization**: templates should include only necessary details (name, class, amount, due date, invoice number); avoid full student phone/address/other students' data. Push notification text visible on lock screen.
- **In-app notification content**: rendered as plain text in web/mobile; check no HTML injection (React escapes by default unless dangerouslySetInnerHTML).
- **Test rendering**: `templates.test.js` exists — review coverage; add CRLF/escaping tests.

## 8. Web Push and SSRF

Targets: `backend/src/controllers/pushNotificationController.js` (or in `notificationController`), `backend/src/services/notificationService.js`, `backend/src/validators/pushNotificationSchemas.js`, `backend/prisma/schema.prisma` (`PushSubscription`), `frontend/src/lib/pushNotification.js`, `frontend/public/serviceWorker.js`.

### 8.1 Subscription endpoints

- `POST /api/push/subscribe` (auth + school validity): body includes endpoint + keys (`p256dh`, `auth`). Zod schema (`pushNotificationSchemas.js`) validates presence/format.
- Ownership: subscribing same endpoint already owned by another user reportedly returns 403 that reveals existence (oracle). Test with synthetic User A and User B subscribing same synthetic endpoint; record status/code; recommend upsert/reassignment policy or generic response without revealing owner identity (existence of endpoint alone is low risk if endpoint secret is unguessable capability, but 403 code distinction is an oracle).
- `POST /api/push/status` and `/unsubscribe` must scope by `req.user.userId` and school; test User A with User B endpoint -> no modification/leak. School B user ID in body ignored.
- No dedicated rate limiter at baseline; test with global limiter only.
- `POST /api/push/device-tokens` is **not mounted** (BCR-001); shared/mobile may call dead wrappers — see frontend reference.

### 8.2 SSRF validation (baseline gaps)

- Endpoint URL validation (`pushNotificationSchemas.js` / `notificationService.js`) must accept only `https:` on port 443, no credentials in URL, host not IP-literal or resolves to public IP; reject localhost, loopback, private (10/8, 172.16/12, 192.168/16), link-local (169.254/16, fe80::/10), unique-local (fc00::/7), multicast, unspecified, reserved, and cloud metadata (169.254.169.254).
- **IPv6/IPv4 bypass candidates to test** (local unit tests of validator, not against third parties):
  - expanded IPv6 loopback `0:0:0:0:0:0:0:1`, `0:0:0:0:0:ffff:127.0.0.1`;
  - IPv4-mapped IPv6, NAT64 `64:ff9b::127.0.0.1`, 6to4 `2002:7f00:1::`, Teredo `2001:0000:...`;
  - trailing dot `localhost.`, `localtest.me` / wildcard DNS services (do not actually resolve external wildcard services if that triggers external requests; use local DNS mock or static check);
  - decimal (`2130706433`), octal, hex IPv4, short forms (`127.1`), URL parser confusion (`https://evil@127.0.0.1`, backslashes, percent-encoded host);
  - non-443 ports;
  - DNS names resolving to private IPs (use local resolver mock/unit test; do not publish real rebind domain against prod).
- **DNS-rebinding TOCTOU**: `_sendToSubscriptions` reportedly does not re-resolve/pin IP at send time; validation at subscribe time resolves DNS once, attacker changes DNS to 127.0.0.1/internal before push send. Demonstrate locally by unit-testing send-time code path with a mocked `dns.lookup` returning public IP on first call and private IP on second, or inspect code to prove no re-check. Report as High (SSRF to internal network from backend) if confirmed.
- Push error logging (`_sendToSubscriptions` ~306) reportedly logs full endpoint (capability URL, contains secret token from push service). Verify logs; recommend redacting host/token. Low/Medium info exposure in logs.
- VAPID keys only via env; mobile `web-push` delivery to browser push services (FCM/Mozilla/Apple) is expected; do not classify external push delivery as SSRF if endpoint validated strictly.
- Test controlled invalid/VAPID-mismatch endpoint locally with mocked `web-push` send; never send real bulk notifications.

## 9. Cloudinary and file uploads

Targets: `backend/src/utils/cloudinary.js`, `backend/src/middlewares/upload*` (if separate), controllers using `uploadImage`/`uploadDocument`, `cleanupUploadedFiles` in `app.js` error handler.

At baseline:
- `uploadImage`: 5MB, JPEG/PNG/WEBP, `resource_type: 'image'` — school logos (`PUT /api/schools/settings`), user avatars (`PUT /api/users/:userId`), bug screenshots (`POST /api/bugs` up to 3), UPI payment screenshots (`POST /api/fees/upi/:invoiceId/submit`).
- `uploadDocument`: 10MB, JPEG/PNG/WEBP/PDF/DOC/DOCX, `resource_type: 'auto'` — assignment attachments (`POST /api/assignments`) and student submissions (`POST /api/assignments/:assignmentId/submit`).
- `fileFilter` uses client-supplied `file.mimetype` only; Cloudinary `allowed_formats` may be configured — verify.
- `cleanupUploadedFiles` reportedly omits `resource_type` when destroying (Cloudinary destroy needs resource_type for raw/PDF), leaving orphaned PDF/DOC/DOCX on error.
- Public `school_erp` folder URLs: no signed/authenticated delivery for UPI screenshots (bank/UPI metadata) or student homework (minors' work/names).

Audit tests (local/staging with dedicated Cloudinary test account or mock; ask approval before uploading to shared cloud):
1. Unit/mock tests of multer `fileFilter` and size limits: wrong MIME at boundary, filename with path traversal (`../../x.png`), double extensions (`a.php.png`), huge file >5MB/10MB, zero-byte file. Use benign synthetic files only; never upload polyglot/webshell to shared production Cloudinary.
2. If authorized test Cloudinary account: upload synthetic PNG/PDF renamed with wrong extension/MIME to see stored `resource_type` and URL; verify `allowed_formats` rejects mismatches; check whether `image/svg+xml` accepted (XSS risk if rendered directly).
3. Trigger validation/DB error after upload (e.g., invalid body field with valid file) on local server with mocked or test upload; verify `cleanupUploadedFiles` deletes the asset including PDF/DOCX (`resource_type: 'raw'` needed). Check direct `res.status().json` error paths skip cleanup.
4. Deleting invoice/payment: check whether UPI screenshot is destroyed (`deleteInvoice`/`deletePayment`); baseline reportedly orphans assets. Deleting school/user/assignment: verify cleanup.
5. Access control on files: public URL retrievable without auth in the test account -> report privacy finding for UPI screenshots and student submissions; recommend signed URLs/authenticated delivery, private folder per school, strict cleanup, and consider separate folders per school.
6. Frontend/mobile file size validation: web `ReportBugModal`, `UpiPaymentModal`, `BulkImport`, `FeeImportWizard`, `AdminUserProfile`, `SuperAdminProfile`, `Assignments`, mobile `UpiPaymentModal` reportedly lack client-side size checks; server-side multer limits still cap, so this is UX/DoS-hardening (prevent wasted upload bandwidth) — verify each.

## 10. CSV, PDF, and print document safety

- **CSV exports** (import error reports, reports): `neutralizeCsvCell` prefixes `=`, `+`, `-`, `@`, `\t`, `\r` with `'`. Test synthetic cells: `=cmd|...`, `+1+1`, `-2+3`, `@SUM`, leading spaces before `=`, tabs/newlines, quotes; ensure every text cell passes through neutralizer, MIME `text/csv; charset=utf-8`, `Content-Disposition: attachment` with safe filename. Browser downloads treat as attachment (not rendered) — verify header.
- **Web PDFs** (`@react-pdf/renderer`, `InvoiceDocument.jsx`, `PaymentReceiptDocument.jsx`): verify paise `/100` conversion, logo image URL scheme validation, no raw HTML injection. Misleading "Scan to Verify Authenticity" QR reportedly points to auth-gated `window.location.href` page (unauthenticated scanner cannot verify; functional finding). Confirm generated PDF metadata doesn't include server paths.
- **Mobile HTML print** (`mobile/src/lib/feeDocuments.ts` `buildInvoiceHtml`, `buildPaymentReceiptHtml` -> `expo-print`): verify `esc()` escapes `& < > " '` on every interpolated text and attribute; test synthetic school name/student name/remarks containing `<img src=x onerror=...>`, quotes, closing tags; confirm `logoUrl` scheme validation (`https:`/`http:` only or safe data URI) — reportedly missing; a `javascript:`/`file:`/arbitrary scheme in `<img src>` inside WebView/print could leak local file or cause injection. Also check print CSS no remote external CSS/fonts.
- **Mobile CSV files** (`mobile/src/lib/csvFiles.ts`): verify `filename` sanitization for path traversal if future callers pass user-controlled names; currently internal constants likely safe.

## 11. Error reporting and n8n/Gemini

Targets: `backend/src/services/errorReportingService.js`, `backend/src/middlewares/errorMiddleware.js` (or `app.js` error handler), `backend/src/workflows/Error_Reporting_System.json`, `backend/prisma/schema.prisma` (`ProductionError`, `ProductionErrorAnalysis`).

- Triggers only for unknown errors (500) and production? Verify `NODE_ENV` gating; webhook URL `ERROR_REPORTING_WEBHOOK_URL`, HMAC secret `ERROR_REPORTING_WEBHOOK_SECRET` (env names verify). HMAC-SHA256 signing of body with timestamp/anti-replay headers; n8n side verification unverified (lines 1-60 only inspected) — ask owner to confirm n8n webhook auth configuration. Never call live n8n/Gemini with synthetic PII.
- **Redaction gaps** (baseline candidate, verify `errorReportingService.js`): request snapshot may capture `req.body` containing Web Push `keys.p256dh` and `auth`, `erpId`, `rollNo`, `admissionNo`, 6-digit OTPs in free text, and query-string tokens (`?token=`). Build synthetic error triggers (e.g., malformed request that causes 500 locally with test webhook sink) and inspect outbound payload to confirm exactly which fields leak. Recommend strict allowlist redaction (redact `authorization`, `password`, `token`, `otp`, `auth`, `p256dh`, `endpoint` secrets, `req.query.token`, nested keys), truncate bodies, avoid cookies.
- **Outbound data to third parties**: n8n workflows forward error context to Gemini for analysis (`ProductionErrorAnalysis` with modelName, promptVersion, severity, category, rootCause...). Confirm data minimization and retention; Gemini data-retention settings are owner-confirmed unknown. Do not send real PII in test.
- `ProductionError` model has nullable `schoolId`, `userId`, `resolvedById` without FKs; error rows not tied by FK and may retain PII after user deletion. Check TTL/cleanup (likely none).
- Error handler must still send generic 500 to client (never include webhook/stack details). Verify `reportError` failure doesn't block response or leak.
- Check `requestContext` middleware and `X-Request-Id` regex `^[A-Za-z0-9_-]{1,64}$`; overlong/weird header rejected or replaced, and echoed only safely.

## 12. Cron jobs

`backend/src/utils/cron.js`:
- `*/14` keepalive `pingServer` calls `API_URL` (env only; verify no user-controlled URL), logs response; low risk, check it doesn't log secrets.
- `0 0` daily job auto-saves locked attendance older than 48h; only scheduled when `NODE_ENV === 'production'` (verify conditional, timezone option `timeZone` default server TZ or explicit). Check query uses UTC boundary correctly; does it emit `ATTENDANCE_AUTO_SAVED` outbox event? Baseline reported unwired.
- Verify cron and web server don't duplicate jobs across replicas (or that repeated auto-save is idempotent); in multi-replica hosting, daily job may run per instance — check idempotency.
- Graceful shutdown: `server.js` should drain HTTP and stop cron/outbox publisher on SIGTERM/SIGINT (verify).

## 13. Test matrix and maintenance

Minimum tests to design/execute (local/staging with synthetic schools and mocked external providers unless sinkholes approved):

| Area | Test |
|---|---|
| Outbox | TX rollback leaves no outbox row; concurrent claim disjoint; crash-gap recovery; retry backoff and `PERMANENTLY_FAILED`; no PII in logs |
| Inngest | unsigned rejected in cloud mode; dev mode only local; payload schema validation; idempotent retries |
| Resend | valid/invalid/stale/replayed Svix signatures; monotonic delivery states; unknown message ID no-op; null email -> SKIPPED email + delivered in-app |
| Audience | every event type resolves only same-school recipients; bug/school lifecycle platform recipients; TEACHER section restrictions |
| Policy | kill switches, config defaults, WhatsApp disabled, date windows, `eventDef.gate` authority |
| Templates | escaping, CRLF subjects, CTA scheme, `USER_DELETED` copy, PII minimization |
| Push | IPv6/IPv4 bypass vectors on validator; DNS-rebinding send-time proof (unit); ownership oracle tests; redacted logs |
| Cloudinary | MIME/extension/size matrix with benign files; cleanup on error incl. raw docs; deletion cleanup; public URL privacy check |
| Documents | CSV neutralization edge cases; mobile HTML escape & logoUrl scheme; paise/INR conversions |
| Error reporting | redaction of p256dh/auth/OTP/tokens; HMAC header; n8n auth (owner check); no 500 leak |
| Cron | 48h boundary, UTC date, NODE_ENV gating, event emission, replica idempotency |

**Maintenance**: when adding/modifying an event, template, channel, adapter, webhook, upload endpoint, cron job, or integration, update this file's event catalogue and sections, add tests, and update `registry` if a baseline item is fixed. Re-count events from source each audit; never trust the number 47.

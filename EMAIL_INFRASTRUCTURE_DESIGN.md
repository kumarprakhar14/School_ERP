# SchoolChakra — End-to-End Email Infrastructure Design (Resend + Inngest)

**Status:** Architecture & implementation design (no code changes yet)  
**Supersedes/Refines:** `NOTIFICATION_ARCHITECTURE_REFINED.md` (Sections 10, 12)  
**Source of Truth:** Verified Resend API docs (send, idempotency, webhooks, Svix verification, event types), Inngest platform (durable execution, steps, retries), existing SchoolChakra codebase  
**Constraint:** Design only — no application code, Prisma schema, migration, env, or deployment changes.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Addressed Flagged Issues (from Refined Architecture)](#2-addressed-flagged-issues)
3. [End-to-End Email Flow](#3-end-to-end-email-flow)
4. [Resend Integration Architecture](#4-resend-integration-architecture)
5. [Email Template Infrastructure](#5-email-template-infrastructure)
6. [Inngest Email Delivery Workflow](#6-inngest-email-delivery-workflow)
7. [Resend Webhooks and Delivery Tracking](#7-resend-webhooks-and-delivery-tracking)
8. [Delivery State Machine and Error Handling](#8-delivery-state-machine-and-error-handling)
9. [Database Schema Additions (Email-Specific)](#9-database-schema-additions-email-specific)
10. [Configuration and Environment Variables](#10-configuration-and-environment-variables)
11. [Testing Strategy](#11-testing-strategy)
12. [Production Deployment Checklist](#12-production-deployment-checklist)
13. [Structured Work Plan](#13-structured-work-plan)

---

## 1. Executive Summary

This design makes Email a first-class, production-ready channel in SchoolChakra's notification engine. A real business event travels:

```
Business Event (PostgreSQL Outbox)
  → Inngest event (deterministic ID = outbox.id)
  → process-notification-event workflow (validate, audience, policy)
  → deliver-channel-notification workflow (email branch)
  → Email Adapter (Resend SDK, idempotency key, template render)
  → Resend API (provider acceptance → providerMessageId)
  → PostgreSQL (NotificationDelivery, NotificationDeliveryAttempt)
  → Resend Webhook (sent/delivered/bounced/complained/failed)
  → Webhook handler (verify signature, update providerStatus)
  → PostgreSQL (final delivery state)
```

Key principles:
- **PostgreSQL is the source of truth** for delivery records; Inngest is orchestration only.
- **Resend is the email provider**, accessed only through the email adapter — never from business modules.
- **Idempotency at every layer**: outbox `idempotencyKey`, Resend `Idempotency-Key`, delivery unique constraint `(eventId, recipientUserId, channel)`.
- **Provider acceptance ≠ delivery**: `email.sent` (API accepted) ≠ `email.delivered` (recipient inbox) ≠ `email.bounced` / `email.complained` / `email.failed`.

---

## 2. Addressed Flagged Issues

The following 5 issues from the refined architecture review are resolved here before any implementation.

### Issue 1 — Outbox Retry Inconsistency

**Problem:** The publisher claims `PENDING` records, but `FAILED` records were described as retryable without defining how they return to `PENDING` with backoff.

**Resolution:** Add `nextAttemptAt` and `backoffAttempts` to `NotificationOutbox`. `FAILED` records transition back to `PENDING` when `nextAttemptAt <= now()` and `backoffAttempts < maxBackoffAttempts`. The publisher poll loop selects rows where `status = 'PENDING'` OR `(status = 'FAILED' AND nextAttemptAt <= now() AND backoffAttempts < maxBackoffAttempts)`.

| Field | Type | Purpose |
|---|---|---|
| `nextAttemptAt` | DateTime? | Earliest time this row can be retried |
| `backoffAttempts` | Int | Number of backoff cycles consumed (0-based) |
| `maxBackoffAttempts` | Int | Max backoff cycles (default 5) before permanent failure |

**Backoff schedule:** 1m → 5m → 30m → 2h → 8h (exponential with jitter). After `maxBackoffAttempts`, status becomes `PERMANENTLY_FAILED` and requires operational intervention.

### Issue 2 — Duplicate Email Configuration

**Problem:** `channelEmailEnabled` and `serviceGateEmailEnabled` overlap and create ambiguity.

**Resolution:** Remove `serviceGateEmailEnabled`. `channelEmailEnabled` is the **single master switch** for all email at the school level.

| Config | Meaning | Default |
|---|---|---|
| `channelEmailEnabled` | Master switch: all email on/off for the school | `true` |

**Policy rule:** Service Gate vs Feature Gate distinction is handled in the **policy evaluator**, not via a separate config flag:
- Service Gate email: bypasses user preferences (step 7), but still requires `channelEmailEnabled = true` (step 5) and platform kill switch not engaged (step 3). Never subscription-gated (step 4).
- Feature Gate email: requires `channelEmailEnabled = true` AND user preference not disabled.

This removes the redundant `serviceGateEmailEnabled` while preserving the essential-communication guarantee (Service Gate bypasses user prefs, not school config or platform safety).

### Issue 3 — Provider Success Followed by DB Failure

**Problem:** If Resend accepts the email (returns `providerMessageId`) but the DB update storing that ID fails, reconciliation is impossible without provider idempotency.

**Resolution:** Three-layer protection:

1. **Pre-write delivery record as QUEUED** before calling Resend. The `NotificationDelivery` row exists with `status = QUEUED` before the provider call.
2. **Resend Idempotency-Key** = deterministic hash of `eventId + recipientUserId + channel + attemptNumber`. On retry after a DB update failure, the same idempotency key prevents Resend from sending a duplicate email (Resend idempotency keys expire after 24 hours).
3. **Reconciliation step**: If the delivery record is `SENDING` with no `providerMessageId` after a configurable timeout (e.g., 10 minutes), a reconciliation worker queries Resend's "Retrieve Sent Email" API by the idempotency key context, or re-sends with the same idempotency key (safe due to #2).

**Recovery semantics:** Resend idempotency guarantees at-most-once within the 24-hour key window. Combined with the pre-existing QUEUED record, the system achieves exactly-once delivery semantics from the application's perspective.

### Issue 4 — Event Identity Consistency

**Problem:** Unclear whether `eventId` in the payload is the outbox row ID or a separate business event ID.

**Resolution:** Single canonical identity throughout:

| Layer | Identity Field | Value |
|---|---|---|
| Outbox | `id` (UUID PK) | Generated at business boundary |
| Outbox | `idempotencyKey` | `SHA256(eventType + entityType + entityId + sequenceIndex)` |
| Inngest event | `id` | `outbox.id` (deterministic, client-specified) |
| Event payload | `eventId` | `outbox.id` (same value as Inngest event ID) |
| NotificationDelivery | `eventId` | `outbox.id` |
| NotificationDelivery unique constraint | `(eventId, recipientUserId, channel)` | Prevents duplicate delivery per event |

**Rule:** `eventId` always refers to the outbox row ID. There is no separate "business event ID" — the outbox row is the business event record. This guarantees downstream deduplication uses one consistent identity.

### Issue 5 — Platform-Event Policy (schoolId = null)

**Problem:** Unclear how school-level configuration checks apply to platform events with no school.

**Resolution:** For `schoolId = null` (platform/SUPER_ADMIN events):

| Policy Step | Applied? | Rationale |
|---|---|---|
| 1. Recipient eligibility + tenant isolation | **Yes** | Recipient must be SUPER_ADMIN; `schoolId = null` matches |
| 2. Event-level channel eligibility | **Yes** | Registry-defined channels |
| 3. Platform kill switch | **Yes** | Global safety always applies |
| 4. Subscription entitlement | **N/A (skip)** | No school → no subscription |
| 5. School-level channel config | **N/A (skip)** | No school → no school config |
| 6. Service Gate vs Feature Gate rules | **Yes** | Affects user-preference bypass |
| 7. User preferences | **Yes (Feature Gate only)** | Service Gate bypasses |

**Implementation:** The policy evaluator receives `schoolId` from the event. When `schoolId === null`, it skips steps 4 and 5 (subscription + school config) and resolves recipients as SUPER_ADMINs only. No school-level tenant assumption is ever applied.

---

## 3. End-to-End Email Flow

### 3.1 Flow diagram

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│  STEP 1: BUSINESS EVENT (PostgreSQL Transaction)                            │
│  Controller creates invoice/user/etc. + writes NotificationOutbox row:     │
│  • id (UUID), idempotencyKey, eventType, gate, preferenceCategory,          │
│    schoolId, payload, status=PENDING, nextAttemptAt=null                   │
│  Same $transaction as business mutation                                     │
└─────────────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  STEP 2: OUTBOX PUBLICATION (Independent Poller)                            │
│  • CLAIM: SELECT ... FOR UPDATE SKIP LOCKED                                 │
│  • PUBLISH: Inngest event "app/notification.event.{eventType}"              │
│    with deterministic eventId = outbox.id                                   │
│  • MARK: status=PUBLISHED, publishedAt                                      │
│  • FAILED → backoff with nextAttemptAt                                      │
└─────────────────────────────────────────────────────────────────────────────┘
                              │  Inngest event (id = outbox.id)
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  STEP 3: INNGEST process-notification-event WORKFLOW                        │
│  Step 1: validateEvent (Zod schema from registry)                           │
│  Step 2: resolveEventDefinition                                             │
│  Step 3: resolveAudience (recipient candidates)                             │
│  Step 4: evaluatePolicy (7-step precedence)                                 │
│  Step 5: createDeliveryRecords                                              │
│    └─ NotificationDelivery: status=QUEUED, eventId=outbox.id                │
│  Step 6: fanOut deliver-channel-notification (email branch)                 │
└─────────────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  STEP 4: INNGEST deliver-channel-notification WORKFLOW (email)              │
│  Step 1: renderMessage (template + variables, code-defined)                 │
│  Step 2: callResendProvider (email adapter, Resend SDK)                     │
│    └─ Idempotency-Key: SHA256(eventId + recipientUserId + channel + attempt)│
│    └─ Resend returns { id: providerMessageId }                              │
│  Step 3: recordDeliveryState                                                │
│    └─ NotificationDelivery: status=SENT, providerMessageId, sentAt          │
│    └─ NotificationDeliveryAttempt: attemptNumber, providerStatus=accepted   │
│  Step 4: retry on failure (Inngest step retry)                              │
└─────────────────────────────────────────────────────────────────────────────┘
                              │  Resend accepts → providerMessageId
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  STEP 5: RESEND WEBHOOK (provider confirmation)                             │
│  • email.sent → providerStatus=accepted                                     │
│  • email.delivered → providerStatus=delivered                               │
│  • email.bounced → providerStatus=bounced                                   │
│  • email.complained → providerStatus=complained                             │
│  • email.failed → providerStatus=failed                                     │
│  • Svix signature verification                                              │
│  • Idempotent: unique constraint on (providerMessageId, eventType)          │
└─────────────────────────────────────────────────────────────────────────────┘
                              │  Update providerStatus
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  STEP 6: POSTGRESQL FINAL STATE                                             │
│  NotificationDelivery.providerStatus reflects confirmed provider state      │
│  NotificationDeliveryAttempt history preserves attempt lifecycle            │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Key guarantees

| Guarantee | Mechanism |
|---|---|
| No duplicate emails | Resend `Idempotency-Key` + delivery unique constraint + Inngest event ID dedup |
| No lost emails | Pre-write QUEUED record + outbox at-least-once + Inngest durable retries |
| Provider acceptance ≠ delivery | Distinct `status` (internal) vs `providerStatus` (confirmed) states |
| Platform-event safety | schoolId=null skips school config/subscription steps |
| Retry isolation | One email recipient's failure doesn't block another |

---

## 4. Resend Integration Architecture

### 4.1 Resend initialization

The email adapter is the **only** module that imports the Resend SDK. It initializes a singleton Resend client at module load:

```ts
// Conceptual (not implemented yet)
// backend/src/notifications/channels/emailAdapter.js
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);
```

**Provider configuration is separated from business logic:**
- Business modules never import `resend` or know Resend exists.
- The email adapter implements the `ChannelAdapter` interface (`render`, `deliver`, `handleError`).
- Configuration (API key, sender domain, from address) is injected via environment variables, read once at initialization.

### 4.2 Environment variables

| Variable | Required | Purpose | Example |
|---|---|---|---|
| `RESEND_API_KEY` | Yes | Resend API key (Full access or Sending access) | `re_xxxxxxxxx` |
| `RESEND_FROM_ADDRESS` | Yes | Verified sender email address | `notifications@schoolchakra.com` |
| `RESEND_FROM_NAME` | No | Friendly sender name | `SchoolChakra` |
| `RESEND_REPLY_TO` | No | Reply-to address | `support@schoolchakra.com` |
| `RESEND_WEBHOOK_SECRET` | Yes | Svix signing secret for webhook verification | `whsec_xxxxx` |
| `RESEND_REGION` | No | Resend region (us-east-1, eu-west-1, etc.) | `us-east-1` |
| `RESEND_API_BASE_URL` | No | Override for testing/mocking | `https://api.resend.com` |

**Sender identity:** All emails use `RESEND_FROM_ADDRESS` / `RESEND_FROM_NAME`. The domain must be verified in Resend before production sending. No per-school sender addresses (avoids domain proliferation); branding is handled via templates (school name, theme color) not sender addresses.

### 4.3 API-key management

- **Secret management:** `RESEND_API_KEY` stored in environment / secret manager, never in code or repository.
- **Key type:** Use "Sending access" key for production email sending (least privilege). "Full access" only if template management via API is needed.
- **Key rotation:** No key rotation logic in application; rotation is an operational task (update env var, redeploy).
- **No key logging:** API key never logged, never included in error responses, never stored in database.

### 4.4 Resend API response normalization

Resend `emails.send` returns `{ id: "49a3999c-..." }` on success. On error, returns an error object. The email adapter normalizes:

| Resend Response | Internal Mapping | providerStatus |
|---|---|---|
| `{ id: "..." }` (200) | `providerMessageId = resend.id` | `accepted` |
| 4xx validation error | `lastError = normalized message` | `failed` (non-retryable) |
| 429 rate limit | `lastError = "rate_limited"` | `failed` (retryable) |
| 5xx server error | `lastError = "provider_error"` | `failed` (retryable) |
| Network timeout | `lastError = "timeout"` | `failed` (retryable) |

**Error normalization rules:**
- Never expose raw Resend error bodies (may contain sensitive data).
- Map to internal `NormalizedError` with `code`, `message`, `retryable` flag.
- 400/401/403 = non-retryable (configuration/auth error).
- 429/5xx/network = retryable.

### 4.5 Idempotency key for Resend

Resend supports `Idempotency-Key` header (max 256 chars, expires after 24 hours).

**Key construction:** `SHA256(eventId + recipientUserId + channel + attemptNumber)` truncated to fit 256 chars.

**Purpose:** If Inngest retries the delivery step after Resend accepted but before DB recorded the `providerMessageId`, the retry uses the same idempotency key → Resend returns the same `id` without sending a duplicate email.

---

## 5. Email Template Infrastructure

### 5.1 Template philosophy (from refined architecture)

**Code-defined templates initially** — no DB-backed template table, versioning, or editing UI unless a concrete need emerges. Templates are JavaScript/TypeScript constants keyed by `eventType + channel`.

### 5.2 Template structure

```
backend/src/notifications/templates/
├── index.js              # Template registry: eventType → { html, text, subject }
├── layout.js             # Shared HTML layout (header, footer, branding)
├── components/
│   ├── button.js         # Reusable CTA button component (HTML string)
│   ├── divider.js        # Section divider
│   └── schoolBranding.js # School name + theme color injection
└── events/
    ├── passwordChanged.js
    ├── feeInvoiceCreated.js
    ├── schoolCreated.js
    └── ...
```

### 5.3 Shared layout

Every email uses a shared HTML layout:
- **Header:** School name (from event metadata or school config), SchoolChakra branding
- **Body:** Event-specific content
- **Footer:** School address placeholder, unsubscribe link (for Feature Gate marketing-ish emails), "You received this because..." note
- **Branding:** School theme color (from `SchoolSettings.themeColor` or default blue) injected as a CSS variable, not hardcoded

```html
<!-- Conceptual layout structure -->
<div style="--brand-color: #3b82f6; font-family: sans-serif;">
  <div>School Name — SchoolChakra</div>
  <div>{{{body}}}</div>
  <div>
    <p>You received this because you are a {{role}} at {{schoolName}}.</p>
    <a href="{{unsubscribeUrl}}">Unsubscribe</a>  <!-- Feature Gate only -->
  </div>
</div>
```

### 5.4 HTML and plain-text support

Each template defines both:
- `html`: Full HTML version for rich clients
- `text`: Plain-text version for clients that reject HTML and for accessibility

**Rule:** Never derive text from HTML by stripping tags. Both are authored independently but must convey the same information.

### 5.5 Template variables

| Variable Type | Example | Source |
|---|---|---|
| Recipient | `recipientName`, `recipientRole` | Audience resolver |
| Actor | `actorName`, `actorRole` | Event actor |
| Entity | `invoiceNumber`, `totalAmountPaise`, `sectionName`, `noticeTitle` | Event metadata |
| School | `schoolName`, `schoolThemeColor` | School lookup (adapter performs, not template) |
| Action | `actionUrl` (click-through), `unsubscribeUrl` | Resolved by adapter |
| System | `appName` ("SchoolChakra"), `currentYear` | Constant |

**Security rule:** Templates receive only declared, validated variables. No raw database objects, no PII beyond what's needed for rendering, no unescaped user input in HTML contexts.

### 5.6 Event payload → template variable mapping

The email adapter maps `event.metadata` fields to template variables:

```ts
// Conceptual mapping for FEE_INVOICE_CREATED
{
  recipientName: recipient.name,
  actorName: event.actor.name,
  invoiceNumber: event.metadata.invoiceNumber,
  amount: formatINR(event.metadata.totalAmountPaise),
  dueDate: formatDateIST(event.metadata.dueDate),
  actionUrl: `/fees/invoices/${event.entity.id}`,
  schoolName: school.name,
}
```

### 5.7 Template preview and testing strategy

| Test Type | Method | Purpose |
|---|---|---|
| Unit render test | Render each template with sample variables; assert HTML/text non-empty | Catch syntax errors early |
| Variable validation test | Pass missing/invalid variables; assert graceful degradation | Prevent template crashes |
| Snapshot test | Compare rendered output against approved snapshots | Detect unintended changes |
| Preview endpoint | Internal route rendering template to HTML for visual review | QA before deploy |
| Litmus/Email on Acid | (Optional, external) Cross-client rendering validation | Production confidence |

**No database queries in templates:** Templates are pure functions of `(variables) => { html, text }`. All data lookups (school name, user name) happen in the adapter before calling the template.

---

## 6. Inngest Email Delivery Workflow

### 6.1 Inngest client initialization

```ts
// Conceptual (not implemented)
// backend/src/notifications/inngest.js
import { Inngest } from 'inngest';

export const inngest = new Inngest({
  id: 'schoolchakra-backend',
  // Inngest Cloud key from env
});
```

**Backend endpoint integration:** An Express route `POST /api/inngest` serves as the Inngest event/function endpoint. Inngest Cloud calls this endpoint to trigger functions.

### 6.2 Email delivery function

**Trigger:** Inngest event `app/notification.event.{eventType}` (fanned out from `process-notification-event`), or direct invocation from the dispatcher for email channel.

**Function signature:** `deliver-channel-notification` with `{ event, recipient, channel, deliveryId, attemptNumber }`.

### 6.3 Durable steps

```
Step 1: renderMessage
  - Load template by eventType + channel
  - Map event metadata to template variables
  - Return { html, text, subject }
  - Idempotent, no side effects → no retry needed on deterministic failure

Step 2: callResendProvider
  - Call Resend SDK emails.send({ from, to, subject, html, text, ... })
  - Idempotency-Key header set
  - On success: return { providerMessageId: resend.id }
  - On transient error: throw → Inngest retries the step
  - On permanent error (4xx): mark delivery FAILED, no retry

Step 3: recordDeliveryState
  - Update NotificationDelivery: status=SENT, providerMessageId, sentAt
  - Create NotificationDeliveryAttempt: attemptNumber, providerStatus=accepted
  - Idempotent: check if already SENT before updating
```

### 6.4 Retry policy (per channel, independent)

| Setting | Value |
|---|---|
| Max retries | 3 attempts |
| Backoff | Exponential: 1m, 5m, 30m (Inngest `step.sleep` or function retry config) |
| Retryable errors | 429, 5xx, network timeout, transient provider errors |
| Non-retryable | 400, 401, 403, invalid template, suppressed recipient |
| Concurrency | Inngest throttling per channel (e.g., max 10 concurrent email sends) to respect Resend rate limits |

### 6.5 Duplicate prevention

| Scenario | Prevention |
|---|---|
| Inngest retries step 2 after Resend accepted | Resend `Idempotency-Key` → same `id` returned, no duplicate send |
| DB update fails after Resend success | QUEUED record pre-exists; reconciliation step recovers using idempotency key |
| Same delivery processed twice | Unique constraint `(eventId, recipientUserId, channel)` rejects duplicate |
| Webhook redelivers same event | Idempotent webhook handler: update by `providerMessageId`, skip if already processed |

---

## 7. Resend Webhooks and Delivery Tracking

### 7.1 Webhook endpoint

**Route:** `POST /api/webhooks/resend` (Express route, outside auth middleware — webhooks are provider-originated).

**Verification:** Svix signature verification using `RESEND_WEBHOOK_SECRET`. Headers: `svix-id`, `svix-timestamp`, `svix-signature`. Raw request body required (do not JSON.parse before verification).

### 7.2 Webhook event types handled

| Resend Event | Internal providerStatus | Meaning | Retryable? |
|---|---|---|---|
| `email.sent` | `accepted` | Resend accepted the email for sending | N/A (intermediate) |
| `email.delivered` | `delivered` | Recipient mailbox accepted the email | No (terminal success) |
| `email.bounced` | `bounced` | Recipient mailbox rejected the email | No (terminal failure) |
| `email.complained` | `complained` | Recipient marked as spam | No (terminal failure + suppress) |
| `email.failed` | `failed` | Resend failed to send internally | Yes (could retry) |
| `email.suppressed` | `suppressed` | Address on suppression list | No (terminal) |
| `email.opened` | `opened` | Recipient opened (engagement, not delivery) | N/A (engagement) |
| `email.clicked` | `clicked` | Recipient clicked a link (engagement) | N/A (engagement) |

**Critical distinction:** `email.sent` (API acceptance) ≠ `email.delivered` (recipient inbox). The system tracks both separately via `providerStatus`.

### 7.3 Webhook processing

1. **Verify signature** (Svix). Reject with 400 if invalid.
2. **Parse payload.** Extract `event.type`, `data.email_id` (Resend's ID = our `providerMessageId`), `data.to`, `data.created_at`.
3. **Idempotency check:** `NotificationDeliveryAttempt` unique on `(providerMessageId, eventType)`. If already processed, return 200 (skip).
4. **Update delivery:** Find `NotificationDelivery` by `providerMessageId`. Update `providerStatus`. If `delivered`, set `status = SENT`, `confirmedAt = now()`. If `bounced`/`complained`/`failed`, set `status = FAILED`.
5. **Create attempt record:** `NotificationDeliveryAttempt` with the new `providerStatus`.
6. **Return 200** to Resend (acknowledges receipt; prevents redelivery).

### 7.4 Message ID mapping

Resend's `data.email_id` (from webhook) = `providerMessageId` (from `emails.send` response). Both are the same Resend-generated ID. The adapter stores it in step 2; the webhook uses it to locate the delivery record in step 4.

---

## 8. Delivery State Machine and Error Handling

### 8.1 Internal delivery states (engine-owned)

```
QUEUED
  │  (delivery record created before provider call)
  ▼
SENDING ────────────────────────────────────────┐
  │  (adapter calling Resend)                   │
  ├─ Resend 200 + DB success ─────────────────► SENT          │
  │      (providerStatus=accepted)                       │
  │                                                       │
  ├─ Resend 200 + DB fails ─────────────────────────────┐ │
  │      stays SENDING → reconciliation                  │ │
  │                                                       │
  ├─ Retryable error (429/5xx/timeout) ─► retry (step)   │ │
  │                                                       │
  ├─ Non-retryable error (4xx) ───────────────────────► FAILED │ │
  │                                                       │
  └─ Max retries exceeded ───────────────────────────► FAILED │ │
                                                          │ │
SUPPRESSED ◄──────────────────────────────────────────────┘ │
  │  (user unsubscribed, address suppressed)                  │
  └───────────────────────────────────────────────────────────┘
```

### 8.2 Provider-confirmed states (webhook-owned, stored in `providerStatus`)

| State | Source | Terminal? | Action |
|---|---|---|---|
| `accepted` | `email.sent` webhook | No | Intermediate; await `delivered` or failure |
| `delivered` | `email.delivered` webhook | Yes | Set `status = SENT`, `confirmedAt` |
| `bounced` | `email.bounced` webhook | Yes | Set `status = FAILED`, consider suppressing address |
| `complained` | `email.complained` webhook | Yes | Set `status = FAILED`, suppress address |
| `failed` | `email.failed` webhook | Yes | Set `status = FAILED` |
| `suppressed` | `email.suppressed` webhook | Yes | Set `status = SUPPRESSED` |

### 8.3 Retryable vs non-retryable errors

| Error Type | Examples | Retryable | Max Retries |
|---|---|---|---|
| Transient provider | 5xx, network timeout | Yes | 3 |
| Rate limit | 429 | Yes | 3 (with longer backoff) |
| Auth/config | 401, 403 | No | 0 |
| Validation | 400 (bad email, bad template) | No | 0 |
| Suppressed recipient | Resend suppression | No | 0 |

### 8.4 Retry exhaustion

After 3 failed attempts:
- `NotificationDelivery.status = FAILED`
- `NotificationDelivery.lastError` = normalized error
- Ops alert (existing `errorReportingService` webhook or similar)
- No silent drops; failures are visible in delivery records

### 8.5 Failure logging

- `NotificationDeliveryAttempt` preserves every attempt: attempt number, provider response (normalized), error, timestamp.
- No raw provider error bodies (may contain PII or sensitive data).
- `lastError` on delivery record = final normalized error message only.

---

## 9. Database Schema Additions (Email-Specific)

### 9.1 Changes to `NotificationOutbox` (from refined design)

Add to existing proposed model:

```
NotificationOutbox:
  ...
  nextAttemptAt   DateTime?
  backoffAttempts Int @default(0)
  maxBackoffAttempts Int @default(5)
```

### 9.2 `NotificationDelivery` (recipient-level)

```
id            String   @id @default(uuid())
eventId       String                                    -- = outbox.id
eventType     String
gate          String
preferenceCategory String
recipientUserId String
recipientSchoolId String?
channel       String  @default("email")   -- "in_app" | "email" | "whatsapp"
status        String  @default("QUEUED")  -- QUEUED, SENDING, SENT, FAILED, SUPPRESSED
providerStatus String?                     -- accepted, delivered, bounced, complained, failed, suppressed
providerMessageId String?
attempts      Int     @default(0)
maxAttempts   Int     @default(3)
lastError     String?
sentAt        DateTime?
confirmedAt   DateTime?
createdAt     DateTime @default(now())
updatedAt     DateTime @updatedAt

@@unique([eventId, recipientUserId, channel])
@@index([recipientUserId, channel])
@@index([status, createdAt])
@@index([eventId])
@@index([providerMessageId])
```

### 9.3 `NotificationDeliveryAttempt` (attempt history)

```
id                String   @id @default(uuid())
deliveryId        String                               -- references NotificationDelivery.id
attemptNumber     Int
providerMessageId String?
providerStatus    String?
error             String?                              -- normalized, non-sensitive
occurredAt        DateTime @default(now())
createdAt         DateTime @default(now())

@@index([deliveryId, attemptNumber])
```

### 9.4 Relationship notes

- No strict Prisma foreign keys to avoid migration drift issues; application-level consistency.
- `NotificationDelivery.providerMessageId` indexed for webhook lookup performance.
- No raw `resendResponse` JSON field (avoids storing sensitive provider data).

---

## 10. Configuration and Environment Variables

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `RESEND_API_KEY` | Yes | — | Resend API authentication |
| `RESEND_FROM_ADDRESS` | Yes | — | Verified sender address |
| `RESEND_FROM_NAME` | No | "SchoolChakra" | Friendly sender name |
| `RESEND_REPLY_TO` | No | — | Reply-to header |
| `RESEND_WEBHOOK_SECRET` | Yes | — | Svix webhook signing secret |
| `RESEND_MAX_RETRIES` | No | 3 | Max email delivery retries |
| `RESEND_CONCURRENCY` | No | 10 | Max concurrent email sends |
| `INNGEST_EVENT_KEY` | Yes | — | Inngest Cloud event key |
| `INNGEST_SIGNING_KEY` | No | — | Inngest function signing key |

**Secret management:** All secrets in environment variables or secret manager. None committed to repository. None logged.

---

## 11. Testing Strategy

### 11.1 Unit tests

| Component | Coverage |
|---|---|
| `emailAdapter.js` | Render + send flow; idempotency key generation; error normalization (4xx vs 5xx); Resend SDK mock |
| Template module | Each template renders with sample variables; missing variables degrade gracefully; HTML + text both non-empty |
| Policy evaluator (email-specific) | Service Gate bypasses user prefs; WhatsApp (if applicable) subscription-gated; platform events skip school config |
| Webhook handler | Svix signature verification; idempotent processing; each event type maps to correct providerStatus |
| Outbox repository | `FOR UPDATE SKIP LOCKED` claiming; `nextAttemptAt` backoff; FAILED → PENDING transition |

### 11.2 Integration tests

- **Outbox → Inngest → Resend (mock):** Business event → outbox → Inngest event → consumer → email adapter (mock Resend) → `NotificationDelivery` + `NotificationDeliveryAttempt` records
- **Resend success + DB failure:** Mock Resend returns ID; simulate DB update failure; verify reconciliation recovers without duplicate send (same idempotency key)
- **Webhook → DB:** Post mock Resend webhook → `providerStatus` updated; duplicate webhook is idempotent (no double-update)
- **Multi-tenancy:** School A email event never produces delivery for School B recipient
- **Service Gate email bypass:** User with email preference off still receives Service Gate email

### 11.3 Template tests

- Snapshot tests for all email templates
- Variable substitution correctness
- Plain-text and HTML consistency (same information)
- No database queries inside template render functions

### 11.4 Inngest workflow tests

- `process-notification-event`: validation, audience, policy, delivery record creation
- `deliver-channel-notification` (email): render → provider → record → retry on failure
- Function retries with Inngest step boundaries

### 11.5 End-to-end tests

- Business event creation (e.g., invoice created) → outbox → Inngest → email sent (mock Resend) → delivery record `SENT` → webhook `delivered` → `providerStatus=delivered`
- Full flow with real Resend test mode (safe recipients)

### 11.6 Test location

- `backend/tests/notifications/email/*.test.js`
- `backend/tests/notifications/webhook/*.test.js`
- `backend/tests/notifications/templates/*.test.js`

---

## 12. Production Deployment Checklist

### 12.1 Resend account setup

- [ ] Create Resend account and team
- [ ] Create API key (Sending access for production)
- [ ] Add and verify sending domain (e.g., `mail.schoolchakra.com`)
- [ ] Configure DNS records (SPF, DKIM, DMARC) per Resend domain verification guide
- [ ] Configure custom Return Path (optional but recommended)
- [ ] Set up sender address (e.g., `notifications@mail.schoolchakra.com`)
- [ ] Request production access if required (Resend may review high-volume sending)

### 12.2 Webhook setup

- [ ] Create webhook endpoint `POST /api/webhooks/resend`
- [ ] Register webhook URL in Resend Dashboard (production URL)
- [ ] Select email events: `sent`, `delivered`, `bounced`, `complained`, `failed`, `suppressed`
- [ ] Copy webhook signing secret to `RESEND_WEBHOOK_SECRET`
- [ ] Test webhook locally with Resend CLI

### 12.3 Environment configuration

- [ ] `RESEND_API_KEY` set in production
- [ ] `RESEND_FROM_ADDRESS` set to verified sender
- [ ] `RESEND_WEBHOOK_SECRET` set in production
- [ ] `INNGEST_EVENT_KEY` / `INNGEST_SIGNING_KEY` set
- [ ] No secrets in code or repository

### 12.4 Monitoring and observability

- [ ] Delivery failure alerts (failed deliveries > threshold)
- [ ] Bounce/complaint rate monitoring
- [ ] Webhook processing latency
- [ ] Inngest function run monitoring (failed runs, retry counts)
- [ ] Outbox lag monitoring (PENDING records not published)

### 12.5 Sending limits

- [ ] Review Resend rate limits and quotas
- [ ] Configure `RESEND_CONCURRENCY` to stay within limits
- [ ] Plan for batch sending if needed (Resend batch API supports up to 100 emails)

---

## 13. Structured Work Plan

This work plan tracks implementation progress across the email infrastructure phase. Each phase is independently shippable.

### Phase 0 — Design Review & Approval (Current)

| Task | Owner | Status | Dependencies |
|---|---|---|---|
| Review email infrastructure design | User + AI | In Progress | Refined architecture approved |
| Confirm Resend + Inngest API assumptions verified | AI | Complete | Official docs fetched |
| Address 5 flagged issues | AI | Complete | — |
| Approve design before implementation | User | Pending | This document |

### Phase 1 — Database & Outbox Reliability Fixes

| Task | Description | Depends On |
|---|---|---|
| Add `nextAttemptAt`, `backoffAttempts`, `maxBackoffAttempts` to `NotificationOutbox` | Fix Issue 1 (retry inconsistency) | Phase 0 approval |
| Remove `serviceGateEmailEnabled`; keep `channelEmailEnabled` as master switch | Fix Issue 2 (duplicate config) | Phase 0 approval |
| Define `providerMessageId` reconciliation strategy | Fix Issue 3 (provider success + DB failure) | Phase 0 approval |
| Confirm `eventId = outbox.id` consistency across all layers | Fix Issue 4 (event identity) | Phase 0 approval |
| Define platform-event policy (schoolId=null skips school config) | Fix Issue 5 (platform event policy) | Phase 0 approval |

### Phase 2 — Email Adapter & Templates

| Task | Description | Depends On |
|---|---|---|
| Implement `emailAdapter.js` (Resend SDK init, `render`, `deliver`, `handleError`) | Resend integration | Phase 1 |
| Create code-defined email templates (layout, components, event templates) | Template infrastructure | Phase 1 |
| Implement template variable mapping (event.metadata → template vars) | Template infrastructure | Phase 2 templates |
| Implement idempotency key generation for Resend calls | Idempotency | Phase 2 adapter |

### Phase 3 — Inngest Email Workflow

| Task | Description | Depends On |
|---|---|---|
| Initialize Inngest client + Express endpoint | Inngest integration | Phase 2 |
| Implement `deliver-channel-notification` workflow (email branch) | Durable steps, retries | Phase 2 adapter |
| Configure retry policy, concurrency, rate limits | Reliability | Phase 3 workflow |
| Implement duplicate prevention (idempotency key, unique constraints) | Idempotency | Phase 3 workflow |

### Phase 4 — Webhooks & Delivery Tracking

| Task | Description | Depends On |
|---|---|---|
| Implement `POST /api/webhooks/resend` with Svix verification | Webhook security | Phase 3 |
| Handle `sent`, `delivered`, `bounced`, `complained`, `failed`, `suppressed` | Delivery tracking | Phase 4 webhook |
| Implement idempotent webhook processing | Idempotency | Phase 4 webhook |
| Map `providerMessageId` to delivery records | State consistency | Phase 3 + Phase 4 |

### Phase 5 — Testing & Production Readiness

| Task | Description | Depends On |
|---|---|---|
| Unit tests (adapter, templates, policy, webhook, outbox) | Quality | Phase 1-4 |
| Integration tests (outbox → Inngest → Resend mock → DB) | Quality | Phase 1-4 |
| E2E test (business event → email → webhook → final state) | Quality | Phase 1-4 |
| Resend domain verification + DNS records | Production | Phase 4 |
| Production webhook registration | Production | Phase 4 |
| Monitoring + alerting setup | Production | Phase 4 |

### Phase 6 — Rollout

| Task | Description | Depends On |
|---|---|---|
| Enable email channel for pilot events (e.g., `PASSWORD_CHANGED`) | Gradual rollout | Phase 5 |
| Monitor delivery rates, bounces, complaints | Operations | Phase 6 |
| Expand to more event types | Operations | Phase 6 |

---

## Decision Log (pending user approval)

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | `serviceGateEmailEnabled` removal | Keep both / Remove in favor of `channelEmailEnabled` | Remove (master switch only) |
| D2 | Resend API key type | Full access / Sending access | Sending access (least privilege) |
| D3 | Template storage | Code-defined / DB-backed | Code-defined initially |
| D4 | Webhook framework | Express route / Serverless function | Express route (existing backend) |
| D5 | Idempotency key scope | Per attempt / Per delivery | Per attempt (allows safe retries) |

---

**End of design.** No implementation has been done. The next step upon your approval is Phase 1 (database + outbox reliability fixes), followed by Phase 2 (email adapter + templates).

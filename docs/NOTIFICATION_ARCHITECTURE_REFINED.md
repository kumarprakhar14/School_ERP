# SchoolChakra — Refined Centralized Notification Architecture

**Status:** Architecture refinement (planning only — no code, schema, migration, env, or deployment changes)  
**Supersedes:** `NOTIFICATION_ARCHITECTURE_PROPOSAL.md`  
**Source of truth:** Existing codebase + `NOTIFICATION_AUDIT_REPORT.md`  
**Constraint:** Preserve existing notification functionality (Web Push, in-app `NotificationLog`/`UserNotification`, push subscription management, service worker, frontend notification UI).

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview & Component Responsibilities](#2-architecture-overview--component-responsibilities)
3. [Revised Notification Lifecycle](#3-revised-notification-lifecycle)
4. [Event Contract (Gate vs PreferenceCategory) & Examples](#4-event-contract-gate-vs-preferencecategory--examples)
5. [Policy Evaluation Flow — Explicit Precedence](#5-policy-evaluation-flow--explicit-precedence)
6. [Persistent In-App vs Browser Push Separation](#6-persistent-in-app-vs-browser-push-separation)
7. [Transactional Outbox — Publication & Recovery](#7-transactional-outbox--publication--recovery)
8. [Prisma Model Proposals](#8-prisma-model-proposals)
9. [Delivery & Attempt Lifecycle](#9-delivery--attempt-lifecycle)
10. [Resend-Ready Email Adapter Integration Points](#10-resend-ready-email-adapter-integration-points)
11. [Configuration & Preference Defaults](#11-configuration--preference-defaults)
12. [Failure Handling & Idempotency Strategy](#12-failure-handling--idempotency-strategy)
13. [Edge-Case Behavior](#13-edge-case-behavior)
14. [Revised Folder Structure](#14-revised-folder-structure)
15. [Testing Requirements](#15-testing-requirements)
16. [Architectural Decisions Changed & Why](#16-architectural-decisions-changed--why)
17. [Final Assessment](#17-final-assessment)

---

## 1. Executive Summary

This refinement preserves the core architecture of the original proposal — event-driven, event registry, audience resolver, policy evaluator, channel adapters, PostgreSQL transactional outbox, and Inngest workflows — while closing eight specific gaps:

1. **Persistent in-app notifications are decoupled from browser push.** In-app persistence (`NotificationLog` + `UserNotification`) happens independently of push delivery. Push is an optional, best-effort channel that never gates in-app visibility.
2. **Transactional outbox reliability is strengthened.** Atomic claiming via `FOR UPDATE SKIP LOCKED`, lease expiration/recovery, stable event IDs at the business boundary, deterministic Inngest event IDs, at-least-once publication with idempotent consumption, and an independent outbox publisher (not Inngest-dependent for recovery).
3. **Policy evaluation has explicit, secure precedence.** Recipient eligibility and tenant isolation are checked first; Service Gate vs Feature Gate and user preferences are checked later; recipient eligibility, tenant isolation, and security are never bypassed.
4. **`gate` and `preferenceCategory` are separate concepts.** `gate` = SERVICE_GATE/FEATURE_GATE (classification); `preferenceCategory` = fees/notices/assignments/etc. (user-facing toggle).
5. **Delivery data models are simplified.** One recipient-level `NotificationDelivery` record plus an optional `NotificationDeliveryAttempt` history table; internal processing states are distinct from provider-confirmed states.
6. **The email adapter has clear Resend extension points** without implementing Resend infrastructure here.
7. **Configuration defaults and a single canonical preference source** are defined; no duplicate override table unless justified; code-defined templates initially.
8. **Edge cases are explicitly defined.**

---

## 2. Architecture Overview & Component Responsibilities

### 2.1 Core principle (unchanged)

Business modules emit events. They do **not** decide recipients, evaluate permissions, prepare channel messages, or call providers. The notification engine independently determines what happened, who receives it, whether it is permitted, which channels apply, and how each channel delivers it.

### 2.2 Component responsibilities and boundaries

| Component | Responsibility | Forbidden concerns |
|---|---|---|
| **Event producers** (business controllers/services) | Emit a `NotificationEvent` into the outbox after the business transaction commits. Write the outbox row inside the same Prisma `$transaction`. | Recipient resolution, permission checks, channel message formatting, provider calls, adapter imports. |
| **Event registry** | Central definition of each event: eventType, gate, preferenceCategory, description, supported channels, audience resolver, templates, payload schema, default config. | Event-specific conditionals in the engine; business logic. |
| **Notification consumer** (central orchestrator) | Validate event → resolve registry definition → resolve audience → evaluate policy → generate delivery instructions → dispatch per-channel workflows → record state. | Channel provider details; message formatting. |
| **Audience resolver** | Resolve recipient candidates (individual, role, section, entity-associated, configurable group, SUPER_ADMIN). | Policy decisions; channel formatting; provider calls. |
| **Policy evaluator** | Return explicit ALLOW/DENY + reason per (recipient, channel) using the documented precedence. | Audience resolution; channel formatting. |
| **Channel dispatcher** | Accept approved delivery instructions; route to registered channel adapters; isolate per-channel failures. | Message content; provider credentials. |
| **Channel adapters** (in-app persistence, browser push, email, WhatsApp) | Channel-specific formatting, template rendering, provider communication, error handling, status reporting. | Core engine logic; recipient resolution; policy. |
| **Outbox publisher** (independent, backend-hosted) | Claim pending outbox rows atomically, publish to Inngest, mark published, recover abandoned leases. | Event processing logic; channel delivery. |

**Boundary rule:** The consumer and policy evaluator import **zero** provider SDKs. Providers live only inside adapters. The in-app adapter reuses the existing `notificationService.js` for push delivery and `NotificationLog`/`UserNotification` for persistence.

---

## 3. Revised Notification Lifecycle

### 3.1 Lifecycle diagram

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│  BUSINESS MODULE (existing controller / service)                            │
│  • Successful DB mutation (invoice, user, notice, attendance, etc.)         │
│  • Inside SAME Prisma $transaction:                                         │
│      └─► INSERT NotificationOutbox (idempotencyKey, eventType, gate,        │
│           preferenceCategory, schoolId?, payload, status=PENDING)           │
│  • HTTP response returned to client                                         │
└─────────────────────────────────────────────────────────────────────────────┘
                              │  atomic (same transaction)
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  OUTBOX PUBLISHER (independent backend polling loop)                        │
│  • CLAIM: SELECT ... WHERE status='PENDING' ORDER BY createdAt              │
│            FOR UPDATE SKIP LOCKED LIMIT N                                   │
│  • Set status=CLAIMED, claimedAt, claimedBy, leaseExpiresAt                 │
│  • PUBLISH: Inngest event "app/notification.event.{eventType}"              │
│       with deterministic eventId (outbox.id)                                │
│  • MARK: status=PUBLISHED, publishedAt                                      │
│  • On failure: status=FAILED, lastError, attempts++ (retry later)           │
│  • Recovery: reset CLAIMED rows with expired lease back to PENDING          │
└─────────────────────────────────────────────────────────────────────────────┘
                              │  Inngest event (deterministic id)
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  INNGEST CLOUD — workflow orchestration (NOT source of truth)               │
│                                                                             │
│  Workflow: process-notification-event                                       │
│  1. validateEvent              (Zod schema from registry)                  │
│  2. resolveEventDefinition     (registry lookup)                           │
│  3. resolveAudience            (AudienceResolver → recipient candidates)   │
│  4. evaluatePolicy             (per recipient × channel, explicit precedence)│
│  5. createDeliveryRecords      (NotificationDelivery, status=QUEUED)       │
│  6. fanOut: deliver-channel-notification (one per allowed channel, parallel)│
│                                                                             │
│  Workflow: deliver-channel-notification (per channel, independent retries)  │
│  1. renderMessage              (template + variables)                      │
│  2. callProvider               (adapter; provider-specific)                │
│  3. recordDeliveryState        (NotificationDelivery + Attempt history)    │
│  4. retry/sleep if FAILED and attempts remain                              │
│                                                                             │
│  Workflows: scheduled-notifications, weekly-retrospective-report            │
└─────────────────────────────────────────────────────────────────────────────┘
                              ▲                           ▲
                              │                           │
┌─────────────────────────────┴──────────┐   ┌───────────┴────────────────┐
│  PERSISTENT RECORDS (PostgreSQL,       │   │  CHANNEL ADAPTERS          │
│   source of truth)                     │   │  • in-app persistence      │
│  • NotificationOutbox                  │   │    (NotificationLog +      │
│  • NotificationDelivery                │   │     UserNotification)      │
│  • NotificationDeliveryAttempt         │   │  • browser push (optional) │
│  • PushSubscription                    │   │    (web-push, existing)    │
│  • User.notificationPreferences        │   │  • email (Resend-ready)    │
│  • NotificationConfig (school-level)   │   │  • WhatsApp (provider TBD) │
└────────────────────────────────────────┘   └────────────────────────────┘

────────►  data/control flow        - - - -►  read / query access
```

### 3.2 Phase descriptions

| Phase | What happens | Where |
|---|---|---|
| **Business operation** | Controller validates, mutates DB, writes outbox row in same `$transaction` | Express controller/service |
| **Outbox claim & publish** | Independent publisher claims pending rows (`FOR UPDATE SKIP LOCKED`), publishes to Inngest with deterministic event ID, marks published | Backend polling loop |
| **Event processing** | Inngest validates event, resolves registry/audience/policy, creates delivery records, fans out to channel workflows | Inngest `process-notification-event` |
| **Channel delivery** | Per-channel adapter renders + sends + records state; independent retries | Inngest `deliver-channel-notification` |
| **In-app persistence** | `NotificationLog` + `UserNotification` created regardless of push outcome | In-app adapter (reuses existing service) |
| **Browser push** | Optional attempt via `PushSubscription`; failure never blocks in-app | In-app adapter (existing `web-push`) |

---

## 4. Event Contract (Gate vs PreferenceCategory) & Examples

### 4.1 Refined event contract

`gate` and `preferenceCategory` are independent concepts:

| Field | Type | Meaning |
|---|---|---|
| `eventId` | string (UUID) | Stable, generated at the business-operation boundary |
| `eventType` | string | e.g. `FEE_INVOICE_CREATED`, `PASSWORD_CHANGED` |
| `gate` | `'SERVICE_GATE' \| 'FEATURE_GATE'` | Classification: essential account/security vs operational |
| `preferenceCategory` | string | User-facing preference toggle: `fees`, `notices`, `assignments`, `account`, `security`, `billing`, `attendance`, `academics`, `reports`, `system` |
| `schoolId` | string \| null | Tenant ID; null for platform-level (SUPER_ADMIN) events |
| `entity` | `{ type, id }` | Lightweight entity reference (no full DB objects) |
| `actor` | `{ userId?, role?, name?, schoolId? }` | Actor; `userId`/`role` nullable for system events |
| `metadata` | object | Small, PII-minimized, JSON-serializable |
| `occurredAt` | string (ISO 8601 UTC) | When the event occurred |

### 4.2 Actor field nullability

- `actor.userId`: **nullable**. System-generated events (cron, scheduled reports, subscription expiry checks) have no human actor.
- `actor.role`: **nullable**. Use `'SYSTEM'` (a virtual role value, not in Prisma `UserRole` enum) for system actors; never invent a new Prisma role.
- `actor.name`: **optional**, PII-minimized display name.
- `actor.schoolId`: **nullable**. Platform events have `schoolId = null`.

### 4.3 SUPER_ADMIN / platform events

- Platform-level events have `schoolId = null`.
- Audience resolution for `schoolId = null` targets **SUPER_ADMIN** users only (who have `schoolId = null` in the `User` model). No school-level tenant assumption is applied.
- School-scoped events always have a non-null `schoolId` and are resolved within that school only.

### 4.4 Representative examples

**Example A — Feature Gate: `FEE_INVOICE_CREATED`**
```json
{
  "eventId": "evt_111",
  "eventType": "FEE_INVOICE_CREATED",
  "gate": "FEATURE_GATE",
  "preferenceCategory": "fees",
  "schoolId": "sch_abc",
  "entity": { "type": "invoice", "id": "inv_xyz" },
  "actor": { "userId": "usr_admin", "role": "ADMIN", "schoolId": "sch_abc" },
  "metadata": { "invoiceNumber": "INV-2026-0042", "totalAmountPaise": 15000 },
  "occurredAt": "2026-12-27T09:00:00.000Z"
}
```

**Example B — Service Gate: `PASSWORD_CHANGED`**
```json
{
  "eventId": "evt_222",
  "eventType": "PASSWORD_CHANGED",
  "gate": "SERVICE_GATE",
  "preferenceCategory": "security",
  "schoolId": "sch_abc",
  "entity": { "type": "user", "id": "usr_affected" },
  "actor": { "userId": "usr_affected", "role": "STUDENT", "schoolId": "sch_abc" },
  "metadata": {},
  "occurredAt": "2026-12-27T10:15:00.000Z"
}
```

**Example C — Platform event: `BUG_REPORTED` (no schoolId)**
```json
{
  "eventId": "evt_333",
  "eventType": "BUG_REPORTED",
  "gate": "SERVICE_GATE",
  "preferenceCategory": "system",
  "schoolId": null,
  "entity": { "type": "bug", "id": "bug_7" },
  "actor": { "userId": "usr_reporter", "role": "TEACHER", "schoolId": "sch_abc" },
  "metadata": {},
  "occurredAt": "2026-12-27T11:00:00.000Z"
}
```

**Example D — System-generated: `SUBSCRIPTION_EXPIRED` (system actor)**
```json
{
  "eventId": "evt_444",
  "eventType": "SUBSCRIPTION_EXPIRED",
  "gate": "SERVICE_GATE",
  "preferenceCategory": "billing",
  "schoolId": "sch_abc",
  "entity": { "type": "school", "id": "sch_abc" },
  "actor": { "userId": null, "role": "SYSTEM", "schoolId": "sch_abc" },
  "metadata": {},
  "occurredAt": "2026-12-28T00:00:00.000Z"
}
```

### 4.5 Consistency with Prisma role enum

Actor `role` values must be drawn from the existing `UserRole` enum (`SUPER_ADMIN`, `ADMIN`, `TEACHER`, `STUDENT`, `ACCOUNTS`) plus the virtual `'SYSTEM'` for system actors. **No `Parent` role is assumed** (it does not exist in the schema).

---

## 5. Policy Evaluation Flow — Explicit Precedence

### 5.1 Evaluation order (explicit, secure)

For every `(recipient, channel)` pair, conditions are evaluated in this exact order. The first DENY short-circuits with its reason. Recipient eligibility and tenant isolation are **always** checked first and **never** bypassed.

| # | Condition | Check | Deny reason | Bypassable? |
|---|---|---|---|---|
| 1 | **Recipient eligibility & tenant isolation** | `recipient.user.schoolId === event.schoolId` (or platform event → SUPER_ADMIN); `isActive === true`; `isArchived === false`; role in `UserRole` | `ineligible_recipient`, `tenant_mismatch` | **Never** |
| 2 | **Event-level channel eligibility** | `channel` is in event's `supportedChannels` (registry) | `channel_not_eligible` | No |
| 3 | **Platform-level channel availability & kill switch** | Channel globally enabled; emergency kill switch not engaged | `platform_disabled`, `kill_switch_engaged` | No (platform safety) |
| 4 | **Subscription entitlement** (where applicable) | WhatsApp: school has active subscription + plan includes WhatsApp. In-app & Email: never subscription-restricted | `subscription_not_entitled` | No |
| 5 | **School-level channel configuration** | School config channel enabled | `school_config_disabled` | No |
| 6 | **Service Gate vs Feature Gate rules** | Service Gate: essential, not subscription-gated, bypasses user preferences. Feature Gate: subject to preferences. | (affects step 7 only) | N/A |
| 7 | **User notification preferences** (where applicable) | Feature Gate: respect `preferenceCategory` toggle. Service Gate: bypass (essential). | `user_preference_disabled` | Service Gate bypasses |

**Result:** `ALLOW` only if all conditions pass; otherwise `DENY` with the first matching reason and condition index.

### 5.2 Service Gate email — clarified behavior

| Question | Answer |
|---|---|
| Restricted by subscription plans? | **No.** Service Gate email is never subscription-gated. |
| Suppressed by ordinary user preferences? | **No.** Service Gate bypasses user preference toggles (step 7). |
| Can school-level config disable Service Gate email? | **Yes**, via school-level channel configuration (step 5) — a school may turn off email entirely. This is a school policy decision, not a user preference. |
| Can emergency platform kill switch disable it? | **Yes.** Platform-level kill switch (step 3) takes precedence over everything except recipient eligibility/tenant isolation. |
| Can it bypass recipient eligibility or tenant isolation? | **Never.** Step 1 is always enforced first. |

### 5.3 Channel-specific rules (reaffirmed)

- **In-app:** Never subscription-restricted. Persisted regardless of push outcome.
- **WhatsApp:** Subscription-gated (step 4).
- **Email:** Service Gate vs Feature Gate distinction as above.

---

## 6. Persistent In-App vs Browser Push Separation

### 6.1 Responsibility split

| Responsibility | Owner | Notes |
|---|---|---|
| Persistent in-app record creation (`NotificationLog` + `UserNotification`) | **In-app adapter** | Always executed for approved in-app deliveries; independent of push. |
| Browser push delivery attempt | **In-app adapter** (push sub-component) | Optional, best-effort. Uses existing `PushSubscription` + `web-push`. |
| Push preference check | Policy evaluator / adapter | Disabled push preference → skip push attempt, but in-app record still created. |
| Missing/expired/invalid push subscription | Adapter | Logged; in-app record still created. |
| Push delivery failure | Adapter | Recorded as push-specific failure; in-app delivery status unaffected. |

### 6.2 Delivery status tracking (independent)

- **In-app delivery:** `NotificationDelivery` record tracks overall delivery (QUEUED → SENT once `NotificationLog`/`UserNotification` rows are created).
- **Push delivery:** Tracked as a sub-concern within the in-app channel delivery record (or a separate push attempt flag). A push failure does **not** change the in-app delivery outcome to FAILED if the in-app record was successfully created.
- **Push-specific failures** are recorded in `NotificationDeliveryAttempt` (provider error, 410/404 cleanup, etc.) without affecting the in-app delivery state.

### 6.3 Preservation

- Existing `GET /api/notifications`, `PUT /api/notifications/read`, push subscribe/status/unsubscribe routes, `PushSubscription`, `NotificationLog`, `UserNotification`, service worker, frontend notification UI, and `resolveNotificationRoute` remain unchanged.
- The in-app adapter wraps existing `notificationService.js` logic for persistence and push; it does not rewrite it.

---

## 7. Transactional Outbox — Publication & Recovery

### 7.1 Outbox record

```
NotificationOutbox:
  id (UUID PK)
  idempotencyKey (String, UNIQUE)          -- stable, generated at business boundary
  eventType (String)
  gate (String: SERVICE_GATE/FEATURE_GATE)
  preferenceCategory (String)
  schoolId (String?, nullable)
  payload (Json)                            -- lightweight event contract
  status (Enum: PENDING, CLAIMED, PUBLISHED, FAILED)
  claimedAt (DateTime?)
  claimedBy (String?)                       -- publisher instance id
  leaseExpiresAt (DateTime?)
  publishedAt (DateTime?)
  attempts (Int, default 0)
  lastError (String?)
  createdAt (DateTime)
  updatedAt (DateTime)
  @@index([status, createdAt])
  @@index([idempotencyKey])
```

### 7.2 Stable event IDs

- `idempotencyKey` is generated at the **business-operation boundary** (inside the controller, before the transaction commits).
- It is a deterministic hash of the business operation identity — e.g. `SHA256(eventType + entityType + entityId + sequenceIndex)` where `sequenceIndex` distinguishes multiple events of the same type for the same entity. **Never** `eventType + entityId + occurredAt` alone (same entity can legitimately produce multiple events of the same type).
- The `idempotencyKey` UNIQUE constraint prevents duplicate outbox rows for the same business operation.

### 7.3 Atomic claiming (concurrent publisher instances)

```sql
SELECT id, idempotencyKey, eventType, gate, preferenceCategory, schoolId, payload
FROM "NotificationOutbox"
WHERE status = 'PENDING'
ORDER BY createdAt ASC
FOR UPDATE SKIP LOCKED
LIMIT 10;
```

- `FOR UPDATE SKIP LOCKED` allows multiple publisher instances (multiple backend pods) to claim disjoint rows without blocking each other.
- After claiming, set `status = CLAIMED`, `claimedAt = now()`, `claimedBy = <instance-id>`, `leaseExpiresAt = now() + leaseTTL`.
- Publish to Inngest with **deterministic eventId = outbox.id** (Inngest supports specifying an event ID; this makes consumption idempotent).
- On successful Inngest acceptance: `status = PUBLISHED`, `publishedAt = now()`.
- On Inngest failure: `status = FAILED`, `lastError`, `attempts++`; retried on next poll cycle with backoff.

### 7.4 At-least-once publication with idempotent consumption

- **At-least-once:** A row is published to Inngest before being marked `PUBLISHED`. If Inngest accepts but the app crashes before marking `PUBLISHED`, the row remains `CLAIMED` (or reverts to `PENDING` after lease expiry) and is republished.
- **Idempotent consumption:** Inngest event ID = `outbox.id`. If the same event is delivered twice, Inngest deduplicates by event ID. The consumer's downstream `NotificationDelivery` records use a UNIQUE constraint on `(eventId, recipientUserId, channel)` to prevent duplicate delivery processing.

### 7.5 Lease expiration and recovery of abandoned records

- Lease TTL (e.g., 5 minutes). A publisher instance that crashes mid-publish leaves the row `CLAIMED` with an expired `leaseExpiresAt`.
- **Recovery mechanism:** A periodic cleanup step (same independent outbox publisher loop) resets `CLAIMED` rows with `leaseExpiresAt < now()` back to `PENDING`, so they can be reclaimed and republished.
- This recovery is **not** dependent on Inngest being available. If Inngest is down, the publisher simply cannot publish; rows remain `PENDING`/`CLAIMED` and are retried when Inngest recovers.

### 7.6 Independent polling mechanism (operational responsibility)

- **Mechanism:** A lightweight outbox publisher loop running inside the backend process (e.g., a `setInterval` or cron-style poller started at server startup, `NODE_ENV` independent). It polls `NotificationOutbox` every few seconds, claims rows with `FOR UPDATE SKIP LOCKED`, publishes to Inngest, and recovers expired leases.
- **Why independent:** Inngest is the **workflow orchestration layer**, not the outbox recovery mechanism. Relying on an Inngest-managed scheduled job for outbox recovery creates a circular dependency: if Inngest is unavailable, no recovery can occur. The database-backed poller is independent of Inngest availability.
- **Operational responsibility:** The backend deployment owns running this poller. It is a background task within the existing backend — no new service, no Redis, no additional infrastructure.
- **Concurrency:** Multiple backend instances each run the poller; `FOR UPDATE SKIP LOCKED` ensures disjoint claiming. No distributed lock needed beyond PostgreSQL row locks.

### 7.7 Retry, backoff, exhaustion

| Scenario | Behavior |
|---|---|
| Inngest publish transient failure | `status = FAILED`, `attempts++`, `lastError`; retried on next poll with exponential backoff |
| Retry exhaustion (max attempts, e.g. 5) | `status = FAILED` permanently; alert ops; manual intervention required |
| Inngest accepts, app crashes before `PUBLISHED` | Row stays `CLAIMED`; lease expires; reset to `PENDING`; republished (idempotent via Inngest event ID) |
| Downstream consumer failure | Inngest step retries independently; delivery record state reflects final outcome |

---

## 8. Prisma Model Proposals

### 8.1 Models to preserve (unchanged)

- `PushSubscription` — existing push subscription management.
- `NotificationLog` — existing in-app audit log (title, body, entityType, entityId, targetType, targetId, sentCount).
- `UserNotification` — existing per-user in-app read/unread record.
- `User.notificationPreferences` (Json?) — existing per-user category preferences (canonical source).

### 8.2 New models

#### NotificationConfig (school-level, one per school)

```
id (UUID PK)
schoolId (String, @unique, @relation School)
channelInAppEnabled (Boolean, default true)
channelEmailEnabled (Boolean, default true)        -- school-level email on/off
channelWhatsappEnabled (Boolean, default false)    -- optional, off by default
serviceGateEmailEnabled (Boolean, default true)    -- Service Gate email on/off at school level
createdAt, updatedAt
@@index([schoolId])
```

**Defaults:** Optional channels (email, WhatsApp) are **not** enabled by default except `serviceGateEmailEnabled` (default true, because Service Gate email is essential). `channelEmailEnabled` default `true` to preserve existing email-readiness; schools can disable. `channelWhatsappEnabled` default `false` (WhatsApp is opt-in/subscription-gated).

**Resolution of the `serviceGateEmailEnabled` contradiction:** `serviceGateEmailEnabled` is a school-level master switch for *all* email. It does **not** conflict with user preferences — user preferences apply only to Feature Gate. Service Gate email is subject to `serviceGateEmailEnabled` (school config) and platform kill switch, but **not** to user preference toggles or subscription plans.

#### NotificationDelivery (recipient-level delivery record)

```
id (UUID PK)
eventId (String)                                   -- references outbox event (not a strict FK to keep decoupled)
eventType (String)
gate (String)
preferenceCategory (String)
recipientUserId (String)
recipientSchoolId (String?)
channel (Enum: in_app, email, whatsapp)
status (Enum: QUEUED, SENDING, SENT, FAILED, SUPPRESSED)   -- internal processing state
providerStatus (Enum?: accepted, delivered, bounced, complained, failed, suppressed)  -- provider-confirmed
providerMessageId (String?)
attempts (Int, default 0)
maxAttempts (Int, default 3)
lastError (String?)
lastErrorAt (DateTime?)
sentAt (DateTime?)
confirmedAt (DateTime?)
createdAt (DateTime)
updatedAt (DateTime)
@@unique([eventId, recipientUserId, channel])      -- idempotency: one delivery per recipient per channel per event
@@index([recipientUserId, channel])
@@index([status, createdAt])
@@index([eventId])
```

**No raw provider responses or sensitive information stored.** `lastError` is a normalized, non-sensitive error string.

#### NotificationDeliveryAttempt (attempt history)

```
id (UUID PK)
deliveryId (String, @relation NotificationDelivery)
attemptNumber (Int)
providerMessageId (String?)
providerStatus (String?)                           -- normalized provider response
error (String?)                                    -- normalized, non-sensitive
occurredAt (DateTime)
createdAt (DateTime)
@@index([deliveryId, attemptNumber])
```

**Rationale for both models:** `NotificationDelivery` owns the recipient-level final state; `NotificationDeliveryAttempt` owns the per-attempt history. This avoids contradictory duplicate status fields on a single row. Attempt history is optional but useful for retry diagnostics and audit.

### 8.3 Models NOT created (avoid duplication)

- **No `NotificationPreferenceOverride` table.** `User.notificationPreferences` (existing Json?) remains the single canonical source of user preferences. Adding a structured override table duplicates an existing field without a clearly justified requirement.
- **No DB-backed `NotificationTemplate` table with versioning/editing UI.** Code-defined templates (constants in the adapter/template module) satisfy initial requirements. A template-management subsystem is introduced only if a concrete need arises (e.g., non-deploy template edits).

### 8.4 Relationships & constraints

- `NotificationDelivery.recipientUserId` → `User.id` (application-level FK; Prisma relation optional to keep decoupled).
- `NotificationDelivery.recipientSchoolId` → `School.id` for tenant scoping queries.
- `NotificationDeliveryAttempt.deliveryId` → `NotificationDelivery.id`.
- `NotificationConfig.schoolId` → `School.id` (@unique).
- No new foreign keys that could break existing migration drift; new tables are additive.

### 8.5 Indexes & retention

- `NotificationOutbox`: `(status, createdAt)` for the publisher poll loop; `idempotencyKey` unique for dedup.
- `NotificationDelivery`: `(recipientUserId, channel)` for recipient queries; `(status, createdAt)` for dashboards; `(eventId)` for event-level lookups; unique `(eventId, recipientUserId, channel)` for idempotency.
- `NotificationDeliveryAttempt`: `(deliveryId, attemptNumber)` for attempt history.
- Retention: Delivery records 90 days; outbox rows archived/deleted 30 days after publication; `NotificationLog`/`UserNotification` per existing product policy (unchanged).

---

## 9. Delivery & Attempt Lifecycle

```
QUEUED
  │ (consumer creates delivery record)
  ▼
SENDING ─────────────────────────────────────┐
  │ (adapter calls provider)                  │
  ├─ provider accepts ──────────────► SENT    │
  │       (providerStatus=accepted)           │
  │                                           │
  ├─ provider confirms delivered ─► SENT      │
  │       (providerStatus=delivered)          │
  │                                           │
  ├─ provider bounce/complaint ─► FAILED      │
  │       (providerStatus=bounced/complained) │
  │                                           │
  ├─ transient provider error ─► retry        │
  │       (attempts++, backoff)               │
  │                                           │
  └─ max attempts exceeded ─► FAILED          │
                                                  │
SUPPRESSED ◄─────────────────────────────────────┘
  (recipient ineligible, user pref off, etc. -- never attempted)
```

- **Internal processing states** (`QUEUED`, `SENDING`, `SENT`, `FAILED`, `SUPPRESSED`) are owned by the notification engine.
- **Provider-confirmed states** (`accepted`, `delivered`, `bounced`, `complained`, `failed`, `suppressed`) are stored in `providerStatus` on the delivery/attempt records and come from the adapter's normalized provider response.
- A `SENT` delivery means the engine handed it to the provider successfully; `delivered` means the provider confirmed end-user receipt. The two are distinct.
- If provider succeeds but the DB update to mark `SENT` fails, the delivery remains `SENDING`; a retry/reconciliation step reads `providerMessageId` and reconciles state without re-sending (idempotent via provider message ID).

---

## 10. Resend-Ready Email Adapter Integration Points

Email infrastructure is **not** implemented here. The base architecture provides these extension points so the Resend + Inngest design can plug in without touching business modules:

| Extension point | Purpose | Where it lives |
|---|---|---|
| Email provider initialization | Resend SDK client + API key from env | `emailAdapter.js` only |
| Template rendering | HTML + plain-text email templates, variable substitution | `emailAdapter.js` / template module |
| Provider response normalization | Map Resend response to `providerStatus` (accepted/delivered/bounced/complained/failed/suppressed) | `emailAdapter.js` |
| Delivery status updates | Write `NotificationDelivery` + `NotificationDeliveryAttempt` | Channel dispatcher / consumer |
| Provider message ID tracking | Store Resend `id` in `providerMessageId` | `emailAdapter.js` |
| Webhook-driven confirmations | Resend webhooks (delivered/bounced/complained) update `providerStatus` | Future webhook handler (not implemented here) |
| Idempotency key | Pass Resend idempotency key derived from `eventId + recipientUserId + channel` | `emailAdapter.js` |

**No business module changes:** The email adapter is registered in the `ChannelAdapterRegistry`; events declare `email` in `supportedChannels` via the registry. Adding Resend requires only adapter + registry configuration, not controller changes.

---

## 11. Configuration & Preference Defaults

### 11.1 Single canonical source of truth

| Layer | Store | Scope | Purpose |
|---|---|---|---|
| User preferences | `User.notificationPreferences` (Json?, existing) | Per user × `preferenceCategory` | User opts out of Feature Gate operational noise |
| School config | `NotificationConfig` (new) | Per school × channel | School-level channel on/off; `serviceGateEmailEnabled` master switch |
| Platform | Env/config + feature flag | Global channel kill switch | Emergency platform-level disable |

### 11.2 Safe defaults

| Setting | Default | Rationale |
|---|---|---|
| `channelInAppEnabled` | `true` | In-app is core; never subscription-restricted |
| `channelEmailEnabled` | `true` | Email ready by default; school can disable |
| `channelWhatsappEnabled` | `false` | WhatsApp is opt-in + subscription-gated |
| `serviceGateEmailEnabled` | `true` | Service Gate email is essential; school can turn off all email via `channelEmailEnabled` |
| User preferences (null) | All enabled | Existing behavior: null = all defaults enabled |

### 11.3 No duplicate override table

`NotificationPreferenceOverride` is **not** added. `User.notificationPreferences` remains the single canonical source. User preferences apply only to Feature Gate (step 7 of policy). Service Gate bypasses them.

### 11.4 Templates

Code-defined templates initially (constants in the template module, keyed by `eventType + channel`). No DB template table, versioning, or editing UI unless a concrete need emerges. This avoids an unnecessary template-management subsystem.

---

## 12. Failure Handling & Idempotency Strategy

### 12.1 Idempotency layers

| Layer | Mechanism |
|---|---|
| Outbox publication | `idempotencyKey` UNIQUE constraint on `NotificationOutbox` |
| Inngest consumption | Deterministic Inngest event ID = `outbox.id` |
| Delivery processing | UNIQUE `(eventId, recipientUserId, channel)` on `NotificationDelivery` |
| Channel retry | `NotificationDeliveryAttempt` history + `attempts` counter; skip if already `SENT`/`FAILED` |
| Provider-level | Provider idempotency key (Resend) derived from `eventId + recipientUserId + channel` |

### 12.2 Retry policy

| Aspect | Policy |
|---|---|
| Per-channel retries | Independent; one channel's retry does not block another |
| Max attempts | 3 per delivery (configurable) |
| Backoff | Exponential (e.g., 1m, 5m, 30m) via Inngest `step.sleep` |
| Retry exhaustion | `FAILED`, `lastError` recorded; ops alert; no silent drop |
| In-app persistence failure | Non-fatal; logged; does not block push or other channels |
| Push failure | Recorded in attempt history; in-app delivery still `SENT` |

### 12.3 Provider success, DB update failure

If the provider accepts/sends but the DB update to `SENT` fails:
- Delivery remains `SENDING` with `providerMessageId` recorded.
- A reconciliation step (or retry) reads `providerMessageId`, checks provider status if needed, and reconciles to `SENT` without re-sending.
- Idempotency key prevents duplicate provider calls.

### 12.4 Failure isolation

Dispatcher invokes channels in parallel (Inngest fan-out or `Promise.allSettled` semantics). A WhatsApp failure never prevents Email or In-App. Each channel's state is recorded independently.

---

## 13. Edge-Case Behavior

| Edge case | Behavior |
|---|---|
| User disabled/deleted | Recipient eligibility (step 1) excludes `isActive=false` or `isArchived=true`. No delivery record created. |
| User changes preferences mid-processing | Policy is evaluated at resolution time; if preference flips mid-flight, the in-flight delivery may still complete (at-least-once), but subsequent events respect the new preference. No rollback of sent notifications. |
| School archived / subscription expired mid-delivery | Tenant isolation (step 1) checks school status; WhatsApp (step 4) re-checks subscription. In-app (step 4 skip) still delivered if school config allows. |
| Provider success, DB update fails | Delivery stays `SENDING`; reconciliation via `providerMessageId`; no re-send. |
| Recipient has no push subscription | In-app record created (`SENT`); push attempt skipped; no error to user. |
| Recipient in different school | Tenant mismatch (step 1) → `DENY`; no delivery. |
| Platform event, no schoolId | `schoolId = null`; audience = SUPER_ADMINs only; no school-level config/preference assumptions applied. |
| Multiple same-type events for same entity | `idempotencyKey` includes sequence index → distinct outbox rows → distinct deliveries (legitimate, not duplicates). |
| One channel fails, another succeeds | Independent per-channel state; success channel `SENT`, failure channel `FAILED`/retry. |
| Push subscription expires (410/404) | Adapter cleans up stale subscription (existing behavior); in-app record unaffected. |

---

## 14. Revised Folder Structure

Only where genuinely necessary. New code under `backend/src/notifications/`; existing folders preserved untouched.

```
backend/src/
├── app.js
├── server.js
├── config/
│   ├── env.js
│   ├── features.js
│   └── notifications.js          # NEW: channel adapter registry, outbox poller config
├── controllers/
│   ├── notificationController.js    # existing (preserved)
│   ├── pushNotificationController.js # existing (preserved)
│   └── ...existing controllers (write to outbox instead of calling notify* directly)
├── middlewares/                    # existing (preserved)
├── notifications/                  # NEW domain folder
│   ├── index.js                    # exports: emitNotificationEvent, initializeNotificationEngine
│   ├── eventRegistry.js            # NEW: EventRegistry
│   ├── consumer.js                 # NEW: NotificationConsumer
│   ├── audienceResolver.js         # NEW: AudienceResolver
│   ├── policyEvaluator.js          # NEW: PolicyEvaluator (explicit precedence)
│   ├── dispatcher.js               # NEW: ChannelDispatcher
│   ├── outbox/                     # NEW
│   │   ├── repository.js           # NEW: NotificationOutbox CRUD + claiming
│   │   └── publisher.js            # NEW: independent polling loop + lease recovery
│   ├── templates/                  # NEW (code-defined initially)
│   │   └── index.js                # NEW: template constants keyed by eventType+channel
│   ├── preferences/                # NEW
│   │   └── resolver.js             # NEW: school + user preference resolution
│   ├── channels/                   # NEW: channel adapters
│   │   ├── adapterInterface.js     # NEW: ChannelAdapter abstract interface
│   │   ├── inAppAdapter.js         # NEW: wraps existing notificationService.js (persistence + push)
│   │   ├── emailAdapter.js         # NEW: Resend-ready extension points (not implemented)
│   │   └── whatsappAdapter.js      # NEW: placeholder (provider TBD)
│   ├── workflows/                  # NEW: Inngest workflow definitions
│   │   ├── processNotificationEvent.js
│   │   ├── deliverChannelNotification.js
│   │   ├── scheduledNotifications.js
│   │   └── weeklyRetrospectiveReport.js
│   ├── inngest.js                  # NEW: Inngest client + event functions
│   ├── types.js                    # NEW: event contract, policy, delivery types
│   └── errors.js                   # NEW: notification-specific errors
├── services/
│   ├── notificationService.js       # EXISTING (preserved — web-push core)
│   └── ...
├── routes/                         # existing (preserved)
├── validators/                     # existing (preserved)
├── workflows/                      # existing (Error_Reporting_System.json — preserved)
│   └── Error_Reporting_System.json
├── utils/                          # existing (preserved)
└── errors/                         # existing (preserved)
```

**Rule:** `notifications/channels/inAppAdapter.js` is the only module importing `web-push`/`notificationService.js`. No other module imports channel providers.

---

## 15. Testing Requirements

### 15.1 Unit tests

| Component | Coverage |
|---|---|
| `eventRegistry.js` | Lookup by eventType; gate/preferenceCategory separation; unknown eventType safe default |
| `audienceResolver.js` | All strategies; tenant isolation; inactive/archived filtered; SUPER_ADMIN without school assumption; no Parent role |
| `policyEvaluator.js` | **All 7 conditions in order**; step 1 never bypassed; Service Gate bypasses user prefs but not eligibility/tenant; WhatsApp subscription-gated; in-app never subscription-restricted; kill switch precedence |
| `dispatcher.js` | Parallel fan-out; one channel failure doesn't block another |
| `outbox/repository.js` | `FOR UPDATE SKIP LOCKED` claiming; `idempotencyKey` uniqueness; lease expiry reset to PENDING |
| Template manager | Variable validation; HTML + plain-text; unknown variables → empty string |

### 15.2 Integration tests

- **Outbox → Inngest end-to-end:** Business transaction writes outbox → publisher claims → Inngest event fires → consumer processes → delivery records created.
- **Idempotency:** Same `idempotencyKey` twice → one outbox row; same Inngest event ID twice → one delivery.
- **Lease recovery:** Claim row, expire lease manually → row reset to PENDING → republished.
- **Concurrent publishers:** Two poller instances claim disjoint rows via `FOR UPDATE SKIP LOCKED`.
- **Push failure doesn't block in-app:** Mock push provider throws → `NotificationLog`/`UserNotification` still created; delivery `SENT`; push attempt recorded as failed.
- **Multi-tenancy:** School A event never produces deliveries for School B users.
- **Service Gate email bypasses user prefs:** User with all prefs off still receives Service Gate email (subject to school config/kill switch).
- **WhatsApp subscription-gated:** Expired subscription → WhatsApp `DENY`; in-app still `ALLOW`.
- **Retry exhaustion:** Failing mock provider → 3 attempts → `FAILED`, alert.

### 15.3 Preservation tests (existing functionality must continue)

- `GET /api/notifications` list, pagination, unread count.
- `PUT /api/notifications/read` mark-as-read.
- Push subscribe/status/unsubscribe routes; SSRF-safe endpoint validation.
- Existing 6 notification events still produce `NotificationLog` + `UserNotification` records (now via outbox → consumer → inAppAdapter).
- All 20 existing backend test files pass.

### 15.4 Test location

- Backend: `backend/tests/*.test.js` (existing `node --test` pattern).
- New: `backend/tests/notifications/*.test.js`.

---

## 16. Architectural Decisions Changed & Why

| # | Decision | Original | Refined | Why |
|---|---|---|---|---|
| 1 | Event contract | Single `category` field | Separate `gate` (SERVICE_GATE/FEATURE_GATE) and `preferenceCategory` | `category` conflated classification with user-facing preference toggles |
| 2 | Policy precedence | Service Gate checked before recipient eligibility | Recipient eligibility + tenant isolation first (step 1), never bypassed | Security: Service Gate must not bypass recipient/tenant checks |
| 3 | In-app vs push | Combined under one adapter responsibility | Persistent in-app (`NotificationLog`/`UserNotification`) independent of push; push optional | Disabled push/missing sub/push failure must never prevent in-app visibility |
| 4 | Delivery models | `NotificationDelivery` + `ChannelDeliveryState` (overlapping) | `NotificationDelivery` + `NotificationDeliveryAttempt` (recipient state vs attempt history) | Eliminates contradictory duplicate status fields |
| 5 | Outbox recovery | Inngest-managed scheduled publisher | Independent backend poller with `FOR UPDATE SKIP LOCKED` + lease recovery | Avoids circular dependency: Inngest unavailable must not block outbox recovery |
| 6 | Idempotency key | `eventType + entityId + occurredAt` | Deterministic hash with sequence index at business boundary | Same entity can legitimately produce multiple same-type events |
| 7 | Preference store | `User.notificationPreferences` + proposed `NotificationPreferenceOverride` | `User.notificationPreferences` only (single canonical source) | Avoids duplicating an existing field without justified need |
| 8 | Templates | DB-backed `NotificationTemplate` with versioning | Code-defined templates initially | Avoids unnecessary template-management subsystem without concrete need |
| 9 | Service Gate email | Ambiguous school-config behavior | Clarified: school config can disable all email; Service Gate bypasses user prefs & subscription; kill switch takes precedence; never bypasses eligibility/tenant | Removes ambiguity around essential communications |

---

## 17. Final Assessment

### 17.1 Is the refined architecture internally consistent?

**Yes.** All core decisions are preserved and the eight gaps are closed:

- `gate` and `preferenceCategory` are distinct and consistently used throughout the event contract, policy, and preferences.
- Policy precedence is explicit, with recipient eligibility and tenant isolation first and never bypassed.
- In-app persistence is decoupled from push, with independent status tracking.
- The outbox has atomic claiming, lease recovery, deterministic Inngest event IDs, and an independent publisher (no circular Inngest dependency).
- Delivery models separate recipient-level state from attempt history and provider-confirmed states.
- Resend extension points exist without implementing Resend infrastructure.
- Configuration defaults are safe, with a single canonical preference source.
- Edge cases are explicitly defined.

### 17.2 Is it ready for the dedicated Resend + Inngest design exercise?

**Yes.** The architecture provides clear email adapter extension points (provider init, template rendering, response normalization, status updates, message ID tracking, webhook confirmations, idempotency keys). The Resend design can proceed by implementing `emailAdapter.js` and registering it in the `ChannelAdapterRegistry`, with no business module changes.

### 17.3 Remaining decisions requiring your approval

1. **Outbox publisher scheduling interval and lease TTL** (e.g., poll every 5–10 seconds, lease TTL 5 minutes) — operational tuning.
2. **Email provider selection** (Resend vs alternative) and SMTP fallback — deferred to the Resend design exercise.
3. **Max delivery attempts and backoff schedule** (default 3 attempts, exponential 1m/5m/30m) — tunable.
4. **Whether `channelEmailEnabled` defaults to `true` or `false`** for new schools (currently proposed `true`).
5. **Whether WhatsApp provider selection (Twilio/MSG91/Gupshup) should be pre-decided** or left to the adapter implementation phase.

### 17.4 Unresolved technical risks

| Risk | Mitigation |
|---|---|
| Inngest event ID determinism — depends on Inngest supporting client-specified event IDs | Verify Inngest API supports `id` on publish; fallback to Inngest-generated ID + outbox.id correlation in payload |
| `FOR UPDATE SKIP LOCKED` compatibility with existing Prisma migration drift | Use raw SQL via `$queryRawUnsafe` or Prisma transaction; new tables are additive, no existing schema changes |
| Outbox publisher running in multiple backend instances without a leader election | `FOR UPDATE SKIP LOCKED` handles disjoint claiming; no leader needed |
| Service Gate email bypassing user preferences could be perceived as ignoring user consent | Documented as essential account/security communication; school-level `channelEmailEnabled` and platform kill switch remain as opt-out controls |
| Code-defined templates may later need non-deploy edits | Template DB table can be added later without breaking the adapter interface |

---

**End of refined architecture.** This document remains a planning artifact. No application code, Prisma schema, migrations, environment variables, or deployment configuration has been modified.

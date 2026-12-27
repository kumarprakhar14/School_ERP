# SchoolChakra — Centralized Notification Architecture

**Proposal Status:** Architecture & Implementation Planning Only  
**Scope:** Backend notification engine (Inngest Cloud + PostgreSQL + Prisma)  
**Constraint:** No application code, Prisma schema, or configuration changes are made during this task.  
**Source of Truth:** Existing codebase + `NOTIFICATION_AUDIT_REPORT.md` (code-grounded event audit)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [High-Level Architecture Diagram](#2-high-level-architecture-diagram)
3. [End-to-End Notification Lifecycle](#3-end-to-end-notification-lifecycle)
4. [Component Responsibilities & Boundaries](#4-component-responsibilities--boundaries)
5. [Event Contract & Representative Examples](#5-event-contract--representative-examples)
6. [Event Registry Design](#6-event-registry-design)
7. [Audience-Resolution Strategy](#7-audience-resolution-strategy)
8. [Policy Evaluation Logic](#8-policy-evaluation-logic)
9. [Channel Adapter Interface](#9-channel-adapter-interface)
10. [Inngest Workflow Design](#10-inngest-workflow-design)
11. [Proposed Prisma Database Models & Relationships](#11-proposed-prisma-database-models--relationships)
12. [Transactional Outbox Implementation Strategy](#12-transactional-outbox-implementation-strategy)
13. [Template & Preference Architecture](#13-template--preference-architecture)
14. [Error Handling, Retry & Idempotency Strategy](#14-error-handling-retry--idempotency-strategy)
15. [Security & Multi-Tenancy Considerations](#15-security--multi-tenancy-considerations)
16. [Recommended Backend Folder Structure](#16-recommended-backend-folder-structure)
17. [Testing Strategy](#17-testing-strategy)
18. [Phased Implementation Roadmap](#18-phased-implementation-roadmap)
19. [Events Approved / Deferred / Excluded](#19-events-approved-deferred-excluded)
20. [Assumptions Verified Against Source Code](#20-assumptions-verified-against-source-code)

---

## 1. Executive Summary

SchoolChakra currently has a **fragmented, channel-coupled notification implementation**:

- Only **Browser Push** and **in-app** (`UserNotification`) exist.
- Six controllers (`noticeController`, `assignmentController`, `feeController`, `paymentController`) call `notificationService.js` directly ("fire-and-forget"), embedding recipient logic, channel selection, and message text inside business modules.
- Preferences cover only 3 categories (`notices`, `assignments`, `fees`) stored as `User.notificationPreferences Json?`.
- No email, WhatsApp, or scheduled notification capability exists.
- ~46 expected notification events are missing entirely (19 Service Gate + 29 Feature Gate per the audit report).

This proposal designs a **centralized, channel-agnostic notification engine** where business modules emit standardized events and the engine independently decides recipients, permissions, channels, and message rendering. The design:

- Preserves the existing Web Push + in-app implementation untouched (integrated as an existing channel adapter).
- Uses **Inngest Cloud** as the background workflow orchestration layer (no new queue infrastructure like Redis).
- Keeps **PostgreSQL as the source of truth** for all notification records, with a **transactional outbox** for the business-transaction → event handoff.
- Is **extensible**: adding a channel or event type requires no changes to business modules or the central consumer.

---

## 2. High-Level Architecture Diagram

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│  BUSINESS MODULES (existing Express controllers / services)                  │
│  • noticeController   • feeController   • userController                     │
│  • attendanceController  • schoolController  • billing/service               │
│                                                                              │
│  ACTION: emit NotificationEvent (after successful DB transaction)            │
│        └─► writes to NotificationOutbox (same Prisma $transaction)           │
└──────────────────────────────────────────────────────────────────────────────┘
                              │  same DB transaction (outbox pattern)
                              ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│  TRANSACTIONAL OUTBOX (PostgreSQL table: NotificationOutbox)                 │
│  • idempotencyKey, eventType, category, payload, status, createdAt, ...      │
│  • published flag → consumed by Inngest event source (polling/webhook)       │
└──────────────────────────────────────────────────────────────────────────────┘
                              │  Inngest event: "app/notification.event"
                              ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│  INNGEST CLOUD — Background Workflow Orchestration                           │
│                                                                              │
│  ┌─────────────────┐      ┌──────────────────┐      ┌─────────────────┐     │
│  │ 1. ProcessEvent │────►│ 2. ResolvePolicy │────►│ 3. DeliverChannel│     │
│  │    Workflow     │      │    (per user·ch) │      │    Workflow     │     │
│  │  - validate     │      │  - allow/deny    │      │  - per channel  │     │
│  │  - registry def │      │  - reason        │      │  - adapter call │     │
│  │  - audience     │      └──────────────────┘      │  - status record│     │
│  │    resolution   │                                └─────────────────┘     │
│  └─────────────────┘                                   │  ▼                  │
│                                                       │  ┌─────────────┐     │
│                                                       │  │ Adapters  │     │
│                                                       │  │ InApp     │     │
│                                                       │  │ Email     │     │
│                                                       │  │ WhatsApp  │     │
│                                                       │  └─────────────┘     │
└──────────────────────────────────────────────────────────────────────────────┘
                              ▲                  ▲
                              │                  │
┌─────────────────────────────┴──────────┐   ┌────┴──────────────────────────┐
│  READ MODEL (existing, preserved)      │   │  REGISTRY / CONFIG (source)   │
│  • PushSubscription                    │   │  • EventRegistry (events)     │
│  • NotificationLog                     │   │  • NotificationConfig (school)│
│  • UserNotification                    │   │  • ChannelAdapterRegistry     │
│  • User.notificationPreferences        │   │  • NotificationTemplate       │
└────────────────────────────────────────┘   └───────────────────────────────┘

Key: ────────►  data/control flow        - - - -►  read / query access
```

**Guiding principle:** Business modules know *what happened* (event). The engine decides *who, whether, which channel, and how*. No business module imports a channel provider or prepares channel-specific payloads.

---

## 3. End-to-End Notification Lifecycle

A single notification flows through these stages:

### Phase 1 — Business Operation (HTTP request)
1. Business controller validates input, enforces tenant/RBAC/feature gates, performs the business mutation inside a Prisma `$transaction`.
2. Inside the **same transaction**, the controller (or a thin service wrapper) inserts a row into `NotificationOutbox` with:
   - `eventType` (e.g. `FEE_INVOICE_CREATED`)
   - `category` (`SERVICE_GATE` / `FEATURE_GATE`)
   - `payload` (lightweight JSON — eventId, entity ref, actor, metadata, occurredAt)
   - `idempotencyKey` (deterministic hash of event + entity to prevent duplicates)
   - `status = PENDING`
3. Transaction commits. Business response returns to client. **No notification logic blocks the response.**

### Phase 2 — Outbox Publication (background)
4. A lightweight outbox publisher (Inngest event source / scheduled step) reads `NotificationOutbox` rows where `published = false`, ordered by `createdAt`.
5. Publishes each as an Inngest event `app/notification.event.{eventType}`.
6. Marks row `published = true, publishedAt = now()`.

### Phase 3 — Event Processing (Inngest Workflow: `process-notification-event`)
7. **Validate** the incoming event against the registry's required payload schema (Zod).
8. **Resolve** event definition from `EventRegistry` (category, supported channels, audience resolver, templates, default channel config).
9. **Resolve audience** via `AudienceResolver` → list of `{userId, schoolId, role, ...}` recipient candidates.
10. **Evaluate policy** per `(recipient, channel)` via `PolicyEvaluator` → explicit `ALLOW` / `DENY` + reason.
11. **Generate delivery instructions**: for each allowed `(recipient, channel)`, create a `NotificationDelivery` record (`status = QUEUED`) and enqueue channel-specific Inngest steps.

### Phase 4 — Channel Delivery (Inngest Workflow: `deliver-channel-notification`)
12. Per channel, an independent Inngest step calls the registered `ChannelAdapter`.
13. Adapter formats message (template + variables), calls provider, handles errors, reports status.
14. `NotificationDelivery` updated: `SENT` / `FAILED` + `providerMessageId` + `providerResponse` + `attempts`.
15. `ChannelDeliveryState` records per-channel state for idempotency/retry.

### Phase 5 — In-App Persistence (existing capability preserved)
16. For the **in-app channel**, the existing `notificationService.js` flow is reused:
    - `NotificationLog` created (title, body, entityType, entityId, targetType, targetId, sentCount).
    - `UserNotification` rows created per recipient (`isRead = false`).
    - Push subscriptions (`PushSubscription`) used for web-push delivery.
    - Service worker / frontend notification UI unchanged.

---

## 4. Component Responsibilities & Boundaries

| Component | Responsibility | Forbidden Concerns |
|---|---|---|
| **Event Producers** (business controllers/services) | Emit `NotificationEvent` after successful business operation; write `NotificationOutbox` row in same DB transaction. | Deciding recipients, checking permissions, preparing channel messages, calling providers, importing channel adapters. |
| **Event Registry** | Central definition of every event: id, category, description, channels, audience resolver, templates, payload schema, default config. | Event-specific conditionals in the engine; business logic. |
| **Notification Consumer** (central orchestrator) | Validate event → resolve definition → resolve audience → evaluate policy → generate delivery instructions → dispatch channel workflows → record state. | Channel provider details; message formatting; business rules. |
| **Audience Resolver** | Resolve recipient candidates (individual, role, section, entity-associated, configurable groups). | Policy decisions; channel formatting; provider calls. |
| **Policy Evaluator** | Return explicit `ALLOW`/`DENY` + reason per `(recipient, channel)` across 6 independent conditions. | Audience resolution; channel formatting. |
| **Channel Dispatcher** | Accept approved delivery instructions; route to registered channel adapters; isolate failures per channel. | Message content; provider credentials (adapter-owned). |
| **Channel Adapters** (InApp, Email, WhatsApp) | Channel-specific formatting, template rendering, provider communication, error handling, status reporting. | Core engine logic; recipient resolution; policy. |
| **Outbox Publisher** | Read unpublished outbox rows; publish to Inngest; mark published. | Event processing logic. |

**Boundary rule:** The consumer and policy evaluator never import a channel provider (no `nodemailer`, `twilio`, `web-push` inside core). Providers live only inside adapters.

---

## 5. Event Contract & Representative Examples

### 5.1 Standardized Event Contract (emitted by producers)

```ts
interface NotificationEvent {
  // Identity
  eventId: string;              // UUID, client-generated or server-generated
  eventType: string;            // e.g. "FEE_INVOICE_CREATED", "USER_CREATED"
  category: 'SERVICE_GATE' | 'FEATURE_GATE';
  schoolId: string | null;      // null for SUPER_ADMIN/platform events (e.g. BUG_REPORTED)
  
  // Entity reference (lightweight, no full DB objects)
  entity: {
    type: string;               // "invoice", "user", "school", "notice", "assignment", "section"
    id: string;                 // UUID of the referenced entity
  };
  
  // Actor
  actor: {
    userId: string;
    role: UserRole;             // SUPER_ADMIN | ADMIN | TEACHER | STUDENT | ACCOUNTS
    schoolId?: string;
    name?: string;              // optional display name, PII-minimized
  };
  
  // Contextual metadata (small, JSON-serializable, no large objects)
  metadata: Record<string, unknown>;   // e.g. { invoiceNumber, totalAmountPaise, dueDate, sectionName }
  
  // Timing
  occurredAt: string;           // ISO 8601 UTC
}
```

**PII minimization rules:**
- Never include full user objects, passwords, UTRs, screenshot URLs, or raw payment details in `metadata`.
- Include only identifiers + display-safe fields needed for rendering (e.g. invoice number, amount in paise, section name, notice title).
- Actor `name` is optional; prefer `userId` + `role`.

### 5.2 Representative Examples

**Example A — Feature Gate: `FEE_INVOICE_CREATED`**
```json
{
  "eventId": "evt_111...",
  "eventType": "FEE_INVOICE_CREATED",
  "category": "FEATURE_GATE",
  "schoolId": "sch_abc",
  "entity": { "type": "invoice", "id": "inv_xyz" },
  "actor": { "userId": "usr_admin", "role": "ADMIN", "schoolId": "sch_abc", "name": "School Admin" },
  "metadata": { "invoiceNumber": "INV-2026-0042", "totalAmountPaise": 15000, "month": 6, "year": 2026 },
  "occurredAt": "2026-12-27T09:00:00.000Z"
}
```

**Example B — Service Gate: `USER_CREATED`**
```json
{
  "eventId": "evt_222...",
  "eventType": "USER_CREATED",
  "category": "SERVICE_GATE",
  "schoolId": "sch_abc",
  "entity": { "type": "user", "id": "usr_new" },
  "actor": { "userId": "usr_admin", "role": "ADMIN", "schoolId": "sch_abc" },
  "metadata": { "role": "TEACHER", "erpId": "T001" },
  "occurredAt": "2026-12-27T09:05:00.000Z"
}
```

**Example C — Service Gate: `PASSWORD_CHANGED`**
```json
{
  "eventId": "evt_333...",
  "eventType": "PASSWORD_CHANGED",
  "category": "SERVICE_GATE",
  "schoolId": "sch_abc",
  "entity": { "type": "user", "id": "usr_affected" },
  "actor": { "userId": "usr_affected", "role": "STUDENT", "schoolId": "sch_abc" },
  "metadata": {},
  "occurredAt": "2026-12-27T10:15:00.000Z"
}
```

**Example D — Scheduled: Weekly Retrospective Report**
```json
{
  "eventId": "evt_444...",
  "eventType": "WEEKLY_RETROSPECTIVE_REPORT",
  "category": "FEATURE_GATE",
  "schoolId": "sch_abc",
  "entity": { "type": "school", "id": "sch_abc" },
  "actor": { "userId": null, "role": "SYSTEM", "schoolId": "sch_abc" },
  "metadata": { "weekStart": "2026-12-21", "weekEnd": "2026-12-27", "reportUrl": "/reports/weekly" },
  "occurredAt": "2026-12-28T00:00:00.000Z"
}
```

---

## 6. Event Registry Design

The registry is the single source of truth for event definitions. It replaces event-specific conditionals scattered through business modules.

### 6.1 Registry Entry Schema

```ts
interface EventDefinition {
  eventId: string;                          // e.g. "FEE_INVOICE_CREATED"
  category: 'SERVICE_GATE' | 'FEATURE_GATE';
  description: string;
  supportedChannels: Channel[];             // ['in_app', 'email', 'whatsapp']
  audienceResolver: string;                 // resolver name key (see Section 7)
  templateIds: Record<Channel, string>;     // channel → template id
  payloadSchema: ZodSchema;                 // validation schema for metadata
  defaultChannelConfig: {                   // per-channel defaults, overridable by school config
    in_app?: { enabledByDefault: true, respectPreference: true };
    email?: { enabledByDefault: false, respectPreference: true };
    whatsapp?: { enabledByDefault: false, respectPreference: true };
  };
  // Policy hints (resolved by PolicyEvaluator, not hardcoded here)
  requiresSubscription?: Channel[];         // channels that need active subscription (e.g. ['whatsapp'])
  isEssentialServiceGate?: boolean;         // if true, never blocked by user prefs (Service Gate)
  retentionDays?: number;                   // delivery record retention override
}
```

### 6.2 Registry is Extensible Without Conditionals

Adding a new event means **registering one entry** — no `if/else` or `switch` statements in the consumer, policy evaluator, or adapters. The consumer looks up `eventRegistry[eventType]` and delegates to the registered audience resolver and channel adapters by name.

### 6.3 Initial Event Inventory (from Audit Report, filtered)

#### Existing events (preserved, integrated)
| Event ID | Category | Channels | Audience Resolver | Notes |
|---|---|---|---|---|
| `NOTICE_CREATED` | FEATURE_GATE | in_app | schoolByRoles | Preserved |
| `ASSIGNMENT_CREATED` | FEATURE_GATE | in_app | sectionStudents | Preserved |
| `FEE_INVOICE_CREATED` | FEATURE_GATE | in_app | singleUser (student) | Preserved |
| `FEE_PAYMENT_RECORDED` | FEATURE_GATE | in_app | singleUser (student) | Preserved |
| `FEE_UPI_PAYMENT_SUBMITTED` | FEATURE_GATE | in_app | schoolByRoles [ADMIN, ACCOUNTS] | Preserved |
| `FEE_PAYMENT_VERIFIED` | FEATURE_GATE | in_app | singleUser (student) | Preserved |

#### Approved new events — Service Gate (not subscription-restricted)
| Event ID | Channels | Audience | Notes |
|---|---|---|---|
| `USER_CREATED` | in_app, email | target user + school ADMIN | Welcome + admin alert |
| `USER_ENABLED` / `USER_DISABLED` / `USER_ARCHIVED` / `USER_RESTORED` | in_app, email | affected user | Security-relevant |
| `USER_DELETED` | email | ADMIN/SUPER_ADMIN | Audit only |
| `ROLE_CHANGED` | in_app, email | affected user | Privilege change |
| `PRIMARY_TRANSFERRED` | in_app, email | old primary + new primary | Authority change |
| `PASSWORD_CHANGED` | in_app, email | affected user | Security alert — **never plaintext password** |
| `LOGIN_NEW_DEVICE` | in_app, email | logging-in user | Requires device/session tracking (future) |
| `SCHOOL_CREATED` / `DISABLED` / `ENABLED` / `ARCHIVED` / `RESTORED` | in_app, email | school ADMINs (+ SUPER_ADMIN for created) | Tenant lifecycle |
| `SUBSCRIPTION_ACTIVATED` / `FAILED` / `EXPIRED` | in_app, email | school ADMIN + ACCOUNTS | Billing continuity |
| `BUG_REPORTED` | in_app, email | SUPER_ADMIN | Platform triage |
| `BUG_STATUS_CHANGED` | in_app, email | bug reporter | Closure notification |

#### Approved new events — Feature Gate (respects config/entitlements/preferences)
| Event ID | Channels | Audience | Notes |
|---|---|---|---|
| `ASSIGNMENT_SUBMITTED` | in_app | TEACHER/ADMIN of section | |
| `NOTICE_UPDATED` / `NOTICE_DELETED` | in_app | original target roles | Information integrity |
| `FEE_INVOICE_UPDATED` / `DELETED` | in_app, email | student + ADMIN + ACCOUNTS | |
| `FEE_PAYMENT_UPDATED` / `DELETED` | in_app, email | student | |
| `FEE_IMPORT_COMPLETED` | in_app, email | ADMIN (ran import) + ACCOUNTS | **Batch into single summary** — avoid per-invoice noise |
| `STUDENT_IMPORT_COMPLETED` / `TEACHER_IMPORT_COMPLETED` | in_app | ADMIN | Batch summary |
| `CLASS_CREATED` / `SECTION_CREATED` / `SECTION_DELETED` | in_app | ADMIN, TEACHER, ACCOUNTS | |
| `TIMETABLE_ENTRY_CREATED` / `UPDATED` / `DELETED` | in_app | TEACHER, STUDENT (section), ADMIN | |
| `ACADEMIC_CALENDAR_OVERRIDE_CREATED` / `UPDATED` / `DELETED` | in_app, email | all school users | Holiday changes affect everyone |
| `REPORT_GENERATED` | in_app, email | ADMIN, ACCOUNTS | Report ready |
| `LOW_ATTENDANCE_ALERT` | in_app, email | ADMIN, TEACHER | Intervention-worthy |
| `FEE_DEFaulTER_ALERT` | in_app, email | ADMIN, ACCOUNTS, STUDENT | Payment collection |

#### Deferred / Excluded events (justified)

| Event | Decision | Justification |
|---|---|---|
| `LOGIN_NEW_DEVICE` | **Deferred** | No device/session tracking exists in codebase (audit confirms). Requires new `UserSession`/`Device` model first. |
| `ATTENDANCE_MARKED/LOCKED/SAVED/UNSAVED` | **Deferred** | Audit flags parent-facing WhatsApp intent but **no Parent role exists**. Would need recipient clarification before implementation. |
| `ATTENDANCE_AUTO_SAVED` | **Deferred** | Cron runs silently; low user value; noise risk. |
| `SUBJECT_CREATED` / `ARCHIVED` | **Deferred** | Low user-facing value; teacher/admin already in the timetable UI. |
| `PAYMENT` UPI `generateUpiUri` | **Excluded** | Not a notification-worthy state change; it's a payment initiation UI action. |
| `USER_CREATED` for SUPER_ADMIN | **Excluded** | SUPER_ADMIN has `schoolId = null`; platform onboarding handled separately. |

---

## 7. Audience-Resolution Strategy

A centralized `AudienceResolver` maps an event to a list of recipient candidates. It supports five strategies and enforces multi-tenancy, RBAC, active/disabled/archived status, and school membership.

### 7.1 Resolver Strategies

| Strategy | Semantics | Used by |
|---|---|---|
| `singleUser(userId)` | One specific user | `USER_CREATED` (target), `PASSWORD_CHANGED`, `FEE_INVOICE_CREATED` (student) |
| `schoolByRoles(schoolId, roles[])` | All active, non-archived users in school matching roles | `NOTICE_CREATED`, `FEE_UPI_PAYMENT_SUBMITTED`, `SCHOOL_DISABLED` |
| `sectionStudents(sectionId)` | All active, non-archived students in a section (via `StudentProfile`) | `ASSIGNMENT_CREATED`, `TIMETABLE_ENTRY_*` |
| `entityAssociated(entityType, entityId)` | Users linked to an entity (invoice→student, notice→author, bug→reporter) | `FEE_PAYMENT_VERIFIED`, `BUG_STATUS_CHANGED` |
| `configurableGroup(groupKey, schoolId)` | Named recipient group from school config (e.g. "billing_team" = ADMIN + ACCOUNTS) | `SUBSCRIPTION_*`, `FEE_IMPORT_COMPLETED` |
| `allSchoolUsers(schoolId)` | Every active, non-archived user in school | `ACADEMIC_CALENDAR_OVERRIDE_*` |

### 7.2 Eligibility Filters (applied to every strategy)

Every resolved candidate must pass all of:
- `user.schoolId === event.schoolId` (tenant isolation; SUPER_ADMIN school-scoped events excluded unless `schoolId` present)
- `user.isActive === true`
- `user.isArchived === false`
- `user.role` is one of the five valid roles (`SUPER_ADMIN`, `ADMIN`, `TEACHER`, `STUDENT`, `ACCOUNTS`) — **no Parent role assumed**
- If targeting by section: `StudentProfile.sectionId === sectionId` and the linked user is active/non-archived

### 7.3 No Parent Role

The codebase has **no `Parent` role** (confirmed in `UserRole` enum and audit report Section 8). Parent-facing intent (attendance alerts, fee reminders) is therefore routed to `STUDENT` users or to school staff (`ADMIN`/`ACCOUNTS`), never to a nonexistent `PARENT` role. If a Parent role is added in future, the resolver gains a new strategy without changing the consumer.

### 7.4 Audience Output

```ts
interface ResolvedRecipient {
  userId: string;
  schoolId: string;
  role: UserRole;
  channels: Channel[];           // channels applicable for this recipient (pre-filtered by event)
  metadata?: Record<string, unknown>;
}
```

---

## 8. Policy Evaluation Logic

The `PolicyEvaluator` returns an explicit `ALLOW` or `DENY` (with reason) for every `(recipient, channel)` pair. Six independent conditions are evaluated; any `DENY` short-circuits with the first matching deny reason.

### 8.1 Six Conditions (independent, evaluated in order)

| # | Condition | What it checks | Gate type |
|---|---|---|---|
| 1 | Event-level channel eligibility | Is the channel in the event's `supportedChannels`? | Event |
| 2 | Platform-level policy | Is the notification channel globally enabled/disabled (kill-switch)? | Platform |
| 3 | School subscription entitlement | Does the school's plan/subscription entitle this channel? (WhatsApp only) | Subscription |
| 4 | School notification config | School-level on/off per channel & category | School config |
| 5 | User notification preferences | User-level per-category on/off | User preference |
| 6 | Recipient eligibility | Is recipient active, non-archived, same school, valid role? | Recipient |

### 8.2 Category-Specific Rules (mandated by task)

- **In-app:** Never restricted by subscription entitlement. (Condition 3 returns `ALLOW` for in_app regardless of subscription.)
- **WhatsApp:** Must respect school subscription entitlement. (Condition 3 checks `SchoolSubscription` status `ACTIVE`/`TRIAL`/`GRACE_PERIOD` + plan includes WhatsApp.)
- **Email:** Distinguishes Service Gate from Feature Gate:
  - Service Gate email: always allowed (essential account/security), not subject to user preference disable.
  - Feature Gate email: subject to school config + user preferences.
- **Service Gate essential communications:** Must not be accidentally disabled via ordinary transactional preferences. Condition 5 (user preferences) returns `ALLOW` for Service Gate events regardless of the user's category toggle (preferences apply only to Feature Gate operational noise).

### 8.3 Policy Output

```ts
interface PolicyDecision {
  allowed: boolean;
  reason?: string;           // populated only when denied, e.g. "whatsapp_not_entitled", "user_pref_disabled", "school_config_off"
  conditionIndex: number;    // which condition denied (1-6)
}
```

### 8.4 Examples

**Example 1 — WhatsApp denied (subscription expired)**
- Event: `FEE_INVOICE_CREATED`, channel: `whatsapp`
- Condition 1 (channel eligible): PASS
- Condition 2 (platform on): PASS
- Condition 3 (subscription entitlement): DENY — `school.status === 'EXPIRED'` or plan lacks WhatsApp
- Result: `DENY, "whatsapp_not_entitled"`, conditionIndex 3

**Example 2 — Feature Gate email denied by user preference**
- Event: `NOTICE_CREATED` (Feature Gate), channel: `email`, user has `notifications.preferences.notices = false`
- Condition 5 (user preference): DENY — "user_pref_disabled: notices"
- Result: `DENY`, conditionIndex 5

**Example 3 — Service Gate email allowed despite user preference off**
- Event: `PASSWORD_CHANGED` (Service Gate), channel: `email`, user has all prefs off
- Condition 5: PASS — Service Gate essential communications bypass user preference disable
- Result: `ALLOW`

**Example 4 — In-app allowed regardless of subscription**
- Event: `FEE_INVOICE_CREATED`, channel: `in_app`, school subscription EXPIRED
- Condition 3: SKIP/ALLOW — in_app never subscription-restricted
- Result: `ALLOW`

### 8.5 Separation of Concerns

- **Audience Resolver** answers "who are the candidates?" (no policy).
- **Policy Evaluator** answers "may this candidate receive this channel?" (no audience logic).
- The consumer combines: candidates × channels → policy decisions → delivery instructions.

---

## 9. Channel Adapter Interface

Each channel is an independent adapter registered in a `ChannelAdapterRegistry`. The core engine knows only the interface, never the provider.

### 9.1 Adapter Interface

```ts
type Channel = 'in_app' | 'email' | 'whatsapp';

interface ChannelAdapter {
  channel: Channel;
  // Render channel-specific message from template + variables
  render(templateId: string, variables: Record<string, unknown>): Promise<ChannelMessage>;
  // Deliver to a single recipient
  deliver(recipient: ResolvedRecipient, message: ChannelMessage): Promise<DeliveryResult>;
  // Handle provider-specific errors, return normalized status
  handleError(error: unknown): NormalizedError;
}

interface ChannelMessage {
  to: string;                  // email address / phone / userId (in_app)
  subject?: string;            // email only
  body?: string;               // plain text
  html?: string;               // email only
  whatsappTemplate?: string;   // whatsapp only
  whatsappVariables?: Record<string, unknown>;
  pushPayload?: { title, body, url };   // in_app only (reuses existing web-push shape)
}

interface DeliveryResult {
  status: 'SENT' | 'FAILED' | 'QUEUED';
  providerMessageId?: string;
  providerResponse?: unknown;
  error?: NormalizedError;
}
```

### 9.2 Per-Adapter Design

| Adapter | Responsibility | Provider (planned) | Existing capability reused |
|---|---|---|---|
| **In-App** | `NotificationLog` + `UserNotification` rows + web-push via `PushSubscription` | `web-push` (VAPID) | Existing `notificationService.js` — **preserved, not rewritten** |
| **Email** | HTML + plain-text template rendering, SMTP/API send | Resend / Nodemailer / SMTP | None (new) |
| **WhatsApp** | Template-based WhatsApp message, provider send | Twilio / MSG91 / Gupshup (provider-agnostic) | None (new) |

### 9.3 Failure Isolation

- The dispatcher invokes each channel adapter **independently** (e.g. `Promise.allSettled` across channels, or separate Inngest steps).
- A failure in WhatsApp never prevents Email or In-App from executing.
- Each channel's failure is recorded in `ChannelDeliveryState` without affecting other channels' status.

### 9.4 Provider Coupling Rule

Core engine and consumer import **zero** provider SDKs. Provider credentials, API keys, and SDK initialization live only inside adapters. This lets a provider be swapped (e.g. Twilio → MSG91) without touching the engine.

---

## 10. Inngest Workflow Design

Inngest Cloud provides durable execution, step boundaries, retries, concurrency control, and observability. PostgreSQL remains the source of truth; Inngest is orchestration only.

### 10.1 Workflows

| Workflow | Trigger | Purpose |
|---|---|---|
| `process-notification-event` | Inngest event `app/notification.event.{eventType}` | Validate, resolve registry, audience, policy, generate delivery instructions, enqueue channel steps. |
| `deliver-channel-notification` | Step invocation from process workflow (per channel) | Single-channel delivery: render → provider → record state → handle retry. |
| `scheduled-notifications` | Inngest cron (e.g. daily 00:00 IST) | Time-based events (subscription expiry warnings, attendance auto-save summary). |
| `weekly-retrospective-report` | Inngest cron (weekly, e.g. Monday 01:00 IST) | Generate weekly report, notify ADMIN/ACCOUNTS. |
| `retry-failed-deliveries` | Inngest cron / step-level retry | Re-attempt `FAILED` deliveries within retry policy. |

### 10.2 Step Boundaries (durable execution)

```
process-notification-event:
  step 1: validateEvent            (idempotent, cheap)
  step 2: resolveEventDefinition   (registry lookup)
  step 3: resolveAudience          (DB queries)
  step 4: evaluatePolicy           (per recipient × channel)
  step 5: createDeliveryRecords    (write NotificationDelivery + ChannelDeliveryState, status QUEUED)
  step 6: fanOut deliver-channel-notification  (one Inngest invocation per allowed channel, parallel)

deliver-channel-notification (per channel, retried independently):
  step 1: renderMessage            (template + variables)
  step 2: callProvider             (provider-specific; may fail)
  step 3: recordDeliveryState      (SENT/FAILED + providerMessageId + attempts)
  step 4: if FAILED and retries remain → schedule retry (Inngest step.sleep or retry-failed workflow)
```

### 10.3 Reliability Properties

- **Independent retries per channel:** Each `deliver-channel-notification` invocation has its own retry policy (e.g. 3 attempts with exponential backoff). One channel's retries don't block another.
- **Controlled concurrency:** Inngest `throttle`/`concurrency` limits per channel (e.g. WhatsApp provider rate limits).
- **Idempotent delivery:** `idempotencyKey` on `NotificationOutbox` + `ChannelDeliveryState.uniqueChannelId` (eventId + channel + recipientId) prevent duplicate delivery on retry.
- **Failure isolation:** Channel A failure does not affect Channel B. `Promise.allSettled` semantics.
- **Workflow observability:** Inngest traces every step; statuses visible in Inngest dashboard; delivery states queryable in PostgreSQL (`ChannelDeliveryState`).
- **Scheduled execution:** `scheduled-notifications` and `weekly-retrospective-report` use Inngest cron (no `node-cron` dependency; no new infra).

### 10.4 Inngest Is NOT Source of Truth

- Inngest holds only transient execution state (step statuses, retries).
- All durable notification records live in PostgreSQL: `NotificationOutbox`, `NotificationDelivery`, `ChannelDeliveryState`, `NotificationLog`, `UserNotification`.
- If Inngest is temporarily unavailable, outbox rows remain `published = false` and are picked up when the publisher resumes.

---

## 11. Proposed Prisma Database Models & Relationships

**Existing models preserved & reused:** `PushSubscription`, `NotificationLog`, `UserNotification`, `User.notificationPreferences` (Json?). These are **not duplicated**.

**New models** (proposed additions — described conceptually; schema edits are out of scope for this task):

### 11.1 New Models

```
NotificationConfig (school-level config)
  id, schoolId (@unique, @relation School),
  channelInAppEnabled Boolean @default(true),
  channelEmailEnabled Boolean @default(true),
  channelWhatsappEnabled Boolean @default(true),
  serviceGateEmailEnabled Boolean @default(true),   // Service Gate email always on
  featureGateEmailEnabled Boolean @default(true),
  createdAt, updatedAt
  @@index([schoolId])

NotificationTemplate
  id, name @unique, channel Channel,
  subjectTemplate String?, bodyHtmlTemplate String, bodyTextTemplate String?,
  variables Json?,   // declared variable names + types for validation
  version Int @default(1), isActive Boolean @default(true),
  createdAt, updatedAt
  @@index([channel, isActive])

NotificationDelivery (per approved delivery instruction)
  id, eventId (indexed), eventType, category,
  recipientUserId, recipientSchoolId,
  channel Channel, status ENUM(QUEUED, SENT, FAILED, SUPPRESSED),
  templateId?, providerMessageId?, providerResponse Json?,
  attempts Int @default(0), maxAttempts Int @default(3),
  lastErrorReason?, lastErrorAt?,
  createdAt, updatedAt, sentAt?,
  @@index([eventId]), @@index([recipientUserId, channel]), @@index([status, createdAt])

ChannelDeliveryState (idempotency + retry state per channel)
  id,
  deliveryId @relation NotificationDelivery,
  uniqueChannelId String @unique,   // hash(eventId + channel + recipientUserId)
  channel Channel,
  status ENUM(PENDING, SENT, FAILED, RETRYING, EXHAUSTED),
  attempts Int @default(0),
  nextRetryAt?,
  createdAt, updatedAt
  @@index([uniqueChannelId]), @@index([status, nextRetryAt])

NotificationOutbox (transactional outbox)
  id, idempotencyKey String @unique, eventType, category, schoolId?,
  payload Json, status ENUM(PENDING, PUBLISHED, FAILED),
  published Boolean @default(false), publishedAt?,
  attempts Int @default(0), lastError?,
  createdAt, updatedAt
  @@index([idempotencyKey]), @@index([published, createdAt]), @@index([status, createdAt])

NotificationPreferenceOverride (user-level, optional structured layer)
  id, userId, schoolId, channel Channel, eventCategory String, enabled Boolean @default(true),
  createdAt, updatedAt
  @@unique([userId, channel, eventCategory]), @@index([userId, schoolId])
```

### 11.2 Relationships & Reuse Notes

- `NotificationDelivery.recipientUserId` → `User.id` (implicit FK via application logic; Prisma relation optional).
- `NotificationDelivery.recipientSchoolId` → `School.id` for tenant scoping.
- `ChannelDeliveryState.deliveryId` → `NotificationDelivery.id`.
- `NotificationConfig.schoolId` → `School.id` (@unique, one config per school).
- `User.notificationPreferences` remains the existing `Json?` store; `NotificationPreferenceOverride` is an optional structured addition (not a replacement). The engine reads user preference from `User.notificationPreferences` first (existing behavior), falling back to defaults.

### 11.3 Indexes & Retention

- `NotificationOutbox`: index on `(published, createdAt)` for the publisher poll loop; `idempotencyKey` unique prevents duplicate publication.
- `ChannelDeliveryState`: index on `(status, nextRetryAt)` for the retry worker.
- `NotificationDelivery`: index on `(status, createdAt)` for dashboards/alerts; `(recipientUserId, channel)` for recipient-level queries.
- **Retention:** Delivery records retained 90 days (configurable); outbox rows archived/deleted after 30 days post-publication; `NotificationLog`/`UserNotification` retention per existing product policy (unchanged).

---

## 12. Transactional Outbox Implementation Strategy

### 12.1 Why an Outbox

Business controllers commit the business mutation (e.g. invoice created) and must reliably emit a notification event. A direct "call Inngest after commit" risks:
- Event published but DB transaction rolled back → orphan notification.
- DB committed but Inngest call fails → lost notification.

The outbox makes the handoff atomic: business data + outbox row commit together.

### 12.2 Implementation

1. **Inside the business `$transaction`:**
   ```js
   await prisma.$transaction(async (tx) => {
     // ... business mutation (invoice.create, etc.) ...
     await tx.notificationOutbox.create({
       data: {
         idempotencyKey: deterministicHash(eventType + entityId + occurredAt),
         eventType: 'FEE_INVOICE_CREATED',
         category: 'FEATURE_GATE',
         schoolId,
         payload: { /* lightweight event contract */ },
         status: 'PENDING',
       },
     });
   });
   ```

2. **Outbox publisher** (runs inside Inngest `scheduled-notifications` or a lightweight polling step):
   - `SELECT * FROM NotificationOutbox WHERE published = false ORDER BY createdAt LIMIT N`
   - Publish each as Inngest event `app/notification.event.{eventType}`.
   - `UPDATE NotificationOutbox SET published = true, publishedAt = now() WHERE id = ...`
   - On publish failure: `status = 'FAILED'`, `lastError`, `attempts++`; retry later.

3. **Idempotency:** `idempotencyKey` is a deterministic hash (e.g. SHA-256 of `eventType|entityType|entityId|occurredAt|schoolId`). Retrying the same business operation produces the same key → the unique constraint prevents duplicate outbox rows → no duplicate notifications.

4. **No new queue infrastructure:** The publisher is an Inngest cron/step reading PostgreSQL directly. No Redis, no RabbitMQ, no additional service.

### 12.3 Where Outbox Writes Happen

Outbox writes occur only in controllers/services that perform business mutations and are authorized to emit notifications:
- `feeController.createInvoice`, `recordPayment`, `updateInvoice`, `deleteInvoice`, `updatePayment`, `deletePayment`
- `paymentController.submitPayment`, `verifyPayment`
- `noticeController.createNotice`, `updateNotice`, `deleteNotice`
- `assignmentController.createAssignment`, `submitAssignment`
- `userController.createUser`, `updateUser`, `disableUser`, `enableUser`, `archiveUser`, `restoreUser`, `deleteUser`
- `schoolController.createSchool`, `disableSchool`, `enableSchool`, `archiveSchool`, `restoreSchool`
- `attendanceController.markAttendance`, `lockAttendance`, `unlockAttendance`, `saveAttendance`
- `classController.createClass`, `createSection`, `deleteSection`
- `timeTableController.createTimeTableEntry`, `updateTimeTableEntry`, `deleteTimeTableEntry`, `createSubject`, `deleteSubject`
- `academicCalendarController.createOverride`, `updateOverride`, `deleteOverride`
- `importController` bulk confirm stages, `feeImportService.confirmFees`
- `paymentProcessing.service` `_handleSuccessfulPayment`, `_handleFailedPayment`
- `bugController.submitBug`, `updateBugStatus`
- `cron.js` attendanceAutoSaveJob (deferred)
- `reportsController` report generation (deferred)

---

## 13. Template & Preference Architecture

### 13.1 Template Management

```
NotificationTemplate (centralized, versioned)
  - name (unique, e.g. "fee_invoice_created_email", "password_changed_whatsapp")
  - channel (in_app | email | whatsapp)
  - subjectTemplate (email only)
  - bodyHtmlTemplate (email HTML)
  - bodyTextTemplate (email plain text + WhatsApp + in-app body)
  - variables (declared schema: [{ name, type, required }])
  - version (int, increments on edit)
  - isActive (boolean)
```

- Templates are **independent of business modules and channel providers** — stored in DB, editable without code deploy.
- **Event-specific templates:** one template per `(eventType, channel)` combination, referenced by `EventDefinition.templateIds`.
- **Dynamic variables:** validated against `variables` schema before rendering; undefined variables render as empty string (never crash).
- **HTML + plain-text email:** both stored; plain-text is the fallback for clients that reject HTML.
- **Versioning:** `version` allows rollback; `isActive` toggles a template off without deletion.
- **Secure template variables:** no raw user input is interpolated without escaping; variables limited to declared schema (prevents template injection); PII fields excluded from `metadata`.

### 13.2 Preference Architecture

Preferences exist at two layers and must **not** be confused with subscription entitlements:

| Layer | Stored in | Scope | Purpose |
|---|---|---|---|
| User-level | `User.notificationPreferences` (Json?, existing) | Per user, category toggle | User opts out of operational noise |
| School-level | `NotificationConfig` (new) | Per school, channel on/off | School policy |
| Structured override (optional) | `NotificationPreferenceOverride` (new) | Per user × channel × category | Granular control |

**Preference rules:**
1. `null` preferences = all defaults enabled (existing behavior preserved).
2. User preference disables only **Feature Gate** operational categories (e.g. `notices`, `assignments`, `fees`).
3. **Service Gate essential communications bypass user preferences** — `PASSWORD_CHANGED`, `USER_DISABLED`, `PARENT` login alerts, etc. are always delivered (subject to channel eligibility and school config).
4. School-level `NotificationConfig.channelEmailEnabled = false` disables email school-wide (except Service Gate essential email if `serviceGateEmailEnabled` is on).
5. Subscription entitlement (WhatsApp) is evaluated in the policy evaluator — **separate from preferences**. A user can have WhatsApp preference on but still be denied if the school's subscription doesn't include WhatsApp.

### 13.3 Service Gate vs Feature Gate Precedence

```
For each (recipient, channel):
  1. Channel eligible for event?          → NO  → DENY (event-level)
  2. Platform channel kill-switch off?   → YES → DENY (platform)
  3. WhatsApp + school not entitled?     → YES → DENY (subscription)
  4. School channel config off?          → YES → DENY (school config)
  5. Service Gate event?                 → YES → ALLOW (essential, bypass user prefs)
  6. Feature Gate + user pref off?       → YES → DENY (user preference)
  7. Recipient ineligible?               → YES → DENY (recipient)
  → ALLOW
```

---

## 14. Error Handling, Retry & Idempotency Strategy

### 14.1 Error Classification

| Error Type | Examples | Handling |
|---|---|---|
| Transient (retryable) | Provider timeout, 5xx, network, rate limit | Retry with exponential backoff (max 3 attempts) |
| Permanent (non-retryable) | 400 bad request, invalid template, unverified email | Mark `FAILED`, no retry, alert |
| Recipient invalid | User deleted/archived after resolution | Mark `SUPPRESSED`, no retry |
| Quota exceeded | Provider daily limit | Mark `FAILED`, schedule retry after cooldown |

### 14.2 Retry Policy

- **Per-channel independent retries:** Each `ChannelDeliveryState` tracks `attempts` and `nextRetryAt`.
- **Max 3 attempts** per delivery, exponential backoff (e.g. 1m, 5m, 30m).
- **Retry exhaustion:** After max attempts, status = `EXHAUSTED`, delivery record = `FAILED`, error logged to `NotificationDelivery.lastErrorReason`. No silent drops.
- **No retry storms:** Inngest `throttle` limits concurrent retry executions.

### 14.3 Idempotency & Duplicate Prevention

| Layer | Mechanism |
|---|---|
| Outbox publication | `idempotencyKey` unique constraint prevents duplicate outbox rows for the same business event. |
| Inngest event processing | Inngest built-in idempotency keys on events. |
| Channel delivery | `ChannelDeliveryState.uniqueChannelId` (hash of eventId + channel + recipientUserId) — a delivery is attempted once per unique combination; duplicates are detected and skipped. |
| Provider-level | Providers support idempotency keys (e.g. email Idempotency-Key, WhatsApp message ID) where available. |

### 14.4 Failure Isolation

- Dispatcher runs channels in parallel (`Promise.allSettled` semantics or separate Inngest invocations).
- One channel's `FAILED` does not prevent another channel's `SENT`.
- Each channel's error is captured in its own `ChannelDeliveryState` without affecting sibling channels.

### 14.5 Delivery Audit Trail

Every delivery attempt is recorded:
- `NotificationDelivery`: one row per approved `(event, recipient, channel)` with final status.
- `ChannelDeliveryState`: per-attempt state (`PENDING` → `SENT`/`FAILED`/`RETRYING`/`EXHAUSTED`), `providerMessageId`, `lastErrorReason`, `attempts`.
- Queryable by `eventId`, `recipientUserId`, `channel`, `status`, `createdAt` for auditing and debugging.

---

## 15. Security & Multi-Tenancy Considerations

| Concern | Mitigation |
|---|---|
| **Tenant isolation** | All queries scoped by `schoolId` derived from `req.user.schoolId` (DB-authoritative via `authMiddleware`). Never trust client-supplied `schoolId`. `NotificationOutbox.schoolId`, `NotificationDelivery.recipientSchoolId`, `NotificationConfig.schoolId` all enforce scoping. |
| **Cross-school prevention** | Audience resolver filters `user.schoolId === event.schoolId`. No notification can cross tenant boundaries. SUPER_ADMIN events have `schoolId = null` and target only platform users. |
| **Recipient authorization** | Only active, non-archived users in the same school are recipients. Role checks applied. No `PARENT` role assumed. |
| **PII minimization** | Event `metadata` contains only identifiers + display-safe fields. No passwords, UTRs, screenshot URLs, or full user objects. Actor `name` optional. |
| **Secure template variables** | Variables validated against declared schema; HTML-escaped on render; no arbitrary object interpolation. |
| **Secure activation links** | Any time-bound link (e.g. account activation, password reset) uses a signed, single-use token with expiry — never plaintext temporary passwords. |
| **No plaintext temporary passwords** | Password reset/activation links are token-based URLs; passwords are never transmitted in notification payloads. |
| **Idempotency / duplicate prevention** | `idempotencyKey` (outbox) + `uniqueChannelId` (delivery state) prevent duplicate notifications on retry/replay. |
| **Provider failures** | Isolated per channel; failures recorded, retried independently, never crash the consumer. |
| **Retry exhaustion** | `EXHAUSTED` status + `lastErrorReason`; ops alert; no silent data loss. |
| **Delivery audit trail** | `NotificationDelivery` + `ChannelDeliveryState` provide full who/what/channel/when/status/audit. |
| **Data retention** | Delivery records 90 days; outbox archived after 30 days; `NotificationLog`/`UserNotification` per existing policy. |
| **Unauthorized dispatch protection** | Only the central consumer (running in Inngest, server-side) can create `NotificationDelivery` records. Business modules write only to `NotificationOutbox`. No client-accessible endpoint creates deliveries directly. |
| **Channel secrets** | Provider API keys live only inside channel adapters, loaded from environment; core engine never sees them. |

---

## 16. Recommended Backend Folder Structure

New code lives under `backend/src/notifications/` (a new domain folder), preserving existing folders untouched.

```
backend/src/
├── app.js
├── server.js
├── config/
│   ├── env.js
│   ├── features.js
│   └── notifications.js          # NEW: channel adapter registry + provider config
├── controllers/
│   ├── notificationController.js    # existing (preserved)
│   ├── pushNotificationController.js # existing (preserved)
│   └── ...existing controllers (emit events via outbox; modified in implementation phase)
├── middlewares/
│   ├── authMiddleware.js
│   ├── schoolMiddleware.js
│   ├── feature.middleware.js
│   └── ...
├── notifications/                   # NEW domain folder (notifications engine)
│   ├── index.js                     # exports: emitNotificationEvent, initializeNotificationEngine
│   ├── eventRegistry.js             # NEW: EventRegistry (event definitions)
│   ├── consumer.js                  # NEW: NotificationConsumer (orchestration)
│   ├── audienceResolver.js          # NEW: AudienceResolver (5 strategies)
│   ├── policyEvaluator.js           # NEW: PolicyEvaluator (6 conditions)
│   ├── dispatcher.js                # NEW: ChannelDispatcher
│   ├── outbox/                      # NEW
│   │   ├── repository.js            # NEW: NotificationOutbox CRUD
│   │   └── publisher.js             # NEW: publishes unpublished rows to Inngest
│   ├── templates/                   # NEW
│   │   ├── manager.js               # NEW: template loading + rendering
│   │   └── validation.js            # NEW: variable schema validation
│   ├── preferences/                 # NEW
│   │   └── resolver.js              # NEW: school + user preference resolution
│   ├── channels/                    # NEW: channel adapters
│   │   ├── adapterInterface.js      # NEW: ChannelAdapter abstract interface
│   │   ├── inAppAdapter.js          # NEW: wraps existing notificationService.js (web-push + UserNotification)
│   │   ├── emailAdapter.js          # NEW: HTML/text email (provider TBD)
│   │   └── whatsappAdapter.js       # NEW: WhatsApp templates (provider TBD)
│   ├── workflows/                   # NEW: Inngest workflow definitions
│   │   ├── processNotificationEvent.js
│   │   ├── deliverChannelNotification.js
│   │   ├── scheduledNotifications.js
│   │   ├── weeklyRetrospectiveReport.js
│   │   └── retryFailedDeliveries.js
│   ├── inngest.js                   # NEW: Inngest client + event functions
│   ├── types.js                     # NEW: event contract, policy, delivery types
│   └── errors.js                    # NEW: notification-specific errors
├── services/
│   ├── notificationService.js       # EXISTING (preserved — web-push core)
│   ├── feeImportService.js
│   ├── paymentProcessing.service.js
│   └── ...
├── routes/
│   ├── notification.routes.js       # existing (preserved)
│   ├── pushNotification.routes.js   # existing (preserved)
│   └── ...
├── validators/
│   ├── pushNotificationSchemas.js   # existing (preserved)
│   └── ...
├── workflows/                       # existing (Error_Reporting_System.json — preserved)
│   └── Error_Reporting_System.json
├── utils/
│   ├── db.js
│   ├── requestContext.js
│   └── ...
└── errors/
    └── index.js
```

**Rule:** `notifications/channels/inAppAdapter.js` is the only place that imports `web-push` / `notificationService.js`. No other module imports channel providers.

---

## 17. Testing Strategy

No code is modified during this task, but the testing strategy is defined for implementation.

### 17.1 Unit Tests (per component, independent)

| Component | What to test |
|---|---|
| `eventRegistry.js` | Lookup by eventType; returns correct category/channels/templates/audience resolver; unknown eventType → safe default (not crash). |
| `audienceResolver.js` | Each strategy returns correct recipients; filters inactive/archived/wrong-school; no Parent role assumptions; empty result handling. |
| `policyEvaluator.js` | All 6 conditions; ALLOW/DENY + reason; Service Gate bypasses user prefs; WhatsApp respects subscription; in_app never subscription-restricted; email Service vs Feature distinction. |
| `dispatcher.js` | Routes to correct adapter; `Promise.allSettled` semantics (one channel failure doesn't block another). |
| `policyEvaluator` examples | Subscription-expired WhatsApp DENY; user-pref-off Feature email DENY; Service Gate email ALLOW despite prefs off. |
| Template manager | Variable validation; HTML + plain-text rendering; unknown variables → empty string; version lookup. |
| Outbox repository | `idempotencyKey` uniqueness; publish flag flip; poll query by `published = false`. |

### 17.2 Integration Tests

- **Outbox → Inngest:** Business transaction writes outbox row; publisher picks it up; Inngest event fires; consumer processes end-to-end.
- **Full delivery flow:** Event → consumer → policy → delivery records → channel adapter (mock provider) → `NotificationDelivery` + `ChannelDeliveryState` statuses.
- **In-app channel:** `inAppAdapter` creates `NotificationLog` + `UserNotification` rows; existing `GET /api/notifications` returns them; read-state toggle works.
- **Multi-tenancy:** Event from school A never produces deliveries for school B users.
- **Idempotency:** Same `idempotencyKey` submitted twice → one outbox row, one delivery, no duplicates.
- **Retry exhaustion:** Failing mock provider → 3 attempts → `EXHAUSTED`, no fourth attempt, error recorded.

### 17.3 Preservation Tests (existing functionality)

Existing tests (`backend/tests/*.test.js`, 20 files) must continue to pass. Specifically:
- `GET /api/notifications` list + pagination + unread count.
- `PUT /api/notifications/read` mark-as-read.
- Push subscribe/status/unsubscribe routes.
- SSRF-safe endpoint validation.
- Existing 6 notification events still fire (now via outbox → consumer → inAppAdapter instead of direct `notify*` calls).

### 17.4 Where Tests Live

- Backend: `backend/tests/*.test.js` (existing pattern, `node --test`).
- New notification tests: `backend/tests/notifications/*.test.js`.
- No new test framework or infrastructure.

---

## 18. Phased Implementation Roadmap

Each phase is independently shippable. No business module is modified until the engine can consume its events.

### Phase 1 — Foundation (no business-module changes)
- Add Prisma models: `NotificationConfig`, `NotificationTemplate`, `NotificationDelivery`, `ChannelDeliveryState`, `NotificationOutbox`, `NotificationPreferenceOverride`.
- Build `EventRegistry` with existing 6 events + approved new events.
- Build `AudienceResolver`, `PolicyEvaluator`, `ChannelDispatcher`, `ChannelAdapter` interface.
- Implement `inAppAdapter` wrapping existing `notificationService.js` (web-push + `UserNotification` + `NotificationLog`).
- Implement outbox repository + publisher.
- Set up Inngest client + `process-notification-event` + `deliver-channel-notification` workflows.
- **Deliverable:** Engine can receive an outbox event and deliver via in-app only. Zero business modules changed yet.

### Phase 2 — Wire Existing Events to Outbox
- Modify the 6 existing controllers (`noticeController`, `assignmentController`, `feeController`, `paymentController`) to write to `NotificationOutbox` instead of calling `notify*` directly.
- Remove direct `notificationService` imports from those controllers (replaced by outbox write).
- **Deliverable:** Existing 6 events flow through the new engine via in-app channel. Existing behavior preserved (same `NotificationLog`/`UserNotification` records).

### Phase 3 — Email & WhatsApp Adapters
- Implement `emailAdapter` (HTML + plain-text, provider TBD).
- Implement `whatsappAdapter` (templates, provider TBD).
- Register both in `ChannelAdapterRegistry`.
- Update `EventRegistry` channel lists per event.
- **Deliverable:** Multi-channel delivery available. WhatsApp governed by subscription entitlement in policy.

### Phase 4 — Service Gate Events (new, no subscription gating)
- Wire `userController`, `schoolController`, `bugController` lifecycle/payment events to outbox.
- Implement `scheduled-notifications` workflow (subscription expiry warnings).
- **Deliverable:** Account/security/school-lifecycle notifications live.

### Phase 5 — Feature Gate Operational Events + Scheduled Reports
- Wire attendance, timetable, academic calendar, import, report events.
- Implement `weekly-retrospective-report` workflow.
- Implement `retry-failed-deliveries`.
- **Deliverable:** Full operational notification coverage per audit report.

### Phase 6 — Preferences, Templates UI & Observability
- School-level `NotificationConfig` UI (Admin settings).
- User-level preference toggles (frontend/mobile settings).
- Template management (admin UI to edit templates).
- Delivery audit dashboard + retry exhaustion alerts.
- **Deliverable:** Complete operational notification platform.

---

## 19. Events Approved / Deferred / Excluded

A summary of the audit-report inventory after filtering:

- **6 existing events** → integrated, preserved.
- **19 Service Gate events** → 17 approved (excl. `LOGIN_NEW_DEVICE` deferred, `USER_CREATED` SUPER_ADMIN excluded).
- **29 Feature Gate events** → 14 approved; attendance/timetable/subject/report events partially deferred (see Section 6.3).
- **Total approved for initial build:** ~37 event types.

---

## 20. Assumptions Verified Against Source Code

| Assumption | Verification Source |
|---|---|
| Roles are `SUPER_ADMIN, ADMIN, TEACHER, STUDENT, ACCOUNTS` (no Parent) | `schema.prisma` `UserRole` enum (line 25-31); audit report Section 8 |
| Existing notification models: `PushSubscription`, `NotificationLog`, `UserNotification`, `User.notificationPreferences Json?` | `schema.prisma` lines 512-559, 159 |
| Existing categories: `notices`, `assignments`, `fees` | `notificationService.js` lines 33-37 |
| Existing functions: `notifyUser`, `notifySchoolByRoles`, `notifySection`, `notifySchool` | `notificationService.js` lines 163-264 |
| In-app delivery = `NotificationLog` + `UserNotification` + web-push via `PushSubscription` | `notificationService.js` `_logNotification`, `_sendToSubscriptions` |
| No Inngest currently | grep found zero matches; `package.json` has no Inngest dependency |
| No email/WhatsApp anywhere | audit report Section 1.4; confirmed no provider SDKs |
| authMiddleware sets `req.user` from DB (authoritative tenant) | `backend/AGENTS.md` Section 2; `schema.prisma` User model |
| Financial amounts in integer paise | `backend/AGENTS.md` Section 3.3; `schema.prisma` `FeeInvoice.totalAmount Int`, `Payment.amount Int` |
| Subscription statuses include EXPIRED/CANCELLED/SUSPENDED | `schema.prisma` `SubscriptionStatus` enum lines 62-69 |
| `notifySchool` defined but never called | `notificationService.js` line 246; audit report Section 5 |
| Outbox pattern compatible with Prisma `$transaction` | `backend/AGENTS.md` fee routes use `prisma.$transaction` |
| Existing `workflows/` folder has `Error_Reporting_System.json` only | directory listing |
| Node ESM, Express 5, Prisma 7 | `backend/package.json`; `backend/AGENTS.md` Section 1 |

---

**End of proposal.** This document is an architecture and implementation plan. No application code, Prisma schema, or configuration has been modified.

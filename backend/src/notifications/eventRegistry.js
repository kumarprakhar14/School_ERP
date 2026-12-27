// Event registry - centralized definition of notification events
// Extensible without introducing event-specific conditionals in the engine.
// Each entry defines: eventType, gate, preferenceCategory, description,
// supportedChannels, audienceResolver strategy, templates, payload schema,
// default channel config, essential flag.

import { z } from 'zod';
import { GATE, DELIVERY_CHANNEL } from './types.js';

// Lightweight payload schemas (Zod) for validation
const BaseEventSchema = z.object({
  eventId: z.string().uuid(),
  eventType: z.string(),
  gate: z.enum([GATE.SERVICE_GATE, GATE.FEATURE_GATE]),
  preferenceCategory: z.string(),
  schoolId: z.string().nullable(),
  entity: z.object({ type: z.string(), id: z.string() }),
  actor: z.object({
    userId: z.string().nullable(),
    role: z.string().nullable(),
    name: z.string().nullable(),
    schoolId: z.string().nullable(),
  }).nullable(),
  metadata: z.record(z.unknown()).default({}),
  occurredAt: z.string().datetime(),
});

// Event-specific metadata schemas (merged with BaseEventSchema for full validation)
const FeeInvoiceCreatedSchema = BaseEventSchema.extend({
  metadata: z.object({
    invoiceNumber: z.string(),
    totalAmountPaise: z.number().int().nonnegative(),
    month: z.number().int().min(1).max(12),
    year: z.number().int().min(2000),
  }),
});

const UserCreatedSchema = BaseEventSchema.extend({
  metadata: z.object({
    role: z.string().optional(),
    erpId: z.string().optional(),
  }),
});

const PasswordChangedSchema = BaseEventSchema.extend({
  metadata: z.object({}),
});

const BugReportedSchema = BaseEventSchema.extend({
  metadata: z.object({}),
});

const SubscriptionActivatedSchema = BaseEventSchema.extend({
  metadata: z.object({
    planName: z.string().optional(),
  }),
});

const SchoolCreatedSchema = BaseEventSchema.extend({
  metadata: z.object({
    schoolName: z.string().optional(),
  }),
});

/**
 * Event registry entry definition.
 */
class EventDefinition {
  constructor({
    eventType,
    gate,
    preferenceCategory,
    description,
    supportedChannels,
    audienceResolver, // { strategy, params }
    templateIds, // { channel: templateName }
    payloadSchema = BaseEventSchema,
    defaultChannelConfig = {},
    isEssentialServiceGate = false,
    retentionDays = 90,
  }) {
    this.eventType = eventType;
    this.gate = gate;
    this.preferenceCategory = preferenceCategory;
    this.description = description;
    this.supportedChannels = supportedChannels;
    this.audienceResolver = audienceResolver;
    this.templateIds = templateIds;
    this.payloadSchema = payloadSchema;
    this.defaultChannelConfig = defaultChannelConfig;
    this.isEssentialServiceGate = isEssentialServiceGate;
    this.retentionDays = retentionDays;
  }

  /**
   * Validate event payload against schema.
   * @param {Object} payload
   * @returns {Object} { success, data?, error? }
   */
  validate(payload) {
    const result = this.payloadSchema.safeParse(payload);
    return {
      success: result.success,
      data: result.success ? result.data : undefined,
      error: result.success ? undefined : result.error.message,
    };
  }
}

// ---------------------------------------------------------------------------
// Registry: all notification events
// ---------------------------------------------------------------------------

export const EVENT_REGISTRY = {
  // ========== EXISTING EVENTS (preserved) ==========
  NOTICE_CREATED: new EventDefinition({
    eventType: 'NOTICE_CREATED',
    gate: GATE.FEATURE_GATE,
    preferenceCategory: 'notices',
    description: 'A notice is published by ADMIN or TEACHER',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP],
    audienceResolver: { strategy: 'schoolByRoles', params: { roles: ['STUDENT', 'TEACHER', 'ADMIN', 'ACCOUNTS'] } },
    templateIds: { in_app: 'notice_created' },
    defaultChannelConfig: { in_app: { enabledByDefault: true, respectPreference: true } },
    retentionDays: 90,
  }),

  ASSIGNMENT_CREATED: new EventDefinition({
    eventType: 'ASSIGNMENT_CREATED',
    gate: GATE.FEATURE_GATE,
    preferenceCategory: 'assignments',
    description: 'A teacher/admin creates a new assignment for a section',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP],
    audienceResolver: { strategy: 'sectionStudents', params: {} },
    templateIds: { in_app: 'assignment_created' },
    defaultChannelConfig: { in_app: { enabledByDefault: true, respectPreference: true } },
    retentionDays: 90,
  }),

  FEE_INVOICE_CREATED: new EventDefinition({
    eventType: 'FEE_INVOICE_CREATED',
    gate: GATE.FEATURE_GATE,
    preferenceCategory: 'fees',
    description: 'An ADMIN/ACCOUNTS user generates a fee invoice for a student',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'entityAssociated', params: { entityType: 'invoice', entityId: '${entity.id}' } },
    templateIds: { in_app: 'fee_invoice_created', email: 'fee_invoice_created' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: true },
      email: { enabledByDefault: true, respectPreference: true },
    },
    payloadSchema: FeeInvoiceCreatedSchema,
    retentionDays: 90,
  }),

  FEE_PAYMENT_RECORDED: new EventDefinition({
    eventType: 'FEE_PAYMENT_RECORDED',
    gate: GATE.FEATURE_GATE,
    preferenceCategory: 'fees',
    description: 'ADMIN/ACCOUNTS records a manual payment against an invoice',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'entityAssociated', params: { entityType: 'payment', entityId: '${entity.id}' } },
    templateIds: { in_app: 'fee_payment_recorded', email: 'fee_payment_recorded' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: true },
      email: { enabledByDefault: true, respectPreference: true },
    },
    retentionDays: 90,
  }),

  FEE_UPI_PAYMENT_SUBMITTED: new EventDefinition({
    eventType: 'FEE_UPI_PAYMENT_SUBMITTED',
    gate: GATE.FEATURE_GATE,
    preferenceCategory: 'fees',
    description: 'Student submits a UPI payment proof (UTR + screenshot)',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP],
    audienceResolver: { strategy: 'schoolByRoles', params: { roles: ['ADMIN', 'ACCOUNTS'] } },
    templateIds: { in_app: 'fee_upi_payment_submitted' },
    defaultChannelConfig: { in_app: { enabledByDefault: true, respectPreference: true } },
    retentionDays: 90,
  }),

  FEE_PAYMENT_VERIFIED: new EventDefinition({
    eventType: 'FEE_PAYMENT_VERIFIED',
    gate: GATE.FEATURE_GATE,
    preferenceCategory: 'fees',
    description: 'ADMIN/ACCOUNTS approves or rejects a pending UPI payment',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'entityAssociated', params: { entityType: 'payment', entityId: '${entity.id}' } },
    templateIds: { in_app: 'fee_payment_verified', email: 'fee_payment_verified' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: true },
      email: { enabledByDefault: true, respectPreference: true },
    },
    retentionDays: 90,
  }),

  // ========== SERVICE GATE EVENTS (not subscription-restricted) ==========
  USER_CREATED: new EventDefinition({
    eventType: 'USER_CREATED',
    gate: GATE.SERVICE_GATE,
    preferenceCategory: 'account',
    description: 'A new user (student/teacher/admin/account) is created in a school',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'singleUser', params: { userId: '${entity.id}' } },
    templateIds: { in_app: 'user_created', email: 'user_created' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: false },
      email: { enabledByDefault: true, respectPreference: false },
    },
    isEssentialServiceGate: true,
    payloadSchema: UserCreatedSchema,
    retentionDays: 90,
  }),

  PASSWORD_CHANGED: new EventDefinition({
    eventType: 'PASSWORD_CHANGED',
    gate: GATE.SERVICE_GATE,
    preferenceCategory: 'security',
    description: 'A user changes their password — security alert',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'singleUser', params: { userId: '${entity.id}' } },
    templateIds: { in_app: 'password_changed', email: 'password_changed' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: false },
      email: { enabledByDefault: true, respectPreference: false },
    },
    isEssentialServiceGate: true,
    payloadSchema: PasswordChangedSchema,
    retentionDays: 90,
  }),

  USER_DISABLED: new EventDefinition({
    eventType: 'USER_DISABLED',
    gate: GATE.SERVICE_GATE,
    preferenceCategory: 'account',
    description: 'A user account is disabled',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'singleUser', params: { userId: '${entity.id}' } },
    templateIds: { in_app: 'user_disabled', email: 'user_disabled' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: false },
      email: { enabledByDefault: true, respectPreference: false },
    },
    isEssentialServiceGate: true,
    retentionDays: 90,
  }),

  USER_ENABLED: new EventDefinition({
    eventType: 'USER_ENABLED',
    gate: GATE.SERVICE_GATE,
    preferenceCategory: 'account',
    description: 'A disabled user account is re-enabled',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'singleUser', params: { userId: '${entity.id}' } },
    templateIds: { in_app: 'user_enabled', email: 'user_enabled' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: false },
      email: { enabledByDefault: true, respectPreference: false },
    },
    isEssentialServiceGate: true,
    retentionDays: 90,
  }),

  ROLE_CHANGED: new EventDefinition({
    eventType: 'ROLE_CHANGED',
    gate: GATE.SERVICE_GATE,
    preferenceCategory: 'account',
    description: "A user's role is changed",
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'singleUser', params: { userId: '${entity.id}' } },
    templateIds: { in_app: 'role_changed', email: 'role_changed' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: false },
      email: { enabledByDefault: true, respectPreference: false },
    },
    isEssentialServiceGate: true,
    retentionDays: 90,
  }),

  SCHOOL_CREATED: new EventDefinition({
    eventType: 'SCHOOL_CREATED',
    gate: GATE.SERVICE_GATE,
    preferenceCategory: 'system',
    description: 'A new tenant school is onboarded',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'configurableGroup', params: { groupKey: 'school_admins' } },
    templateIds: { in_app: 'school_created', email: 'school_created' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: false },
      email: { enabledByDefault: true, respectPreference: false },
    },
    isEssentialServiceGate: true,
    payloadSchema: SchoolCreatedSchema,
    retentionDays: 90,
  }),

  SUBSCRIPTION_ACTIVATED: new EventDefinition({
    eventType: 'SUBSCRIPTION_ACTIVATED',
    gate: GATE.SERVICE_GATE,
    preferenceCategory: 'billing',
    description: 'Billing subscription payment succeeds',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'configurableGroup', params: { groupKey: 'billing_team' } },
    templateIds: { in_app: 'subscription_activated', email: 'subscription_activated' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: false },
      email: { enabledByDefault: true, respectPreference: false },
    },
    isEssentialServiceGate: true,
    payloadSchema: SubscriptionActivatedSchema,
    retentionDays: 90,
  }),

  SUBSCRIPTION_FAILED: new EventDefinition({
    eventType: 'SUBSCRIPTION_FAILED',
    gate: GATE.SERVICE_GATE,
    preferenceCategory: 'billing',
    description: 'Billing subscription payment fails',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'configurableGroup', params: { groupKey: 'billing_team' } },
    templateIds: { in_app: 'subscription_failed', email: 'subscription_failed' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: false },
      email: { enabledByDefault: true, respectPreference: false },
    },
    isEssentialServiceGate: true,
    retentionDays: 90,
  }),

  BUG_REPORTED: new EventDefinition({
    eventType: 'BUG_REPORTED',
    gate: GATE.SERVICE_GATE,
    preferenceCategory: 'system',
    description: 'A user submits a bug report',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'entityAssociated', params: { entityType: 'bug', entityId: '${entity.id}' } },
    templateIds: { in_app: 'bug_reported', email: 'bug_reported' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: false },
      email: { enabledByDefault: true, respectPreference: false },
    },
    isEssentialServiceGate: true,
    payloadSchema: BugReportedSchema,
    retentionDays: 90,
  }),

  // ========== FEATURE GATE EVENTS (respect config + preferences) ==========
  NOTICE_UPDATED: new EventDefinition({
    eventType: 'NOTICE_UPDATED',
    gate: GATE.FEATURE_GATE,
    preferenceCategory: 'notices',
    description: "A notice's title/content/targetRoles is modified",
    supportedChannels: [DELIVERY_CHANNEL.IN_APP],
    audienceResolver: { strategy: 'schoolByRoles', params: { roles: ['STUDENT', 'TEACHER', 'ADMIN', 'ACCOUNTS'] } },
    templateIds: { in_app: 'notice_updated' },
    defaultChannelConfig: { in_app: { enabledByDefault: true, respectPreference: true } },
    retentionDays: 90,
  }),

  ASSIGNMENT_SUBMITTED: new EventDefinition({
    eventType: 'ASSIGNMENT_SUBMITTED',
    gate: GATE.FEATURE_GATE,
    preferenceCategory: 'assignments',
    description: 'A student submits an assignment',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP],
    audienceResolver: { strategy: 'schoolByRoles', params: { roles: ['TEACHER', 'ADMIN'] } },
    templateIds: { in_app: 'assignment_submitted' },
    defaultChannelConfig: { in_app: { enabledByDefault: true, respectPreference: true } },
    retentionDays: 90,
  }),

  FEE_INVOICE_UPDATED: new EventDefinition({
    eventType: 'FEE_INVOICE_UPDATED',
    gate: GATE.FEATURE_GATE,
    preferenceCategory: 'fees',
    description: 'Invoice amount/month/due date is modified',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'entityAssociated', params: { entityType: 'invoice', entityId: '${entity.id}' } },
    templateIds: { in_app: 'fee_invoice_updated', email: 'fee_invoice_updated' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: true },
      email: { enabledByDefault: true, respectPreference: true },
    },
    retentionDays: 90,
  }),

  WEEKLY_RETROSPECTIVE_REPORT: new EventDefinition({
    eventType: 'WEEKLY_RETROSPECTIVE_REPORT',
    gate: GATE.FEATURE_GATE,
    preferenceCategory: 'reports',
    description: 'Weekly retrospective report is ready',
    supportedChannels: [DELIVERY_CHANNEL.IN_APP, DELIVERY_CHANNEL.EMAIL],
    audienceResolver: { strategy: 'schoolByRoles', params: { roles: ['ADMIN', 'ACCOUNTS'] } },
    templateIds: { in_app: 'weekly_retrospective', email: 'weekly_retrospective' },
    defaultChannelConfig: {
      in_app: { enabledByDefault: true, respectPreference: true },
      email: { enabledByDefault: true, respectPreference: true },
    },
    retentionDays: 30,
  }),
};

/**
 * Look up an event definition by eventType.
 * @param {string} eventType
 * @returns {EventDefinition|undefined}
 */
export function getEventDefinition(eventType) {
  return EVENT_REGISTRY[eventType];
}

/**
 * List all registered event types.
 * @returns {string[]}
 */
export function listEventTypes() {
  return Object.keys(EVENT_REGISTRY);
}

/**
 * Check if an event type is registered.
 * @param {string} eventType
 * @returns {boolean}
 */
export function isEventRegistered(eventType) {
  return eventType in EVENT_REGISTRY;
}

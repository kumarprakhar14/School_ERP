// Notification engine types
export const GATE = {
  SERVICE_GATE: 'SERVICE_GATE',
  FEATURE_GATE: 'FEATURE_GATE',
};

export const DELIVERY_CHANNEL = {
  IN_APP: 'in_app',
  EMAIL: 'email',
  WHATSAPP: 'whatsapp',
};

export const OUTBOX_STATUS = {
  PENDING: 'PENDING',
  CLAIMED: 'CLAIMED',
  PUBLISHED: 'PUBLISHED',
  FAILED: 'FAILED',
  PERMANENTLY_FAILED: 'PERMANENTLY_FAILED',
};

export const DELIVERY_STATUS = {
  QUEUED: 'QUEUED',
  SENDING: 'SENDING',
  SENT: 'SENT',
  FAILED: 'FAILED',
  SUPPRESSED: 'SUPPRESSED',
};

// Standardized event contract emitted by business modules
export class NotificationEvent {
  constructor({
    eventId,
    eventType,
    gate,
    preferenceCategory,
    schoolId,
    entity,
    actor,
    metadata = {},
    occurredAt = new Date().toISOString(),
  }) {
    this.eventId = eventId;
    this.eventType = eventType;
    this.gate = gate;
    this.preferenceCategory = preferenceCategory;
    this.schoolId = schoolId ?? null;
    this.entity = entity; // { type, id }
    this.actor = actor; // { userId?, role?, name?, schoolId? }
    this.metadata = metadata;
    this.occurredAt = occurredAt;
  }

  toPayload() {
    return {
      eventId: this.eventId,
      eventType: this.eventType,
      gate: this.gate,
      preferenceCategory: this.preferenceCategory,
      schoolId: this.schoolId,
      entity: this.entity,
      actor: this.actor,
      metadata: this.metadata,
      occurredAt: this.occurredAt,
    };
  }
}

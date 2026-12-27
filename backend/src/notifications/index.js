// Notification engine index - public exports
export { emitNotificationEvent, generateIdempotencyKey } from './outbox/repository.js';
export { startOutboxPublisher, stopOutboxPublisher, isOutboxPublisherRunning } from './outbox/publisher.js';
import { startOutboxPublisher } from './outbox/publisher.js';

/** Convenience initializer (starts the outbox publisher loop). */
export function initializeNotificationEngine(options = {}) {
  return startOutboxPublisher(options);
}

// Re-export types
export { GATE, DELIVERY_CHANNEL, OUTBOX_STATUS, DELIVERY_STATUS, NotificationEvent } from './types.js';

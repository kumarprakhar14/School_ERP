// Notification engine index - public exports
export { emitNotificationEvent } from './outbox/repository.js';
export { startOutboxPublisher, stopOutboxPublisher, isOutboxPublisherRunning } from './outbox/publisher.js';
export { initializeNotificationEngine } from './index.js';

// Re-export types
export { GATE, DELIVERY_CHANNEL, OUTBOX_STATUS, DELIVERY_STATUS, NotificationEvent } from './types.js';

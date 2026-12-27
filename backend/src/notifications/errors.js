// Notification engine errors
export class NotificationError extends Error {
  constructor(message, code = 'NOTIFICATION_ERROR', statusCode = 500) {
    super(message);
    this.name = 'NotificationError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class OutboxError extends NotificationError {
  constructor(message, cause) {
    super(message, 'OUTBOX_ERROR', 500);
    this.cause = cause;
  }
}

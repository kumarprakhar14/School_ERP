// In-app channel adapter - wraps the existing notificationService
// (NotificationLog + UserNotification rows + Web Push to subscriptions).
// This restores the pre-outbox behaviour that controllers relied on via
// notifyUser/notifySchoolByRoles/notifySection, now per-recipient.
import { notifyUser } from '../../services/notificationService.js';

// Entity types notificationService.resolveEntityUrl understands.
const ENTITY_TYPE_MAP = {
  notice: 'notice',
  assignment: 'assignment',
  invoice: 'invoice',
  payment: 'payment',
};

function titleCaseWords(s) {
  return s.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Build the legacy {title, body, category} push payload for an event.
 * Pure function (unit-testable without DB/web-push).
 */
export function buildInAppMessage(event) {
  const category = event.preferenceCategory || 'notices';
  const md = event.metadata || {};
  const subject = md.title || md.invoiceNumber || md.schoolName || md.className || md.sectionName || md.subjectName || '';
  const titles = {
    NOTICE_CREATED: '📢 New Notice Published',
    NOTICE_UPDATED: '📢 Notice Updated',
    NOTICE_DELETED: 'Notice Removed',
    ASSIGNMENT_CREATED: '📝 New Assignment',
    ASSIGNMENT_SUBMITTED: 'Assignment Submitted',
    FEE_INVOICE_CREATED: 'Fee Invoice Generated',
    FEE_INVOICE_UPDATED: 'Fee Invoice Updated',
    FEE_INVOICE_DELETED: 'Fee Invoice Removed',
    FEE_PAYMENT_RECORDED: 'Payment Recorded',
    FEE_PAYMENT_UPDATED: 'Payment Updated',
    FEE_PAYMENT_DELETED: 'Payment Removed',
    FEE_UPI_PAYMENT_SUBMITTED: 'New UPI Payment Submitted',
    FEE_PAYMENT_VERIFIED: 'Payment Verified',
    USER_CREATED: 'Account Created',
    PASSWORD_CHANGED: 'Password Changed',
    USER_DISABLED: 'Account Disabled',
    USER_ENABLED: 'Account Enabled',
    USER_ARCHIVED: 'Account Archived',
    USER_RESTORED: 'Account Restored',
    USER_DELETED: 'Account Deleted',
    ROLE_CHANGED: 'Role Changed',
    PRIMARY_TRANSFERRED: 'Primary Admin Transferred',
    SCHOOL_CREATED: 'New School Onboarded',
    SCHOOL_DISABLED: 'School Disabled',
    SCHOOL_ENABLED: 'School Enabled',
    SCHOOL_ARCHIVED: 'School Archived',
    SCHOOL_RESTORED: 'School Restored',
    BUG_REPORTED: 'Bug Report Submitted',
    BUG_STATUS_CHANGED: 'Bug Status Updated',
    ATTENDANCE_MARKED: 'Attendance Marked',
    ATTENDANCE_LOCKED: 'Attendance Locked',
    ATTENDANCE_UNLOCKED: 'Attendance Unlocked',
    ATTENDANCE_SAVED: 'Attendance Saved',
  };
  const title = titles[event.eventType] || titleCaseWords(event.eventType || 'Notification');
  const body = subject
    ? `${subject} — tap to view details.`
    : 'Tap to view details.';
  // SERVICE_GATE is never user-configurable: always bypass preferences,
  // at this layer and inside notificationService (see _bypassesPreferences).
  const bypassPreferences = event.gate === 'SERVICE_GATE';
  return { title, body, category, gate: event.gate, bypassPreferences };
}

/**
 * ChannelAdapter interface: deliver({recipient, event, school, attemptNumber})
 * NotificationService failures are non-fatal to the caller: notifyUser
 * already swallows log failures, and push sends use allSettled internally.
 */
export async function deliverInApp({ recipient, event }) {
  if (!recipient?.userId) {
    return {
      status: 'SKIPPED',
      reason: 'no_recipient',
      providerMessageId: null,
      providerStatus: null,
      error: { code: 'NO_RECIPIENT', message: 'No recipient userId', retryable: false },
    };
  }
  const payload = buildInAppMessage(event);
  const entityType = ENTITY_TYPE_MAP[event.entity?.type] || event.entity?.type || undefined;
  await notifyUser(recipient.userId, payload, {
    entityType,
    entityId: event.entity?.id,
    // Shared per-event key: every recipient of this event reuses ONE
    // NotificationLog row (see _logNotification shared-log mode).
    eventId: event.eventId || undefined,
    bypassPreferences: event.gate === 'SERVICE_GATE',
  });
  return {
    status: 'SENT',
    providerMessageId: null,
    providerStatus: 'logged',
    message: payload,
  };
}

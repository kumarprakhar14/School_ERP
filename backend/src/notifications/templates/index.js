// Email template infrastructure - code-defined templates (no DB table)
// All templates are pure functions: (variables) => { html, text, subject }
// No database queries, no business logic inside templates.

import { formatINR, formatDateIST, formatDateTimeIST } from '../formatters.js';
import { config } from '../../config/env.js';

/** Escape user-supplied values interpolated into HTML email markup. */
export function escapeHtml(value) {
  if (value == null) return '';
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// ---------------------------------------------------------------------------
// Shared layout
// ---------------------------------------------------------------------------

/**
 * Wraps email body in a shared HTML layout with school branding.
 * Variables expected: { body, schoolName, brandColor, appName, year, unsubscribeUrl? }
 */
export function layoutHtml({ body, schoolName = 'SchoolChakra', brandColor = '#3b82f6', appName = 'SchoolChakra', year = new Date().getFullYear(), unsubscribeUrl }) {
  const safeSchoolName = escapeHtml(schoolName);
  const safeAppName = escapeHtml(appName);
  const safeBrandColor = escapeHtml(brandColor);
  const unsubscribeHtml = unsubscribeUrl
    ? `<p style="font-size:12px;color:#666;">You received this email because you are associated with ${safeSchoolName}. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#666;">Unsubscribe</a></p>`
    : `<p style="font-size:12px;color:#666;">You received this email from ${safeAppName}.</p>`;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeAppName} Notification</title>
</head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;background:#f3f4f6;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td align="center" style="background:${safeBrandColor};padding:24px;">
              <h1 style="margin:0;font-size:20px;color:#ffffff;font-weight:600;">${safeSchoolName}</h1>
              <p style="margin:4px 0 0;font-size:12px;color:#e0e7ff;">${safeAppName}</p>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:24px;color:#1f2937;font-size:14px;line-height:1.6;">
              ${body}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td align="center" style="padding:20px;font-size:12px;color:#9ca3af;background:#f9fafb;">
              ${unsubscribeHtml}
              <p style="margin:4px 0 0;">© ${year} ${safeAppName}. All rights reserved.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;
}

/**
 * Plain-text version of the layout.
 */
export function layoutText({ body, schoolName = 'SchoolChakra', appName = 'SchoolChakra', unsubscribeUrl }) {
  const lines = [
    `${schoolName} — ${appName}`,
    '',
    body,
    '',
    unsubscribeUrl ? `You received this email because you are associated with ${schoolName}. Unsubscribe: ${unsubscribeUrl}` : `You received this email from ${appName}.`,
    `© ${new Date().getFullYear()} ${appName}. All rights reserved.`,
  ];
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Reusable components
// ---------------------------------------------------------------------------

export function buttonHtml({ text, url, brandColor = '#3b82f6' }) {
  return `<a href="${escapeHtml(url)}" style="display:inline-block;background:${escapeHtml(brandColor)};color:#ffffff;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:600;">${escapeHtml(text)}</a>`;
}

export function dividerHtml() {
  return `<hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0;">`;
}

// ---------------------------------------------------------------------------
// Event-specific templates
// ---------------------------------------------------------------------------

/**
 * PASSWORD_CHANGED — Service Gate, security alert
 */
export function passwordChangedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'User'},</p>
<p>Your password was recently changed for your ${vars.schoolName} account.</p>
<p>If you did not make this change, please contact your school administrator immediately.</p>
${buttonHtml({ text: 'Secure Your Account', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#dc2626' })}
${dividerHtml()}
<p style="font-size:12px;color:#666;">Changed by: ${vars.actorName || 'Unknown'} (${vars.actorRole || 'Unknown role'})</p>
<p style="font-size:12px;color:#666;">When: ${vars.changedAt || vars.occurredAt || ''}</p>
`;
}

export function passwordChangedText(vars) {
  return [
    `Hello ${vars.recipientName || 'User'}`,
    `Your password was recently changed for your ${vars.schoolName} account.`,
    'If you did not make this change, please contact your school administrator immediately.',
    '',
    `Action: ${vars.actionUrl || '#'}`,
    '',
    `Changed by: ${vars.actorName || 'Unknown'} (${vars.actorRole || 'Unknown role'})`,
    `When: ${vars.changedAt || vars.occurredAt || ''}`,
  ].join('\n');
}

/**
 * FEE_INVOICE_CREATED — Feature Gate, preferenceCategory: fees
 */
export function feeInvoiceCreatedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'Student'},</p>
<p>A new fee invoice has been generated for you at ${vars.schoolName}.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;">
  <tr><td style="padding:8px 0;"><strong>Invoice Number:</strong></td><td style="padding:8px 0;text-align:right;">${vars.invoiceNumber}</td></tr>
  <tr><td style="padding:8px 0;"><strong>Amount:</strong></td><td style="padding:8px 0;text-align:right;">${vars.amount}</td></tr>
  <tr><td style="padding:8px 0;"><strong>Due Date:</strong></td><td style="padding:8px 0;text-align:right;">${vars.dueDate}</td></tr>
</table>
${buttonHtml({ text: 'View Invoice', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
<p style="font-size:12px;color:#666;">Issued by: ${vars.actorName || 'School Admin'}</p>
`;
}

export function feeInvoiceCreatedText(vars) {
  return [
    `Hello ${vars.recipientName || 'Student'}`,
    `A new fee invoice has been generated for you at ${vars.schoolName}.`,
    '',
    `Invoice Number: ${vars.invoiceNumber}`,
    `Amount: ${vars.amount}`,
    `Due Date: ${vars.dueDate}`,
    '',
    `View Invoice: ${vars.actionUrl || '#'}`,
    '',
    `Issued by: ${vars.actorName || 'School Admin'}`,
  ].join('\n');
}

/**
 * USER_CREATED — Service Gate, preferenceCategory: account
 */
export function userCreatedHtml(vars) {
  return `
<p>Welcome to ${vars.schoolName}, ${vars.recipientName || 'User'}!</p>
<p>Your account has been created with the role <strong>${vars.role}</strong>.</p>
<p>You can now log in to access your dashboard and school resources.</p>
${buttonHtml({ text: 'Log In', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
<p style="font-size:12px;color:#666;">Created by: ${vars.actorName || 'Administrator'}</p>
`;
}

export function userCreatedText(vars) {
  return [
    `Welcome to ${vars.schoolName}, ${vars.recipientName || 'User'}!`,
    `Your account has been created with the role ${vars.role}.`,
    `You can now log in to access your dashboard and school resources.`,
    '',
    `Log In: ${vars.actionUrl || '#'}`,
    '',
    `Created by: ${vars.actorName || 'Administrator'}`,
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Template registry
// ---------------------------------------------------------------------------

/**
 * Registry mapping eventType + channel to template render functions.
 * Each entry: { html: (vars) => string, text: (vars) => string, subject: string | ((vars) => string) }
 */
export const EMAIL_TEMPLATES = {
  'PASSWORD_CHANGED': {
    html: passwordChangedHtml,
    text: passwordChangedText,
    subject: (vars) => `Password Changed — ${vars.schoolName}`,
  },
  'FEE_INVOICE_CREATED': {
    html: feeInvoiceCreatedHtml,
    text: feeInvoiceCreatedText,
    subject: (vars) => `New Fee Invoice — ${vars.invoiceNumber}`,
  },
  'USER_CREATED': {
    html: userCreatedHtml,
    text: userCreatedText,
    subject: (vars) => `Welcome to ${vars.schoolName}`,
  },

  // ========== Service Gate Email Templates ==========
  USER_DISABLED: {
    html: userStatusHtml('disabled'),
    text: userStatusText('disabled'),
    subject: (vars) => `Account Disabled — ${vars.schoolName}`,
  },
  USER_ENABLED: {
    html: userStatusHtml('enabled'),
    text: userStatusText('enabled'),
    subject: (vars) => `Account Enabled — ${vars.schoolName}`,
  },
  USER_ARCHIVED: {
    html: userStatusHtml('archived'),
    text: userStatusText('archived'),
    subject: (vars) => `Account Archived — ${vars.schoolName}`,
  },
  USER_RESTORED: {
    html: userStatusHtml('restored'),
    text: userStatusText('restored'),
    subject: (vars) => `Account Restored — ${vars.schoolName}`,
  },
  USER_DELETED: {
    html: userDeletedHtml,
    text: userDeletedText,
    subject: (vars) => `Account Deleted — ${vars.schoolName}`,
  },
  ROLE_CHANGED: {
    html: roleChangedHtml,
    text: roleChangedText,
    subject: (vars) => `Role Changed — ${vars.schoolName}`,
  },
  PRIMARY_TRANSFERRED: {
    html: primaryTransferredHtml,
    text: primaryTransferredText,
    subject: (vars) => `Primary Status Transferred — ${vars.schoolName}`,
  },
  SCHOOL_CREATED: {
    html: schoolLifecycleHtml('created'),
    text: schoolLifecycleText('created'),
    subject: (vars) => `School Created — ${vars.schoolName}`,
  },
  SCHOOL_DISABLED: {
    html: schoolLifecycleHtml('disabled'),
    text: schoolLifecycleText('disabled'),
    subject: (vars) => `School Disabled — ${vars.schoolName}`,
  },
  SCHOOL_ENABLED: {
    html: schoolLifecycleHtml('enabled'),
    text: schoolLifecycleText('enabled'),
    subject: (vars) => `School Enabled — ${vars.schoolName}`,
  },
  SCHOOL_ARCHIVED: {
    html: schoolLifecycleHtml('archived'),
    text: schoolLifecycleText('archived'),
    subject: (vars) => `School Archived — ${vars.schoolName}`,
  },
  SCHOOL_RESTORED: {
    html: schoolLifecycleHtml('restored'),
    text: schoolLifecycleText('restored'),
    subject: (vars) => `School Restored — ${vars.schoolName}`,
  },
  SUBSCRIPTION_ACTIVATED: {
    html: subscriptionHtml('activated'),
    text: subscriptionText('activated'),
    subject: (vars) => `Subscription Activated — ${vars.schoolName}`,
  },
  SUBSCRIPTION_FAILED: {
    html: subscriptionHtml('failed'),
    text: subscriptionText('failed'),
    subject: (vars) => `Subscription Payment Failed — ${vars.schoolName}`,
  },
  BUG_REPORTED: {
    html: bugReportedHtml,
    text: bugReportedText,
    subject: (vars) => `New Bug Reported — ${vars.title || 'Untitled'}`,
  },
  BUG_STATUS_CHANGED: {
    html: bugStatusChangedHtml,
    text: bugStatusChangedText,
    subject: (vars) => `Bug Status Updated — ${vars.title || 'Untitled'}`,
  },

  // ========== Feature Gate Email Templates ==========
  NOTICE_UPDATED: {
    html: noticeUpdatedHtml,
    text: noticeUpdatedText,
    subject: (vars) => `Notice Updated — ${vars.title || 'Untitled'}`,
  },
  ASSIGNMENT_SUBMITTED: {
    html: assignmentSubmittedHtml,
    text: assignmentSubmittedText,
    subject: (vars) => `Assignment Submitted — ${vars.assignmentTitle || 'Untitled'}`,
  },
  FEE_INVOICE_UPDATED: {
    html: feeInvoiceUpdatedHtml,
    text: feeInvoiceUpdatedText,
    subject: (vars) => `Fee Invoice Updated — ${vars.invoiceNumber}`,
  },
  FEE_INVOICE_DELETED: {
    html: feeInvoiceDeletedHtml,
    text: feeInvoiceDeletedText,
    subject: (vars) => `Fee Invoice Deleted — ${vars.invoiceNumber}`,
  },
  FEE_PAYMENT_UPDATED: {
    html: feePaymentUpdatedHtml,
    text: feePaymentUpdatedText,
    subject: (vars) => `Payment Updated — ${vars.invoiceNumber}`,
  },
  FEE_PAYMENT_DELETED: {
    html: feePaymentDeletedHtml,
    text: feePaymentDeletedText,
    subject: (vars) => `Payment Deleted — ${vars.invoiceNumber}`,
  },
  FEE_UPI_PAYMENT_SUBMITTED: {
    html: feeUpiSubmittedHtml,
    text: feeUpiSubmittedText,
    subject: (vars) => `UPI Payment Submitted for Verification — ${vars.invoiceNumber}`,
  },
  FEE_PAYMENT_VERIFIED: {
    html: feePaymentVerifiedHtml,
    text: feePaymentVerifiedText,
    subject: (vars) => `Payment ${vars.action === 'approve' ? 'Approved' : 'Rejected'} — ${vars.invoiceNumber}`,
  },
  FEE_PAYMENT_RECORDED: {
    html: feePaymentRecordedHtml,
    text: feePaymentRecordedText,
    subject: (vars) => `Payment Recorded — ${vars.schoolName}`,
  },
  NOTICE_CREATED: {
    html: noticeCreatedHtml,
    text: noticeCreatedText,
    subject: (vars) => `New Notice — ${vars.schoolName}`,
  },
  ASSIGNMENT_CREATED: {
    html: assignmentCreatedHtml,
    text: assignmentCreatedText,
    subject: (vars) => `New Assignment — ${vars.schoolName}`,
  },
  ATTENDANCE_MARKED: {
    html: attendanceHtml('marked'),
    text: attendanceText('marked'),
    subject: (vars) => `Attendance Marked — ${vars.schoolName}`,
  },
  ATTENDANCE_LOCKED: {
    html: attendanceHtml('locked'),
    text: attendanceText('locked'),
    subject: (vars) => `Attendance Locked — ${vars.schoolName}`,
  },
  ATTENDANCE_UNLOCKED: {
    html: attendanceHtml('unlocked'),
    text: attendanceText('unlocked'),
    subject: (vars) => `Attendance Unlocked — ${vars.schoolName}`,
  },
  ATTENDANCE_SAVED: {
    html: attendanceHtml('saved'),
    text: attendanceText('saved'),
    subject: (vars) => `Attendance Saved — ${vars.schoolName}`,
  },
  CLASS_CREATED: {
    html: classSectionHtml('created', 'Class'),
    text: classSectionText('created', 'Class'),
    subject: (vars) => `New Class Created — ${vars.className}`,
  },
  SECTION_CREATED: {
    html: classSectionHtml('created', 'Section'),
    text: classSectionText('created', 'Section'),
    subject: (vars) => `New Section Created — ${vars.sectionName}`,
  },
  SECTION_DELETED: {
    html: classSectionHtml('deleted', 'Section'),
    text: classSectionText('deleted', 'Section'),
    subject: (vars) => `Section Deleted — ${vars.sectionName}`,
  },
  TIMETABLE_ENTRY_CREATED: {
    html: timetableHtml('created'),
    text: timetableText('created'),
    subject: (vars) => `Timetable Entry Created — ${vars.schoolName}`,
  },
  TIMETABLE_ENTRY_UPDATED: {
    html: timetableHtml('updated'),
    text: timetableText('updated'),
    subject: (vars) => `Timetable Entry Updated — ${vars.schoolName}`,
  },
  TIMETABLE_ENTRY_DELETED: {
    html: timetableHtml('deleted'),
    text: timetableText('deleted'),
    subject: (vars) => `Timetable Entry Deleted — ${vars.schoolName}`,
  },
  SUBJECT_CREATED: {
    html: subjectHtml('created'),
    text: subjectText('created'),
    subject: (vars) => `New Subject — ${vars.subjectName}`,
  },
  SUBJECT_ARCHIVED: {
    html: subjectHtml('archived'),
    text: subjectText('archived'),
    subject: (vars) => `Subject Archived — ${vars.subjectName}`,
  },
  ACADEMIC_CALENDAR_OVERRIDE_CREATED: {
    html: calendarOverrideHtml('created'),
    text: calendarOverrideText('created'),
    subject: (vars) => `Calendar Override Created — ${vars.schoolName}`,
  },
  ACADEMIC_CALENDAR_OVERRIDE_UPDATED: {
    html: calendarOverrideHtml('updated'),
    text: calendarOverrideText('updated'),
    subject: (vars) => `Calendar Override Updated — ${vars.schoolName}`,
  },
  ACADEMIC_CALENDAR_OVERRIDE_DELETED: {
    html: calendarOverrideHtml('deleted'),
    text: calendarOverrideText('deleted'),
    subject: (vars) => `Calendar Override Deleted — ${vars.schoolName}`,
  },
  WEEKLY_RETROSPECTIVE_REPORT: {
    html: weeklyReportHtml,
    text: weeklyReportText,
    subject: (vars) => `Weekly Retrospective Report — ${vars.schoolName}`,
  },
};

/**
 * Helper: user status change email HTML
 */
function userStatusHtml(action) {
  return (vars) => `
<p>Hello ${vars.recipientName || 'User'},</p>
<p>Your account at ${vars.schoolName} has been <strong>${action}</strong>.</p>
<p>If you believe this was done in error, please contact your school administrator.</p>
${dividerHtml()}
<p style="font-size:12px;color:#666;">Actioned by: ${vars.actorName || 'Administrator'}</p>
`;
}

/**
 * Helper: user status change email text
 */
function userStatusText(action) {
  return (vars) => [
    `Hello ${vars.recipientName || 'User'}`,
    `Your account at ${vars.schoolName} has been ${action}.`,
    'If you believe this was done in error, please contact your school administrator.',
    '',
    `Actioned by: ${vars.actorName || 'Administrator'}`,
  ].join('\n');
}

export function userDeletedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'User'},</p>
<p>Your account at ${vars.schoolName} has been <strong>deleted</strong>.</p>
<p>This action is irreversible. If you have questions, please contact your school administrator.</p>
${dividerHtml()}
<p style="font-size:12px;color:#666;">Actioned by: ${vars.actorName || 'Administrator'}</p>
`;
}

export function userDeletedText(vars) {
  return [
    `Hello ${vars.recipientName || 'User'}`,
    `Your account at ${vars.schoolName} has been deleted.`,
    'This action is irreversible. If you have questions, please contact your school administrator.',
    '',
    `Actioned by: ${vars.actorName || 'Administrator'}`,
  ].join('\n');
}

export function roleChangedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'User'},</p>
<p>Your role at ${vars.schoolName} has been changed from <strong>${vars.previousRole || 'Unknown'}</strong> to <strong>${vars.newRole || 'Unknown'}</strong>.</p>
<p>Your access permissions may have changed as a result.</p>
${dividerHtml()}
<p style="font-size:12px;color:#666;">Changed by: ${vars.actorName || 'Administrator'}</p>
`;
}

export function roleChangedText(vars) {
  return [
    `Hello ${vars.recipientName || 'User'}`,
    `Your role at ${vars.schoolName} has been changed from ${vars.previousRole || 'Unknown'} to ${vars.newRole || 'Unknown'}.`,
    'Your access permissions may have changed as a result.',
    '',
    `Changed by: ${vars.actorName || 'Administrator'}`,
  ].join('\n');
}

export function primaryTransferredHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'User'},</p>
<p>Primary administrator status has been transferred to you at ${vars.schoolName}.</p>
<p>You now have elevated administrative privileges for this school.</p>
${buttonHtml({ text: 'Admin Dashboard', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
<p style="font-size:12px;color:#666;">Transferred by: ${vars.actorName || 'Administrator'}</p>
`;
}

export function primaryTransferredText(vars) {
  return [
    `Hello ${vars.recipientName || 'User'}`,
    `Primary administrator status has been transferred to you at ${vars.schoolName}.`,
    `You now have elevated administrative privileges for this school.`,
    '',
    `Admin Dashboard: ${vars.actionUrl || '#'}`,
    '',
    `Transferred by: ${vars.actorName || 'Administrator'}`,
  ].join('\n');
}

export function schoolLifecycleHtml(action) {
  return (vars) => `
<p>Hello ${vars.recipientName || 'Administrator'},</p>
<p>Your school <strong>${vars.schoolName}</strong> has been <strong>${action}</strong>.</p>
<p>${action === 'disabled' ? 'The school is currently inactive.' : action === 'archived' ? 'The school has been archived.' : 'The school is now active.'}</p>
${dividerHtml()}
<p style="font-size:12px;color:#666;">Actioned by: ${vars.actorName || 'Super Admin'}</p>
`;
}

export function schoolLifecycleText(action) {
  return (vars) => [
    `Hello ${vars.recipientName || 'Administrator'}`,
    `Your school ${vars.schoolName} has been ${action}.`,
    action === 'disabled' ? 'The school is currently inactive.' : action === 'archived' ? 'The school has been archived.' : 'The school is now active.',
    '',
    `Actioned by: ${vars.actorName || 'Super Admin'}`,
  ].join('\n');
}

export function subscriptionHtml(action) {
  return (vars) => `
<p>Hello ${vars.recipientName || 'Administrator'},</p>
<p>The subscription for ${vars.schoolName} has been <strong>${action}</strong>.</p>
${action === 'failed' ? '<p>Please ensure your payment method is up to date to avoid service interruption.</p>' : ''}
${dividerHtml()}
<p style="font-size:12px;color:#666;">Plan: ${vars.planName || 'N/A'}</p>
`;
}

export function subscriptionText(action) {
  return (vars) => [
    `Hello ${vars.recipientName || 'Administrator'}`,
    `The subscription for ${vars.schoolName} has been ${action}.`,
    action === 'failed' ? 'Please ensure your payment method is up to date to avoid service interruption.' : '',
    '',
    `Plan: ${vars.planName || 'N/A'}`,
  ].filter(Boolean).join('\n');
}

export function bugReportedHtml(vars) {
  return `
<p>Hello Super Admin,</p>
<p>A new bug has been reported in SchoolChakra.</p>
<p><strong>Title:</strong> ${vars.title || 'Untitled'}</p>
<p>Please review and triage this report.</p>
${dividerHtml()}
<p style="font-size:12px;color:#666;">Reported by: ${vars.actorName || 'User'}</p>
`;
}

export function bugReportedText(vars) {
  return [
    'Hello Super Admin,',
    'A new bug has been reported in SchoolChakra.',
    '',
    `Title: ${vars.title || 'Untitled'}`,
    'Please review and triage this report.',
    '',
    `Reported by: ${vars.actorName || 'User'}`,
  ].join('\n');
}

export function bugStatusChangedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'User'},</p>
<p>The status of your bug report has been updated.</p>
<p><strong>Previous status:</strong> ${vars.previousStatus || 'Unknown'}</p>
<p><strong>New status:</strong> ${vars.newStatus || 'Unknown'}</p>
${dividerHtml()}
<p style="font-size:12px;color:#666;">Updated by: ${vars.actorName || 'Super Admin'}</p>
`;
}

export function bugStatusChangedText(vars) {
  return [
    `Hello ${vars.recipientName || 'User'}`,
    'The status of your bug report has been updated.',
    '',
    `Previous status: ${vars.previousStatus || 'Unknown'}`,
    `New status: ${vars.newStatus || 'Unknown'}`,
    '',
    `Updated by: ${vars.actorName || 'Super Admin'}`,
  ].join('\n');
}

export function noticeUpdatedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'User'},</p>
<p>A notice at ${vars.schoolName} has been updated.</p>
<p><strong>Title:</strong> ${vars.title || 'Untitled'}</p>
<p>Please check the latest version.</p>
${buttonHtml({ text: 'View Notice', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
`;
}

export function noticeUpdatedText(vars) {
  return [
    `Hello ${vars.recipientName || 'User'}`,
    `A notice at ${vars.schoolName} has been updated.`,
    '',
    `Title: ${vars.title || 'Untitled'}`,
    'Please check the latest version.',
    '',
    `View Notice: ${vars.actionUrl || '#'}`,
  ].join('\n');
}

export function assignmentSubmittedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'Teacher'},</p>
<p>A student has submitted an assignment at ${vars.schoolName}.</p>
<p><strong>Assignment:</strong> ${vars.assignmentTitle || 'Untitled'}</p>
${buttonHtml({ text: 'Review Submission', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
`;
}

export function assignmentSubmittedText(vars) {
  return [
    `Hello ${vars.recipientName || 'Teacher'}`,
    `A student has submitted an assignment at ${vars.schoolName}.`,
    '',
    `Assignment: ${vars.assignmentTitle || 'Untitled'}`,
    '',
    `Review Submission: ${vars.actionUrl || '#'}`,
  ].join('\n');
}

export function feeInvoiceUpdatedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'Student'},</p>
<p>A fee invoice at ${vars.schoolName} has been updated.</p>
<p><strong>Invoice Number:</strong> ${vars.invoiceNumber}</p>
<p><strong>Amount:</strong> ${vars.amount}</p>
${buttonHtml({ text: 'View Invoice', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
`;
}

export function feeInvoiceUpdatedText(vars) {
  return [
    `Hello ${vars.recipientName || 'Student'}`,
    `A fee invoice at ${vars.schoolName} has been updated.`,
    '',
    `Invoice Number: ${vars.invoiceNumber}`,
    `Amount: ${vars.amount}`,
    '',
    `View Invoice: ${vars.actionUrl || '#'}`,
  ].join('\n');
}

export function feeInvoiceDeletedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'Student'},</p>
<p>A fee invoice at ${vars.schoolName} has been deleted.</p>
<p><strong>Invoice Number:</strong> ${vars.invoiceNumber}</p>
<p>Please contact your school administrator if you have questions.</p>
${dividerHtml()}
`;
}

export function feeInvoiceDeletedText(vars) {
  return [
    `Hello ${vars.recipientName || 'Student'}`,
    `A fee invoice at ${vars.schoolName} has been deleted.`,
    '',
    `Invoice Number: ${vars.invoiceNumber}`,
    'Please contact your school administrator if you have questions.',
  ].join('\n');
}

export function feePaymentUpdatedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'Student'},</p>
<p>A payment record for your fee invoice has been updated at ${vars.schoolName}.</p>
<p><strong>Invoice Number:</strong> ${vars.invoiceNumber}</p>
${buttonHtml({ text: 'View Payments', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
`;
}

export function feePaymentUpdatedText(vars) {
  return [
    `Hello ${vars.recipientName || 'Student'}`,
    `A payment record for your fee invoice has been updated at ${vars.schoolName}.`,
    '',
    `Invoice Number: ${vars.invoiceNumber}`,
    '',
    `View Payments: ${vars.actionUrl || '#'}`,
  ].join('\n');
}

export function feePaymentDeletedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'Student'},</p>
<p>A payment record for your fee invoice has been deleted at ${vars.schoolName}.</p>
<p><strong>Invoice Number:</strong> ${vars.invoiceNumber}</p>
<p>Please contact your school administrator if you have questions.</p>
${dividerHtml()}
`;
}

export function feePaymentDeletedText(vars) {
  return [
    `Hello ${vars.recipientName || 'Student'}`,
    `A payment record for your fee invoice has been deleted at ${vars.schoolName}.`,
    '',
    `Invoice Number: ${vars.invoiceNumber}`,
    'Please contact your school administrator if you have questions.',
  ].join('\n');
}

export function feeUpiSubmittedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'Administrator'},</p>
<p>A UPI payment proof has been submitted for verification at ${vars.schoolName}.</p>
<p><strong>Invoice Number:</strong> ${vars.invoiceNumber}</p>
<p>Please review and verify the payment.</p>
${buttonHtml({ text: 'Verify Payment', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
`;
}

export function feeUpiSubmittedText(vars) {
  return [
    `Hello ${vars.recipientName || 'Administrator'}`,
    `A UPI payment proof has been submitted for verification at ${vars.schoolName}.`,
    '',
    `Invoice Number: ${vars.invoiceNumber}`,
    'Please review and verify the payment.',
    '',
    `Verify Payment: ${vars.actionUrl || '#'}`,
  ].join('\n');
}

export function feePaymentVerifiedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'Student'},</p>
<p>Your payment for invoice <strong>${vars.invoiceNumber}</strong> has been ${vars.action === 'approve' ? 'approved' : 'rejected'}.</p>
${vars.action === 'approve' ? '<p>Thank you for your payment.</p>' : '<p>Please contact your school administrator for next steps.</p>'}
${dividerHtml()}
`;
}

export function feePaymentVerifiedText(vars) {
  return [
    `Hello ${vars.recipientName || 'Student'}`,
    `Your payment for invoice ${vars.invoiceNumber} has been ${vars.action === 'approve' ? 'approved' : 'rejected'}.`,
    vars.action === 'approve' ? 'Thank you for your payment.' : 'Please contact your school administrator for next steps.',
  ].join('\n');
}

export function feePaymentRecordedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'Student'},</p>
<p>A payment of <strong>${vars.amount || ''}</strong> has been recorded against your fee account at ${vars.schoolName}.</p>
${vars.invoiceNumber ? `<p>Invoice Number: <strong>${vars.invoiceNumber}</strong></p>` : ''}
${buttonHtml({ text: 'View Fees', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
`;
}

export function feePaymentRecordedText(vars) {
  return [
    `Hello ${vars.recipientName || 'Student'}`,
    `A payment of ${vars.amount || ''} has been recorded against your fee account at ${vars.schoolName}.`,
    vars.invoiceNumber ? `Invoice Number: ${vars.invoiceNumber}` : '',
    '',
    `View Fees: ${vars.actionUrl || '#'}`,
  ].filter(Boolean).join('\n');
}

export function noticeCreatedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'User'},</p>
<p>A new notice has been published at ${vars.schoolName}.</p>
${vars.title ? `<p><strong>${vars.title}</strong></p>` : ''}
${buttonHtml({ text: 'View Notice', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
`;
}

export function noticeCreatedText(vars) {
  return [
    `Hello ${vars.recipientName || 'User'}`,
    `A new notice has been published at ${vars.schoolName}.`,
    vars.title || '',
    '',
    `View Notice: ${vars.actionUrl || '#'}`,
  ].filter(Boolean).join('\n');
}

export function assignmentCreatedHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'Student'},</p>
<p>A new assignment has been posted at ${vars.schoolName}.</p>
${vars.title ? `<p><strong>${vars.title}</strong></p>` : ''}
<p>Please submit it before the due date.</p>
${buttonHtml({ text: 'View Assignment', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
`;
}

export function assignmentCreatedText(vars) {
  return [
    `Hello ${vars.recipientName || 'Student'}`,
    `A new assignment has been posted at ${vars.schoolName}.`,
    vars.title || '',
    'Please submit it before the due date.',
    '',
    `View Assignment: ${vars.actionUrl || '#'}`,
  ].filter(Boolean).join('\n');
}

export function attendanceHtml(action) {
  return (vars) => `
<p>Hello ${vars.recipientName || 'Student/Parent'},</p>
<p>Attendance has been <strong>${action}</strong> at ${vars.schoolName}.</p>
<p>Please check the attendance portal for details.</p>
${dividerHtml()}
`;
}

export function attendanceText(action) {
  return (vars) => [
    `Hello ${vars.recipientName || 'Student/Parent'}`,
    `Attendance has been ${action} at ${vars.schoolName}.`,
    'Please check the attendance portal for details.',
  ].join('\n');
}

export function classSectionHtml(action, type) {
  return (vars) => `
<p>Hello ${vars.recipientName || 'Administrator'},</p>
<p>A new ${type} has been <strong>${action}</strong> at ${vars.schoolName}.</p>
<p><strong>${type}:</strong> ${vars[action === 'deleted' ? 'sectionName' : type.toLowerCase() === 'class' ? 'className' : 'sectionName'] || 'Untitled'}</p>
${dividerHtml()}
`;
}

export function classSectionText(action, type) {
  return (vars) => [
    `Hello ${vars.recipientName || 'Administrator'}`,
    `A new ${type} has been ${action} at ${vars.schoolName}.`,
    '',
    `${type}: ${vars[action === 'deleted' ? 'sectionName' : type.toLowerCase() === 'class' ? 'className' : 'sectionName'] || 'Untitled'}`,
  ].join('\n');
}

export function timetableHtml(action) {
  return (vars) => `
<p>Hello ${vars.recipientName || 'User'},</p>
<p>A timetable entry has been <strong>${action}</strong> at ${vars.schoolName}.</p>
<p>Please check your updated timetable.</p>
${dividerHtml()}
`;
}

export function timetableText(action) {
  return (vars) => [
    `Hello ${vars.recipientName || 'User'}`,
    `A timetable entry has been ${action} at ${vars.schoolName}.`,
    'Please check your updated timetable.',
  ].join('\n');
}

export function subjectHtml(action) {
  return (vars) => `
<p>Hello ${vars.recipientName || 'Teacher'},</p>
<p>A subject has been <strong>${action}</strong> at ${vars.schoolName}.</p>
<p><strong>Subject:</strong> ${vars.subjectName || 'Untitled'}</p>
${dividerHtml()}
`;
}

export function subjectText(action) {
  return (vars) => [
    `Hello ${vars.recipientName || 'Teacher'}`,
    `A subject has been ${action} at ${vars.schoolName}.`,
    '',
    `Subject: ${vars.subjectName || 'Untitled'}`,
  ].join('\n');
}

export function calendarOverrideHtml(action) {
  return (vars) => `
<p>Hello ${vars.recipientName || 'User'},</p>
<p>The academic calendar at ${vars.schoolName} has been updated.</p>
<p><strong>Override:</strong> ${action}</p>
${dividerHtml()}
`;
}

export function calendarOverrideText(action) {
  return (vars) => [
    `Hello ${vars.recipientName || 'User'}`,
    `The academic calendar at ${vars.schoolName} has been updated.`,
    '',
    `Override: ${action}`,
  ].join('\n');
}

export function weeklyReportHtml(vars) {
  return `
<p>Hello ${vars.recipientName || 'Administrator'},</p>
<p>The weekly retrospective report for ${vars.schoolName} is now available.</p>
<p>Please review attendance, fee collection, and other key metrics.</p>
${buttonHtml({ text: 'View Report', url: vars.actionUrl || '#', brandColor: vars.brandColor || '#3b82f6' })}
${dividerHtml()}
`;
}

export function weeklyReportText(vars) {
  return [
    `Hello ${vars.recipientName || 'Administrator'}`,
    `The weekly retrospective report for ${vars.schoolName} is now available.`,
    'Please review attendance, fee collection, and other key metrics.',
    '',
    `View Report: ${vars.actionUrl || '#'}`,
  ].join('\n');
}

/**
 * Resolve a template by eventType.
 * @param {string} eventType
 * @returns {Object|undefined}
 */
export function resolveEmailTemplate(eventType) {
  return EMAIL_TEMPLATES[eventType];
}

/**
 * Map event metadata + recipient info to template variables.
 * This is the single place where event payloads are transformed into template vars.
 *
 * @param {Object} event - the notification event payload
 * @param {Object} recipient - { userId, name, role, email }
 * @param {Object} school - { name, themeColor }
 * @returns {Object} template variables
 */
export function mapTemplateVariables(event, recipient, school) {
  const brandColor = school?.themeColor || '#3b82f6';
  const metadata = event.metadata || {};
  const baseVars = {
    // Spread first so explicit fields below always win; guarantees every
    // metadata key (title, invoiceNumber, ...) reaches templates.
    ...metadata,
    recipientName: recipient.name || 'User',
    recipientRole: recipient.role || '',
    actorName: event.actor?.name || '',
    actorRole: event.actor?.role || '',
    schoolName: school?.name || metadata.schoolName || 'SchoolChakra',
    brandColor,
    appName: 'SchoolChakra',
    occurredAt: event.occurredAt || new Date().toISOString(),
    actionUrl: `${config.frontendUrl.replace(/\/+$/, '')}/notifications`,
  };

  // Event-specific variable mapping
  switch (event.eventType) {
    case 'FEE_INVOICE_CREATED':
    case 'FEE_INVOICE_UPDATED':
    case 'FEE_INVOICE_DELETED':
      return {
        ...baseVars,
        invoiceNumber: metadata.invoiceNumber || '',
        amount: (metadata.totalAmountPaise ?? metadata.amountPaise) != null ? formatINR(metadata.totalAmountPaise ?? metadata.amountPaise) : '',
        dueDate: metadata.dueDate ? formatDateIST(new Date(metadata.dueDate)) : '',
      };
    case 'FEE_PAYMENT_CREATED':
    case 'FEE_PAYMENT_RECORDED':
    case 'FEE_PAYMENT_UPDATED':
    case 'FEE_PAYMENT_DELETED':
    case 'FEE_UPI_PAYMENT_SUBMITTED':
    case 'FEE_PAYMENT_VERIFIED':
      return {
        ...baseVars,
        invoiceNumber: metadata.invoiceNumber || '',
        amount: (metadata.totalAmountPaise ?? metadata.amountPaise) != null ? formatINR(metadata.totalAmountPaise ?? metadata.amountPaise) : '',
        action: metadata.action || 'processed',
      };
    case 'PASSWORD_CHANGED':
      return {
        ...baseVars,
        changedAt: event.occurredAt,
      };
    case 'USER_CREATED':
      return {
        ...baseVars,
        role: metadata.role || '',
      };
    case 'USER_DISABLED':
    case 'USER_ENABLED':
    case 'USER_ARCHIVED':
    case 'USER_RESTORED':
    case 'USER_DELETED':
      return {
        ...baseVars,
      };
    case 'ROLE_CHANGED':
      return {
        ...baseVars,
        previousRole: metadata.previousRole || '',
        newRole: metadata.newRole || '',
      };
    case 'PRIMARY_TRANSFERRED':
      return {
        ...baseVars,
      };
    case 'SCHOOL_CREATED':
    case 'SCHOOL_DISABLED':
    case 'SCHOOL_ENABLED':
    case 'SCHOOL_ARCHIVED':
    case 'SCHOOL_RESTORED':
      return {
        ...baseVars,
      };
    case 'SUBSCRIPTION_ACTIVATED':
    case 'SUBSCRIPTION_FAILED':
      return {
        ...baseVars,
        planName: metadata.planName || '',
      };
    case 'BUG_REPORTED':
      return {
        ...baseVars,
        title: metadata.title || '',
      };
    case 'BUG_STATUS_CHANGED':
      return {
        ...baseVars,
        title: metadata.title || '',
        previousStatus: metadata.previousStatus || '',
        newStatus: metadata.newStatus || '',
      };
    case 'NOTICE_UPDATED':
      return {
        ...baseVars,
        title: metadata.title || '',
      };
    case 'ASSIGNMENT_SUBMITTED':
      return {
        ...baseVars,
        assignmentTitle: metadata.assignmentTitle || '',
      };
    case 'ATTENDANCE_MARKED':
    case 'ATTENDANCE_LOCKED':
    case 'ATTENDANCE_UNLOCKED':
    case 'ATTENDANCE_SAVED':
      return {
        ...baseVars,
      };
    case 'CLASS_CREATED':
      return {
        ...baseVars,
        className: metadata.className || '',
      };
    case 'SECTION_CREATED':
    case 'SECTION_DELETED':
      return {
        ...baseVars,
        sectionName: metadata.sectionName || '',
      };
    case 'TIMETABLE_ENTRY_CREATED':
    case 'TIMETABLE_ENTRY_UPDATED':
    case 'TIMETABLE_ENTRY_DELETED':
      return {
        ...baseVars,
      };
    case 'SUBJECT_CREATED':
    case 'SUBJECT_ARCHIVED':
      return {
        ...baseVars,
        subjectName: metadata.subjectName || '',
      };
    case 'ACADEMIC_CALENDAR_OVERRIDE_CREATED':
    case 'ACADEMIC_CALENDAR_OVERRIDE_UPDATED':
    case 'ACADEMIC_CALENDAR_OVERRIDE_DELETED':
      return {
        ...baseVars,
      };
    case 'WEEKLY_RETROSPECTIVE_REPORT':
      return {
        ...baseVars,
      };
    default:
      return baseVars;
  }
}

/**
 * Render an email verification OTP message with explicit issued timestamp and expiration time.
 */
export function renderEmailUpdateOtpMessage({
  recipientName = 'User',
  newEmail,
  otp,
  issuedAt,
  expiresAt,
  expiryMinutes = 10,
  schoolName = 'SchoolChakra',
  brandColor = '#3b82f6',
}) {
  const issuedAtFormatted = formatDateTimeIST(issuedAt);
  const expiresAtFormatted = formatDateTimeIST(expiresAt);

  const safeRecipientName = escapeHtml(recipientName || 'User');
  const safeSchoolName = escapeHtml(schoolName || 'SchoolChakra');
  const safeNewEmail = escapeHtml(newEmail || '');
  const safeOtp = escapeHtml(otp || '');
  const safeIssuedAt = escapeHtml(issuedAtFormatted);
  const safeExpiresAt = escapeHtml(expiresAtFormatted);
  const safeBrandColor = escapeHtml(brandColor || '#3b82f6');
  const safeMinutes = escapeHtml(String(expiryMinutes));

  const body = `
<p>Hello ${safeRecipientName},</p>
<p>You requested to update your email address on <strong>${safeSchoolName}</strong> to <strong>${safeNewEmail}</strong>.</p>
<p>Enter the following One-Time Password (OTP) to verify your new email address:</p>
<div style="margin:20px 0;padding:18px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;text-align:center;">
  <p style="margin:0 0 6px;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">Verification Code</p>
  <p style="margin:0;font-size:28px;font-weight:700;letter-spacing:6px;color:${safeBrandColor};font-family:'JetBrains Mono',Consolas,monospace;">${safeOtp}</p>
</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;background:#f9fafb;border-radius:6px;padding:12px;">
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Sent At:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeIssuedAt}</td></tr>
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Expires At:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeExpiresAt}</td></tr>
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Validity:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeMinutes} minutes</td></tr>
</table>
${dividerHtml()}
<p style="font-size:12px;color:#6b7280;">If you did not request this email update, you can safely ignore this message. Your email address will remain unchanged until verified.</p>
`;

  const text = [
    `Hello ${recipientName || 'User'},`,
    '',
    `You requested to update your email address on ${schoolName || 'SchoolChakra'} to ${newEmail}.`,
    '',
    `Verification OTP: ${otp}`,
    `Sent At: ${issuedAtFormatted}`,
    `Expires At: ${expiresAtFormatted}`,
    `Validity: ${expiryMinutes} minutes`,
    '',
    'If you did not request this email update, you can safely ignore this message. Your email address will remain unchanged until verified.',
  ].join('\n');

  const subject = `Email Verification OTP (${otp}) — ${schoolName || 'SchoolChakra'}`;

  return {
    subject,
    html: layoutHtml({ body, schoolName: schoolName || 'SchoolChakra', brandColor: brandColor || '#3b82f6' }),
    text: layoutText({ body: text, schoolName: schoolName || 'SchoolChakra' }),
    issuedAtFormatted,
    expiresAtFormatted,
  };
}

/**
 * Render a secure password reset email containing a single-use reset link and IST timestamps.
 */
export function renderPasswordResetMessage({
  recipientName = 'User',
  schoolName = 'SchoolChakra',
  brandColor = '#3b82f6',
  resetUrl,
  requestedByName = 'Administrator',
  requestedByRole = 'ADMIN',
  issuedAt,
  expiresAt,
  expiryMinutes = 30,
}) {
  const issuedAtFormatted = formatDateTimeIST(issuedAt);
  const expiresAtFormatted = formatDateTimeIST(expiresAt);

  const safeRecipientName = escapeHtml(recipientName || 'User');
  const safeSchoolName = escapeHtml(schoolName || 'SchoolChakra');
  const safeResetUrl = escapeHtml(resetUrl || '');
  const safeRequester = escapeHtml(
    requestedByName ? `${requestedByName} (${requestedByRole || 'ADMIN'})` : (requestedByRole || 'Administrator')
  );
  const safeIssuedAt = escapeHtml(issuedAtFormatted);
  const safeExpiresAt = escapeHtml(expiresAtFormatted);
  const safeMinutes = escapeHtml(String(expiryMinutes));

  const body = `
<p>Hello ${safeRecipientName},</p>
<p>A password reset was requested for your <strong>${safeSchoolName}</strong> account by <strong>${safeRequester}</strong>.</p>
<p>Click the button below to choose a new password. This link can only be used once.</p>
<div style="margin:24px 0;text-align:center;">
  ${buttonHtml({ text: 'Reset Password', url: resetUrl || '#', brandColor: brandColor || '#3b82f6' })}
</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;background:#f9fafb;border-radius:6px;padding:12px;">
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Sent At:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeIssuedAt}</td></tr>
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Expires At:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeExpiresAt}</td></tr>
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Validity:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeMinutes} minutes</td></tr>
</table>
<p style="font-size:12px;color:#6b7280;word-break:break-all;">If the button does not work, copy and paste this link into your browser:<br>${safeResetUrl}</p>
${dividerHtml()}
<p style="font-size:12px;color:#6b7280;">If you did not expect this password reset, you can safely ignore this email — your password will remain unchanged.</p>
`;

  const text = [
    `Hello ${recipientName || 'User'},`,
    '',
    `A password reset was requested for your ${schoolName || 'SchoolChakra'} account by ${requestedByName ? `${requestedByName} (${requestedByRole || 'ADMIN'})` : (requestedByRole || 'Administrator')}.`,
    '',
    'Use the single-use link below to set a new password:',
    resetUrl || '',
    '',
    `Sent At: ${issuedAtFormatted}`,
    `Expires At: ${expiresAtFormatted}`,
    `Validity: ${expiryMinutes} minutes`,
    '',
    'If you did not expect this password reset, you can safely ignore this email — your password will remain unchanged.',
  ].join('\n');

  const subject = `Reset Your Password — ${schoolName || 'SchoolChakra'}`;

  return {
    subject,
    html: layoutHtml({ body, schoolName: schoolName || 'SchoolChakra', brandColor: brandColor || '#3b82f6' }),
    text: layoutText({ body: text, schoolName: schoolName || 'SchoolChakra' }),
    issuedAtFormatted,
    expiresAtFormatted,
  };
}

/**
 * Render an OTP email for verifying either the old (current) email or the new email during a secure email change.
 */
export function renderEmailChangeOtpMessage({
  recipientName = 'User',
  schoolName = 'SchoolChakra',
  brandColor = '#3b82f6',
  target = 'new', // 'old' | 'new'
  newEmail,
  otp,
  issuedAt,
  expiresAt,
  expiryMinutes = 10,
}) {
  const issuedAtFormatted = formatDateTimeIST(issuedAt);
  const expiresAtFormatted = formatDateTimeIST(expiresAt);
  const isOldStep = target === 'old';

  const safeRecipientName = escapeHtml(recipientName || 'User');
  const safeSchoolName = escapeHtml(schoolName || 'SchoolChakra');
  const safeNewEmail = escapeHtml(newEmail || '');
  const safeOtp = escapeHtml(otp || '');
  const safeIssuedAt = escapeHtml(issuedAtFormatted);
  const safeExpiresAt = escapeHtml(expiresAtFormatted);
  const safeBrandColor = escapeHtml(brandColor || '#3b82f6');
  const safeMinutes = escapeHtml(String(expiryMinutes));

  const introHtml = isOldStep
    ? `<p>A request was made to change the email address on your <strong>${safeSchoolName}</strong> account to <strong>${safeNewEmail}</strong>.</p><p>First, confirm it is really you by entering the OTP below to verify your current email address:</p>`
    : `<p>You requested to update your email address on <strong>${safeSchoolName}</strong> to <strong>${safeNewEmail}</strong>.</p><p>Enter the OTP below to verify and complete the change:</p>`;

  const footerNoteHtml = isOldStep
    ? `<p style="font-size:12px;color:#dc2626;"><strong>Did not request this change?</strong> Do not share this code and consider changing your password immediately.</p><p style="font-size:12px;color:#6b7280;">If you no longer have access to this old email address, please contact your school administrator to update your email.</p>`
    : `<p style="font-size:12px;color:#6b7280;">If you did not request this email update, you can safely ignore this message. Your email address will remain unchanged until verified.</p>`;

  const body = `
<p>Hello ${safeRecipientName},</p>
${introHtml}
<div style="margin:20px 0;padding:18px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;text-align:center;">
  <p style="margin:0 0 6px;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">${isOldStep ? 'Current Email Verification Code' : 'New Email Verification Code'}</p>
  <p style="margin:0;font-size:28px;font-weight:700;letter-spacing:6px;color:${safeBrandColor};font-family:'JetBrains Mono',Consolas,monospace;">${safeOtp}</p>
</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;background:#f9fafb;border-radius:6px;padding:12px;">
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Sent At:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeIssuedAt}</td></tr>
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Expires At:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeExpiresAt}</td></tr>
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Validity:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeMinutes} minutes</td></tr>
</table>
${dividerHtml()}
${footerNoteHtml}
`;

  const text = [
    `Hello ${recipientName || 'User'},`,
    '',
    isOldStep
      ? `A request was made to change your email address on ${schoolName || 'SchoolChakra'} to ${newEmail}. Verify your current email first with this OTP:`
      : `Enter this OTP to verify your new email address (${newEmail}) on ${schoolName || 'SchoolChakra'}:`,
    '',
    `Verification OTP: ${otp}`,
    `Sent At: ${issuedAtFormatted}`,
    `Expires At: ${expiresAtFormatted}`,
    `Validity: ${expiryMinutes} minutes`,
    '',
    isOldStep
      ? 'If you did not request this change, do not share this code and consider changing your password. If you do not have access to this old email, contact your school administrator.'
      : 'If you did not request this email update, you can safely ignore this message.',
  ].join('\n');

  const subject = isOldStep
    ? `Verify Current Email Change (${otp}) — ${schoolName || 'SchoolChakra'}`
    : `Verify New Email Address (${otp}) — ${schoolName || 'SchoolChakra'}`;

  return {
    subject,
    html: layoutHtml({ body, schoolName: schoolName || 'SchoolChakra', brandColor: brandColor || '#3b82f6' }),
    text: layoutText({ body: text, schoolName: schoolName || 'SchoolChakra' }),
    issuedAtFormatted,
    expiresAtFormatted,
  };
}

/**
 * Render confirmation email sent after an email update succeeds.
 * When sent to the OLD email, includes a 24-hour revoke link to revert the change.
 */
export function renderEmailChangeConfirmedMessage({
  recipientName = 'User',
  schoolName = 'SchoolChakra',
  brandColor = '#3b82f6',
  recipientKind = 'new', // 'old' | 'new'
  oldEmail,
  newEmail,
  changedAt,
  revokeUrl,
  revokeExpiresAt,
}) {
  const changedAtFormatted = formatDateTimeIST(changedAt);
  const revokeExpiresFormatted = revokeExpiresAt ? formatDateTimeIST(revokeExpiresAt) : '';
  const isOldRecipient = recipientKind === 'old';

  const safeRecipientName = escapeHtml(recipientName || 'User');
  const safeSchoolName = escapeHtml(schoolName || 'SchoolChakra');
  const safeOldEmail = escapeHtml(oldEmail || 'None');
  const safeNewEmail = escapeHtml(newEmail || '');
  const safeChangedAt = escapeHtml(changedAtFormatted);
  const safeRevokeExpires = escapeHtml(revokeExpiresFormatted);
  const safeRevokeUrl = escapeHtml(revokeUrl || '');

  const securityBlockHtml = isOldRecipient
    ? `
<div style="margin:20px 0;padding:16px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;">
  <p style="margin:0 0 8px;font-size:13px;color:#991b1b;"><strong>Didn't make this change?</strong></p>
  <p style="margin:0 0 14px;font-size:13px;color:#7f1d1d;">If you suspect your account was compromised, click below within 24 hours to revert your email address back to <strong>${safeOldEmail}</strong>.</p>
  ${buttonHtml({ text: 'Revoke Email Change', url: revokeUrl || '#', brandColor: '#dc2626' })}
  <p style="margin:10px 0 0;font-size:11px;color:#991b1b;">Revoke link expires at: ${safeRevokeExpires}</p>
</div>
<p style="font-size:12px;color:#6b7280;word-break:break-all;">Or copy this link into your browser:<br>${safeRevokeUrl}</p>
`
    : `<p style="font-size:13px;color:#374151;">Your new email address is now verified and active for notifications and account recovery.</p>`;

  const body = `
<p>Hello ${safeRecipientName},</p>
<p>The email address on your <strong>${safeSchoolName}</strong> account has been successfully updated.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;background:#f9fafb;border-radius:6px;padding:12px;">
  ${oldEmail ? `<tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Previous Email:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeOldEmail}</td></tr>` : ''}
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>New Email:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeNewEmail}</td></tr>
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Changed At:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeChangedAt}</td></tr>
</table>
${securityBlockHtml}
${dividerHtml()}
<p style="font-size:12px;color:#6b7280;">If you need help, please contact your school administrator.</p>
`;

  const textLines = [
    `Hello ${recipientName || 'User'},`,
    '',
    `The email address on your ${schoolName || 'SchoolChakra'} account has been updated.`,
    ...(oldEmail ? [`Previous Email: ${oldEmail}`] : []),
    `New Email: ${newEmail}`,
    `Changed At: ${changedAtFormatted}`,
    '',
    ...(isOldRecipient
      ? [
          'DID NOT MAKE THIS CHANGE?',
          `Use this link within 24 hours to revert your email back to ${oldEmail}:`,
          revokeUrl || '',
          `Revoke link expires at: ${revokeExpiresFormatted}`,
        ]
      : ['Your new email address is now verified and active for notifications and account recovery.']),
  ];

  const subject = isOldRecipient
    ? `Security Alert: Email Address Changed — ${schoolName || 'SchoolChakra'}`
    : `Email Address Updated — ${schoolName || 'SchoolChakra'}`;

  return {
    subject,
    html: layoutHtml({ body, schoolName: schoolName || 'SchoolChakra', brandColor: brandColor || '#3b82f6' }),
    text: layoutText({ body: textLines.join('\n'), schoolName: schoolName || 'SchoolChakra' }),
  };
}

/**
 * Render verification/confirmation link email sent when an admin sets/updates a user's email
 * (or when a user resends verification for an unverified email).
 */
export function renderEmailVerificationLinkMessage({
  recipientName = 'User',
  schoolName = 'SchoolChakra',
  brandColor = '#3b82f6',
  email,
  verifyUrl,
  issuedAt,
  expiresAt,
  expiryHours = 24,
  updatedByAdmin = true,
}) {
  const issuedAtFormatted = formatDateTimeIST(issuedAt);
  const expiresAtFormatted = formatDateTimeIST(expiresAt);

  const safeRecipientName = escapeHtml(recipientName || 'User');
  const safeSchoolName = escapeHtml(schoolName || 'SchoolChakra');
  const safeEmail = escapeHtml(email || '');
  const safeVerifyUrl = escapeHtml(verifyUrl || '');
  const safeIssuedAt = escapeHtml(issuedAtFormatted);
  const safeExpiresAt = escapeHtml(expiresAtFormatted);
  const safeHours = escapeHtml(String(expiryHours));

  const body = `
<p>Hello ${safeRecipientName},</p>
<p>${updatedByAdmin ? `An administrator set <strong>${safeEmail}</strong> as the email address for your <strong>${safeSchoolName}</strong> account.` : `Please verify <strong>${safeEmail}</strong> for your <strong>${safeSchoolName}</strong> account.`}</p>
<p>Click the button below to confirm and verify this email address. Until verified, it will remain marked as unverified on your profile.</p>
<div style="margin:24px 0;text-align:center;">
  ${buttonHtml({ text: 'Verify Email Address', url: verifyUrl || '#', brandColor: brandColor || '#3b82f6' })}
</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;background:#f9fafb;border-radius:6px;padding:12px;">
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Sent At:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeIssuedAt}</td></tr>
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Expires At:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeExpiresAt}</td></tr>
  <tr><td style="padding:6px 12px;font-size:13px;color:#4b5563;"><strong>Validity:</strong></td><td style="padding:6px 12px;font-size:13px;color:#111827;text-align:right;">${safeHours} hours</td></tr>
</table>
<p style="font-size:12px;color:#6b7280;word-break:break-all;">If the button does not work, copy and paste this link into your browser:<br>${safeVerifyUrl}</p>
${dividerHtml()}
<p style="font-size:12px;color:#6b7280;">If this email address does not belong to your account, you can safely ignore this message.</p>
`;

  const text = [
    `Hello ${recipientName || 'User'},`,
    '',
    updatedByAdmin
      ? `An administrator set ${email} as the email address for your ${schoolName || 'SchoolChakra'} account.`
      : `Please verify ${email} for your ${schoolName || 'SchoolChakra'} account.`,
    '',
    'Click the link below to verify this email address:',
    verifyUrl || '',
    '',
    `Sent At: ${issuedAtFormatted}`,
    `Expires At: ${expiresAtFormatted}`,
    `Validity: ${expiryHours} hours`,
  ].join('\n');

  const subject = `Confirm Your Email Address — ${schoolName || 'SchoolChakra'}`;

  return {
    subject,
    html: layoutHtml({ body, schoolName: schoolName || 'SchoolChakra', brandColor: brandColor || '#3b82f6' }),
    text: layoutText({ body: text, schoolName: schoolName || 'SchoolChakra' }),
    issuedAtFormatted,
    expiresAtFormatted,
  };
}

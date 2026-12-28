// Email channel adapter - Resend integration
// This is the ONLY module that imports the Resend SDK.
// Business modules never import Resend or know it exists.
import { createHash } from 'node:crypto';
import { config } from '../../config/env.js';
import { resolveRecipientEmail } from '../formatters.js';
import {
  resolveEmailTemplate,
  mapTemplateVariables,
  renderEmailUpdateOtpMessage,
  renderEmailChangeOtpMessage,
  renderEmailChangeConfirmedMessage,
  renderEmailVerificationLinkMessage,
  renderPasswordResetMessage,
  layoutHtml,
  layoutText,
  escapeHtml,
} from '../templates/index.js';

// Lazy-initialized Resend client (singleton)
let resend = null;

async function getResend() {
  if (!resend) {
    const { Resend } = await import('resend');
    resend = new Resend(config.resend.apiKey);
  }
  return resend;
}

const FROM_ADDRESS = config.resend.fromAddress;
const FROM_NAME = config.resend.fromName;
const REPLY_TO = config.resend.replyTo;

const FROM = `${FROM_NAME} <${FROM_ADDRESS}>`;

/**
 * Normalize Resend API response/error into the application's delivery-status model.
 *
 * @param {Object} resendResponse - Resend SDK response { data: { id }, error }
 * @returns {Object} { providerMessageId, providerStatus, error }
 */
export function normalizeResendResponse(resendResponse) {
  if (resendResponse.error) {
    return {
      providerMessageId: null,
      providerStatus: 'failed',
      error: normalizeResendError(resendResponse.error),
    };
  }

  return {
    providerMessageId: resendResponse.data?.id,
    providerStatus: 'accepted',
    error: null,
  };
}

/**
 * Normalize a Resend error into a non-sensitive, application-safe error object.
 *
 * @param {Object} err - Resend error
 * @returns {Object} { code, message, retryable }
 */
export function normalizeResendError(err) {
  const statusCode = err.statusCode || err.status || 500;
  const message = err.message || 'Resend API error';

  // Non-retryable: 4xx client errors (auth, validation, config)
  const nonRetryable = [400, 401, 403, 404, 409, 422].includes(statusCode);

  return {
    code: err.code || `RESEND_${statusCode}`,
    message: stripSensitiveData(message),
    retryable: !nonRetryable && statusCode >= 500,
    statusCode,
  };
}

/**
 * Strip potentially sensitive data from error messages.
 */
function stripSensitiveData(message) {
  // Remove API keys, email content, PII patterns
  return message
    .replace(/re_[a-zA-Z0-9]+/g, '[REDACTED_API_KEY]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/whsec_[a-zA-Z0-9]+/g, '[REDACTED_WEBHOOK_SECRET]');
}

/**
 * Generate a deterministic idempotency key for a Resend send call.
 * Resend idempotency keys expire after 24 hours and max 256 chars.
 *
 * @param {string} eventId
 * @param {string} recipientUserId
 * @param {string} channel
 * @param {number} attemptNumber
 * @returns {string}
 */
export function generateResendIdempotencyKey(eventId, recipientUserId, channel, attemptNumber) {
  const input = `${eventId}|${recipientUserId}|${channel}|${attemptNumber}`;
  const hash = createHash('sha256').update(input).digest('hex');
  return `resend_${hash.slice(0, 64)}`; // well under 256 char limit
}

/**
 * Render an email message from template + variables.
 * Returns { html, text, subject } ready for Resend.
 *
 * @param {string} eventType
 * @param {Object} templateVars
 * @returns {Object} { html, text, subject }
 */
export function renderEmailMessage(eventType, templateVars) {
  const template = resolveEmailTemplate(eventType);
  if (!template) {
    // Fallback generic template (body is user-influenced — escape for HTML)
    return {
      html: `<p>${escapeHtml(templateVars.body || 'You have a new notification from SchoolChakra.')}</p>`,
      text: templateVars.body || 'You have a new notification from SchoolChakra.',
      subject: templateVars.subject || 'New Notification',
    };
  }

  // Escape every string variable for the HTML rendering only. Individual
  // event templates interpolate vars.* directly (title, recipientName, …);
  // escaping once here covers all of them without touching intentional
  // markup in the template bodies. Text + subject keep raw values.
  const htmlVars = {};
  for (const [k, v] of Object.entries(templateVars || {})) {
    htmlVars[k] = typeof v === 'string' ? escapeHtml(v) : v;
  }
  const htmlBody = template.html(htmlVars);
  const textBody = template.text(templateVars);
  const subject = typeof template.subject === 'function'
    ? template.subject(templateVars)
    : template.subject;

  return {
    html: layoutHtml({ body: htmlBody, schoolName: templateVars.schoolName, brandColor: templateVars.brandColor }),
    text: layoutText({ body: textBody, schoolName: templateVars.schoolName }),
    subject,
  };
}

/**
 * Send a single email via Resend.
 *
 * @param {Object} params
 * @param {string} params.to - recipient email
 * @param {string} params.subject
 * @param {string} params.html
 * @param {string} params.text
 * @param {string} params.idempotencyKey
 * @param {string} [params.replyTo]
 * @returns {Promise<Object>} { providerMessageId, providerStatus, error }
 */
export async function sendEmail({ to, subject, html, text, idempotencyKey, replyTo }) {
  if (!config.resend.apiKey) {
    return {
      providerMessageId: null,
      providerStatus: 'failed',
      error: {
        code: 'RESEND_NOT_CONFIGURED',
        message: 'Email service is not configured',
        retryable: false,
        statusCode: 503,
      },
    };
  }

  try {
    const resendClient = await getResend();
    // Resend idempotency is a per-request option (2nd argument), NOT an
    // email MIME header — headers here would only set a mail header.
    const response = await resendClient.emails.send(
      {
        from: FROM,
        to: [to],
        subject,
        html,
        text,
        ...(replyTo ? { reply_to: replyTo } : {}),
      },
      { idempotencyKey }
    );

    return normalizeResendResponse(response);
  } catch (err) {
    return {
      providerMessageId: null,
      providerStatus: 'failed',
      error: normalizeResendError(err),
    };
  }
}

/**
 * Send a transactional OTP email for self-service email verification.
 */
export async function sendEmailUpdateOtpEmail({
  to,
  recipientName,
  otp,
  issuedAt,
  expiresAt,
  expiryMinutes,
  schoolName,
  brandColor,
  otpRecordId,
}) {
  const rendered = renderEmailUpdateOtpMessage({
    recipientName,
    newEmail: to,
    otp,
    issuedAt,
    expiresAt,
    expiryMinutes,
    schoolName,
    brandColor,
  });

  return sendEmail({
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    idempotencyKey: `email_otp_${otpRecordId}`,
    replyTo: REPLY_TO,
  });
}

/**
 * Send a transactional password reset email containing a single-use reset link.
 */
export async function sendPasswordResetEmail({
  to,
  recipientName,
  schoolName,
  brandColor,
  resetUrl,
  requestedByName,
  requestedByRole,
  issuedAt,
  expiresAt,
  expiryMinutes,
  resetTokenId,
}) {
  const rendered = renderPasswordResetMessage({
    recipientName,
    schoolName,
    brandColor,
    resetUrl,
    requestedByName,
    requestedByRole,
    issuedAt,
    expiresAt,
    expiryMinutes,
  });

  return sendEmail({
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    idempotencyKey: `pw_reset_${resetTokenId}`,
    replyTo: REPLY_TO,
  });
}

/**
 * Send OTP email for either the old or new email step of a secure email change.
 */
export async function sendEmailChangeOtpEmail({
  to,
  recipientName,
  schoolName,
  brandColor,
  target,
  newEmail,
  otp,
  issuedAt,
  expiresAt,
  expiryMinutes,
  idempotencySuffix,
}) {
  const rendered = renderEmailChangeOtpMessage({
    recipientName,
    schoolName,
    brandColor,
    target,
    newEmail,
    otp,
    issuedAt,
    expiresAt,
    expiryMinutes,
  });

  return sendEmail({
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    idempotencyKey: `email_chg_otp_${idempotencySuffix}`,
    replyTo: REPLY_TO,
  });
}

/**
 * Send confirmation email after an email update succeeds (with 24h revoke link for old email).
 */
export async function sendEmailChangeConfirmedEmail({
  to,
  recipientName,
  schoolName,
  brandColor,
  recipientKind,
  oldEmail,
  newEmail,
  changedAt,
  revokeUrl,
  revokeExpiresAt,
  idempotencySuffix,
}) {
  const rendered = renderEmailChangeConfirmedMessage({
    recipientName,
    schoolName,
    brandColor,
    recipientKind,
    oldEmail,
    newEmail,
    changedAt,
    revokeUrl,
    revokeExpiresAt,
  });

  return sendEmail({
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    idempotencyKey: `email_chg_done_${idempotencySuffix}`,
    replyTo: REPLY_TO,
  });
}

/**
 * Send email verification/confirmation link (used after admin sets/updates email or on resend).
 */
export async function sendEmailVerificationLinkEmail({
  to,
  recipientName,
  schoolName,
  brandColor,
  verifyUrl,
  issuedAt,
  expiresAt,
  expiryHours,
  updatedByAdmin,
  verificationTokenId,
}) {
  const rendered = renderEmailVerificationLinkMessage({
    recipientName,
    schoolName,
    brandColor,
    email: to,
    verifyUrl,
    issuedAt,
    expiresAt,
    expiryHours,
    updatedByAdmin,
  });

  return sendEmail({
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    idempotencyKey: `email_verify_${verificationTokenId}`,
    replyTo: REPLY_TO,
  });
}

/**
 * ChannelAdapter interface implementation for email.
 * Called by the channel dispatcher.
 *
 * @param {Object} params
 * @param {Object} params.recipient - { userId, email, name, role, schoolId }
 * @param {Object} params.event - notification event payload
 * @param {Object} params.school - { name, themeColor }
 * @param {number} params.attemptNumber
 * @returns {Promise<Object>} delivery result
 */
export async function deliverEmail({ recipient, event, school, attemptNumber = 0, message: preRenderedMessage }) {
  // Uses the dedicated User.email column.
  const email = resolveRecipientEmail(recipient);
  if (!email) {
    return {
      status: 'SKIPPED',
      reason: 'no_email_address',
      providerMessageId: null,
      providerStatus: null,
      error: { code: 'NO_EMAIL', message: 'Recipient has no email address', retryable: false },
    };
  }

  const templateVars = mapTemplateVariables(event, recipient, school);
  const message = preRenderedMessage || renderEmailMessage(event.eventType, templateVars);
  const idempotencyKey = generateResendIdempotencyKey(
    event.eventId,
    recipient.userId,
    'email',
    attemptNumber
  );

  const result = await sendEmail({
    to: email,
    subject: message.subject,
    html: message.html,
    text: message.text,
    idempotencyKey,
    replyTo: REPLY_TO,
  });

  return {
    status: result.error ? 'FAILED' : 'SENT',
    providerMessageId: result.providerMessageId,
    providerStatus: result.providerStatus,
    error: result.error,
    templateVars,
    message,
  };
}

export { getResend, FROM, FROM_ADDRESS, FROM_NAME };

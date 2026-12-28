// Local formatting helpers for notification templates
// (backend is a standalone package; does not depend on @schoolchakra/shared at runtime)

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

/**
 * Extract a plausible email address from a free-form string.
 * Used for CSV-import contact cells (may contain phone and/or email).
 * Returns null when no email-shaped substring is present.
 */
export function extractEmailAddress(value) {
  if (!value || typeof value !== 'string') return null;
  const match = value.match(EMAIL_RE);
  return match ? match[0] : null;
}

/**
 * Resolve the recipient email for a resolved audience member.
 * Uses the dedicated `User.email` column only.
 */
export function resolveRecipientEmail(recipient) {
  if (!recipient) return null;
  return extractEmailAddress(recipient.email);
}

/**
 * Convert integer paise to INR string with Indian grouping.
 * e.g. 15000 -> "₹150.00", 123456 -> "₹1,234.56"
 */
export function formatINR(paise) {
  if (paise == null) return '₹0.00';
  const rupees = Math.round(Number(paise)) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Format a Date or ISO string to IST date string (DD MMM YYYY).
 */
export function formatDateIST(dateInput) {
  if (!dateInput) return '';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return '';
  const istOffsetMs = 5 * 60 * 60 * 1000 + 30 * 60 * 1000;
  const istTime = new Date(d.getTime() + istOffsetMs);
  const day = String(istTime.getUTCDate()).padStart(2, '0');
  const month = MONTHS_SHORT[istTime.getUTCMonth()];
  const year = istTime.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Deterministic IST date + time formatter with seconds and timezone label
 * e.g. "29 Dec 2026, 12:47:01 AM IST (UTC+05:30)".
 */
export function formatDateTimeIST(dateInput) {
  if (!dateInput) return '';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return '';
  const istOffsetMs = 5 * 60 * 60 * 1000 + 30 * 60 * 1000;
  const istTime = new Date(d.getTime() + istOffsetMs);
  const day = String(istTime.getUTCDate()).padStart(2, '0');
  const month = MONTHS_SHORT[istTime.getUTCMonth()];
  const year = istTime.getUTCFullYear();
  const h24 = istTime.getUTCHours();
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = String(h24 % 12 || 12).padStart(2, '0');
  const min = String(istTime.getUTCMinutes()).padStart(2, '0');
  const sec = String(istTime.getUTCSeconds()).padStart(2, '0');
  return `${day} ${month} ${year}, ${h12}:${min}:${sec} ${period} IST (UTC+05:30)`;
}

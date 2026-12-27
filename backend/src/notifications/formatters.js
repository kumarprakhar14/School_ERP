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

/**
 * Format a Date or ISO string to IST date string (DD MMM YYYY).
 */
export function formatDateIST(dateInput) {
  if (!dateInput) return '';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return '';
  // IST is UTC+5:30
  const istOffsetMs = 5 * 60 * 60 * 1000 + 30 * 60 * 1000;
  const istTime = new Date(d.getTime() + istOffsetMs);
  return istTime.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

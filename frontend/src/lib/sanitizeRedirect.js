const hasControlChars = (str) => [...str].some((ch) => ch.charCodeAt(0) <= 0x1f);

export function getSafeRedirectPath(rawRedirect) {
  if (typeof rawRedirect !== 'string') return '/';
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\') || hasControlChars(trimmed)) {
    return '/';
  }
  return trimmed;
}

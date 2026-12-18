export function getSafeRedirectPath(rawRedirect) {
  if (typeof rawRedirect !== 'string') return '/';
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\') || /[\x00-\x1f]/.test(trimmed)) {
    return '/';
  }
  return trimmed;
}

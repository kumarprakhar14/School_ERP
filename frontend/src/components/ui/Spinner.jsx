import { Loader2 } from 'lucide-react';

/**
 * Standard loading spinner — replaces ad-hoc border-based CSS spinners
 * (`border-4 border-blue-200 border-t-blue-600 animate-spin` etc.).
 *
 * @param {String} className - Size/color overrides (default `w-8 h-8 text-blue-600`).
 * @param {String} label - Accessible label announced by screen readers.
 */
export default function Spinner({ className = 'w-8 h-8 text-blue-600', label = 'Loading' }) {
  return (
    <Loader2 className={`animate-spin ${className}`} role="status" aria-label={label} />
  );
}

/**
 * Centered spinner for panel/card regions.
 */
export function PanelSpinner({ className = 'flex justify-center items-center p-12', label = 'Loading' }) {
  return (
    <div className={className} aria-busy="true">
      <Spinner label={label} />
    </div>
  );
}

/**
 * Full-viewport spinner for page-level loading gates.
 */
export function PageSpinner({ label = 'Loading page' }) {
  return (
    <div className="flex items-center justify-center min-h-empty-sm" aria-busy="true">
      <Spinner className="w-10 h-10 text-blue-600" label={label} />
    </div>
  );
}
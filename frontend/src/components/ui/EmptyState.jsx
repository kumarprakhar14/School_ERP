import Button from './Button';

/**
 * Empty-state primitive for every "nothing to show" moment.
 *
 * Variants (icon tile tone + semantics), all from design tokens:
 * - 'default'    : neutral informational empty state
 * - 'first-use'  : brand-new tenant / nothing exists yet — pair with an onboarding CTA
 * - 'cleared'    : everything consumed ("you're all caught up") — positive tone
 * - 'error'      : fetch/render failure — never show empty copy for an error
 * - 'no-results' : search/filter matched nothing — pair with a clear-filters action
 *
 * @param {React.Component} icon - Lucide icon component rendered in the tinted tile.
 * @param {'default'|'first-use'|'cleared'|'error'|'no-results'} variant
 * @param {String} title - Bold heading (Plus Jakarta Sans).
 * @param {String} description - Muted supporting copy, max-w-sm.
 * @param {React.ReactNode} action - Primary action node (e.g. <Button>).
 * @param {React.ReactNode} secondaryAction - Secondary action node rendered beside `action`.
 * @param {Function} onRetry - Convenience prop: renders a "Try again" Button (used for `error`).
 * @param {String} retryLabel - Label for the onRetry button.
 * @param {Boolean} bare - Drop the card chrome (surface bg, border, radius, padding) for
 *   embedding inside a parent card or table cell that already provides it.
 */
const TILE_VARIANT_CLASSES = {
  default: 'bg-surface-muted text-ink-muted',
  'first-use': 'bg-blue-50 text-blue-700 border border-blue-200',
  cleared: 'bg-emerald-50 text-emerald-600 border border-emerald-200',
  error: 'bg-red-50 text-red-600 border border-red-200',
  'no-results': 'bg-surface-muted text-ink-muted border border-hairline',
};

export default function EmptyState({
  icon: Icon,
  variant = 'default',
  title,
  description,
  action,
  secondaryAction,
  onRetry,
  retryLabel = 'Try again',
  bare = false,
  className = '',
}) {
  const tileClasses = TILE_VARIANT_CLASSES[variant] || TILE_VARIANT_CLASSES.default;
  const hasActions = Boolean(onRetry || action || secondaryAction);
  const shellClasses = bare
    ? 'text-center flex flex-col items-center justify-center'
    : 'bg-surface border border-hairline rounded-2xl p-8 sm:p-12 text-center flex flex-col items-center justify-center';

  return (
    <div
      role={variant === 'error' ? 'alert' : undefined}
      className={`${shellClasses} ${className}`}
    >
      {Icon && (
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${tileClasses}`}>
          <Icon className="w-6 h-6" />
        </div>
      )}
      {title && (
        <h3 className="font-heading text-base font-bold text-ink">{title}</h3>
      )}
      {description && (
        <p className="mt-1.5 text-sm text-ink-muted max-w-sm leading-relaxed">{description}</p>
      )}
      {hasActions && (
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          {onRetry && (
            <Button onClick={onRetry} variant={variant === 'error' ? 'primary' : 'secondary'}>
              {retryLabel}
            </Button>
          )}
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
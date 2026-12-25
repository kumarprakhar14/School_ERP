/**
 * Helpful, warm-campus empty state with optional CTA.
 */
export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = '',
}) {
  return (
    <div className={`bg-surface border border-hairline rounded-2xl p-8 sm:p-12 text-center flex flex-col items-center justify-center ${className}`}>
      {Icon && (
        <div className="w-12 h-12 rounded-2xl bg-surface-muted text-ink-muted flex items-center justify-center mb-4">
          <Icon className="w-6 h-6" />
        </div>
      )}
      {title && (
        <h3 className="font-heading text-base font-bold text-ink">{title}</h3>
      )}
      {description && (
        <p className="mt-1.5 text-sm text-ink-muted max-w-sm leading-relaxed">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

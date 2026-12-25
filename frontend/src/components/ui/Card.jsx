/**
 * Editorial Ink surface card with single-layer elevation (hairline border or subtle surface tint).
 */
export function Card({
  children,
  variant = 'default',
  padding = 'md',
  className = '',
  ...props
}) {
  const variantClasses = {
    default: 'bg-surface border border-hairline',
    subtle: 'bg-surface-subtle border border-hairline',
    muted: 'bg-surface-muted/70 border border-hairline',
    elevated: 'bg-surface shadow-elevated',
  };

  const paddingClasses = {
    none: '',
    sm: 'p-4',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-8',
  };

  return (
    <div
      className={`rounded-2xl ${variantClasses[variant] || variantClasses.default} ${paddingClasses[padding] ?? paddingClasses.md} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, icon: Icon, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 pb-4 mb-4 border-b border-hairline ${className}`}>
      <div className="flex items-start gap-2.5 min-w-0">
        {Icon && (
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 mt-0.5">
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0">
          <h2 className="font-heading text-base font-bold text-ink tracking-tight leading-snug">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{subtitle}</p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export default Card;

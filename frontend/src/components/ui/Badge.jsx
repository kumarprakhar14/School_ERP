const TONE_CLASSES = {
  neutral: 'bg-surface-muted text-ink-secondary border-hairline',
  primary: 'bg-blue-50 text-blue-800 border-blue-200',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-red-800 border-red-200',
  info: 'bg-sky-50 text-sky-800 border-sky-200',
};

/**
 * Semantic status pill with hue-matched foreground text for accessible contrast.
 */
export default function Badge({
  children,
  tone = 'neutral',
  dot = false,
  className = '',
}) {
  const dotColors = {
    neutral: 'bg-ink-muted',
    primary: 'bg-blue-600',
    success: 'bg-emerald-600',
    warning: 'bg-amber-600',
    danger: 'bg-red-600',
    info: 'bg-sky-600',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${TONE_CLASSES[tone] || TONE_CLASSES.neutral} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[tone] || dotColors.neutral}`} />}
      {children}
    </span>
  );
}

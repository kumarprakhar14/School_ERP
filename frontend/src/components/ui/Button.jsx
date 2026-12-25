import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary: 'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 border border-transparent focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2',
  secondary: 'bg-surface text-ink border border-hairline hover:bg-surface-subtle hover:border-hairline-strong focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2',
  soft: 'bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2',
  ghost: 'bg-transparent text-ink-secondary border border-transparent hover:bg-surface-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-blue-500',
  danger: 'bg-red-600 text-white hover:bg-red-700 border border-transparent focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2',
  'danger-soft': 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 focus-visible:ring-2 focus-visible:ring-red-500',
};

const SIZE_CLASSES = {
  sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'px-4 py-2 text-sm rounded-xl gap-2',
  lg: 'px-5 py-2.5 text-sm rounded-xl gap-2',
};

/**
 * Consistent interactive button primitive with loading state and school-theme focus ring.
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center font-semibold transition-colors duration-150 cursor-pointer outline-none disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

/**
 * Standardized editorial page header with optional back action, subtitle, and right-aligned actions.
 */
export default function PageHeader({
  title,
  subtitle,
  backTo,
  backLabel = 'Back',
  badge,
  actions,
  className = '',
}) {
  const navigate = useNavigate();

  return (
    <div className={`flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 ${className}`}>
      <div className="min-w-0">
        {backTo !== undefined && (
          <button
            type="button"
            onClick={() => (typeof backTo === 'number' ? navigate(backTo) : navigate(backTo))}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink mb-2 transition-colors cursor-pointer bg-transparent border-0 p-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </button>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink tracking-tight leading-tight">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="mt-1.5 text-sm text-ink-muted max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

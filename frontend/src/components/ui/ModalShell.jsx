import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const SIZE_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

/**
 * Unified portal modal shell with Escape dismissal, backdrop click, and Editorial Ink framing.
 */
export default function ModalShell({
  isOpen,
  onClose,
  title,
  subtitle,
  size = 'md',
  disableClose = false,
  children,
  footer,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !disableClose && onClose) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, disableClose, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-modal flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-ink/40 backdrop-blur-[2px]"
        onClick={() => {
          if (!disableClose && onClose) onClose();
        }}
      />
      <div
        className={`relative z-10 w-full ${SIZE_CLASSES[size] || SIZE_CLASSES.md} bg-surface rounded-2xl shadow-popover flex flex-col max-h-modal overflow-hidden animate-in zoom-in-95 duration-150`}
      >
        {title && (
          <div className="px-6 py-4 border-b border-hairline bg-surface-subtle flex items-start justify-between gap-4 shrink-0">
            <div className="min-w-0">
              <h2 className="font-heading text-lg font-bold text-ink leading-snug">{title}</h2>
              {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
            </div>
            {onClose && (
              <button
                type="button"
                disabled={disableClose}
                onClick={onClose}
                aria-label="Close modal"
                className="p-1.5 -mr-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
          {children}
        </div>

        {footer && (
          <div className="px-6 py-3.5 border-t border-hairline bg-surface-subtle flex flex-wrap items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle } from 'lucide-react';

export default function ConfirmDialog({ 
  isOpen, 
  title, 
  message, 
  onConfirm, 
  onCancel, 
  confirmText = 'Confirm', 
  cancelText = 'Cancel',
  isDestructive = true,
  confirmColor
}) {
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !submitting && onCancel) {
        onCancel();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, submitting, onCancel]);

  if (!isOpen) return null;

  const destructive = confirmColor ? confirmColor === 'red' : isDestructive;

  const handleConfirmClick = async () => {
    if (submitting || !onConfirm) return;
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-confirm flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-150" role="alertdialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-ink/40 backdrop-blur-[2px]"
        onClick={() => { if (!submitting && onCancel) onCancel(); }}
      ></div>
      <div className="bg-surface rounded-2xl shadow-popover w-full max-w-sm relative z-10 flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="p-6">
          <div className="flex items-start">
            <div className={`flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-xl ${destructive ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-blue-50 text-blue-600 border border-blue-100'}`}>
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="text-left ml-4">
              <h3 className="font-heading text-base font-bold text-ink" id="modal-title">
                {title}
              </h3>
              <div className="mt-1.5">
                <p className="text-sm text-ink-muted leading-relaxed">
                  {message}
                </p>
              </div>
            </div>
          </div>
        </div>
        <div className="bg-surface-subtle px-5 py-3.5 sm:flex sm:flex-row-reverse gap-2.5 border-t border-hairline">
          <button
            type="button"
            disabled={submitting}
            className={`w-full inline-flex justify-center rounded-xl border border-transparent px-4 py-2 text-sm font-semibold text-white sm:w-auto transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
              destructive 
                ? 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-500' 
                : 'bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-500'
            }`}
            onClick={handleConfirmClick}
          >
            {submitting ? 'Processing...' : confirmText}
          </button>
          <button
            type="button"
            disabled={submitting}
            className="mt-2.5 sm:mt-0 w-full inline-flex justify-center rounded-xl border border-hairline px-4 py-2 bg-surface text-sm font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink sm:w-auto transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            onClick={onCancel}
          >
            {cancelText}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import usePopoverPosition from '../../hooks/usePopoverPosition';
import { formatMonthLabel, getLocalTodayStr } from '../../lib/dateUtils';

/**
 * MonthPicker
 *
 * Themed month-popover replacement for native <input type="month"> and for
 * paired month/year controls (e.g. fee billing month + year).
 * Value format is 'YYYY-MM'.
 *
 * @param {String} value - Selected 'YYYY-MM' (or '' when empty).
 * @param {Function} onChange - (monthStr) => void when a month is picked or cleared.
 * @param {String} placeholder - Trigger text when empty (default 'Pick a month').
 * @param {String} min - Minimum selectable 'YYYY-MM'.
 * @param {String} max - Maximum selectable 'YYYY-MM'.
 * @param {Boolean} clearable - Show a Clear action in the popover footer.
 * @param {Boolean} disabled - Disables the trigger.
 * @param {String} className - Extra classes for the trigger (e.g. width).
 * @param {String} id - Optional id for the trigger.
 * @param {String} ariaLabel - Accessible name for the trigger.
 */

const MONTH_ABBREVIATIONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function MonthPicker({
  value,
  onChange,
  placeholder = 'Pick a month',
  min,
  max,
  clearable = false,
  disabled = false,
  className = '',
  id,
  ariaLabel,
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const todayStr = getLocalTodayStr(); // 'YYYY-MM-DD'
  const currentMonthStr = todayStr.slice(0, 7);

  // Displayed year follows the value; falls back to current year.
  const [viewYear, setViewYear] = useState(() => (value ? Number(value.slice(0, 4)) : new Date().getFullYear()));

  useEffect(() => {
    if (value) setViewYear(Number(value.slice(0, 4)));
  }, [value]);

  const coords = usePopoverPosition(open, triggerRef, { minWidth: 256 });

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (e) => {
      if (triggerRef.current?.contains(e.target)) return;
      if (popoverRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const openMenu = () => {
    if (disabled) return;
    if (value) setViewYear(Number(value.slice(0, 4)));
    setOpen(true);
  };

  const closeMenu = ({ refocus = true } = {}) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };

  const isMonthDisabled = (monthStr) => Boolean((min && monthStr < min) || (max && monthStr > max));

  const handleSelect = (monthStr) => {
    if (isMonthDisabled(monthStr)) return;
    onChange(monthStr);
    closeMenu();
  };

  const handleClear = () => {
    onChange('');
    closeMenu();
  };

  const triggerClasses = disabled
    ? 'border-hairline bg-surface-muted text-ink-muted opacity-60 cursor-not-allowed'
    : open
      ? 'border-blue-500 bg-surface ring-2 ring-blue-100 cursor-pointer'
      : 'border-hairline bg-surface-subtle cursor-pointer hover:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => (open ? closeMenu({ refocus: false }) : openMenu())}
        onKeyDown={(e) => {
          if (!open && ['ArrowDown', 'Enter', ' '].includes(e.key)) {
            e.preventDefault();
            openMenu();
          }
        }}
        className={`w-full flex items-center gap-2 px-3.5 py-2.5 border rounded-xl text-sm text-left transition-colors outline-none ${triggerClasses} ${className}`}
      >
        <Calendar className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
        <span className={`flex-1 truncate ${value ? 'text-ink font-medium' : 'text-ink-muted'}`}>
          {value ? formatMonthLabel(value) : placeholder}
        </span>
      </button>

      {open && coords && createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-modal="false"
          aria-label="Choose month"
          style={{
            position: 'fixed',
            left: coords.left,
            top: coords.top,
            width: Math.max(coords.width, 256),
          }}
          className="z-dropdown bg-surface rounded-xl shadow-popover overflow-hidden animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="p-3">
            {/* Year navigation header */}
            <div className="flex items-center justify-between gap-1 mb-2">
              <button
                type="button"
                onClick={() => setViewYear((y) => y - 1)}
                aria-label="Previous year"
                className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="font-heading text-sm font-bold text-ink tabular-nums">{viewYear}</span>
              <button
                type="button"
                onClick={() => setViewYear((y) => y + 1)}
                aria-label="Next year"
                className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div role="grid" aria-label="Months" className="grid grid-cols-3 gap-1">
              {MONTH_ABBREVIATIONS.map((label, monthIndex) => {
                const monthStr = `${viewYear}-${String(monthIndex + 1).padStart(2, '0')}`;
                const isSelected = monthStr === value;
                const isCurrent = monthStr === currentMonthStr;
                const monthDisabled = isMonthDisabled(monthStr);
                return (
                  <button
                    key={monthStr}
                    type="button"
                    role="gridcell"
                    disabled={monthDisabled}
                    aria-selected={isSelected || undefined}
                    aria-current={isCurrent ? 'date' : undefined}
                    onClick={() => handleSelect(monthStr)}
                    className={`px-2 py-2 rounded-lg text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer disabled:cursor-not-allowed ${
                      isSelected
                        ? 'bg-blue-600 text-white font-semibold'
                        : isCurrent
                          ? 'bg-blue-50 text-blue-800 font-semibold hover:bg-blue-100'
                          : 'text-ink hover:bg-surface-muted'
                    } ${monthDisabled ? 'opacity-40' : ''}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {clearable && (
              <div className="mt-2 pt-2 border-t border-hairline flex justify-end">
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-2 py-1 rounded-lg text-xs font-semibold text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
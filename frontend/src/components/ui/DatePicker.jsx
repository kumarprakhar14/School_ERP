import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import usePopoverPosition from '../../hooks/usePopoverPosition';
import CalendarGrid from './CalendarGrid';
import {
  parseYMD,
  addMonths,
  formatDisplayDate,
  getLocalTodayStr,
} from '../../lib/dateUtils';

/**
 * DatePicker
 *
 * Themed calendar-popover replacement for native <input type="date">.
 * - Trigger matches the app's other form controls; value displays as
 *   '5 Mar 2026' (UTC-safe, matching backend date semantics).
 * - Popover is portal-rendered, never clips inside modals, flips near the
 *   viewport bottom, and closes on outside pointer down / Escape.
 * - Supports min/max bounds, an optional Clear action, and per-day status
 *   tinting via `statusForDate` (HOLIDAY/VACATION/WORKING) for academic
 *   calendar awareness.
 *
 * @param {String} value - Selected 'YYYY-MM-DD' (or '' when empty).
 * @param {Function} onChange - (ymd) => void when a day is picked or cleared.
 * @param {String} placeholder - Trigger text when empty (default 'Pick a date').
 * @param {String} min - Minimum selectable 'YYYY-MM-DD'.
 * @param {String} max - Maximum selectable 'YYYY-MM-DD'.
 * @param {Boolean} clearable - Show a Clear action in the popover footer.
 * @param {Boolean} disabled - Disables the trigger.
 * @param {Function} statusForDate - (ymd) => 'HOLIDAY'|'VACATION'|'WORKING'|null for day tinting.
 * @param {String} className - Extra classes for the wrapper (e.g. width).
 * @param {String} id - Optional id for the trigger.
 * @param {String} ariaLabel - Accessible name for the trigger.
 */
export default function DatePicker({
  value,
  onChange,
  placeholder = 'Pick a date',
  min,
  max,
  clearable = false,
  disabled = false,
  statusForDate,
  className = '',
  id,
  ariaLabel,
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const today = getLocalTodayStr();

  // Displayed month follows the value; falls back to today/min, else current month.
  const initialView = () => {
    if (value) return parseYMD(value);
    if (min) return parseYMD(min);
    return parseYMD(today);
  };
  const [view, setView] = useState(initialView);

  // Re-sync the displayed month when the value changes from outside.
  useEffect(() => {
    if (value) setView(parseYMD(value));
  }, [value]);

  const coords = usePopoverPosition(open, triggerRef, { minWidth: 288 });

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
    if (value) setView(parseYMD(value));
    setOpen(true);
  };

  const closeMenu = ({ refocus = true } = {}) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };

  const handleSelect = (ymd) => {
    onChange(ymd);
    closeMenu();
  };

  const handleToday = () => {
    if (min && today < min) return;
    if (max && today > max) return;
    onChange(today);
    setView(parseYMD(today));
    closeMenu();
  };

  const handleClear = () => {
    onChange('');
    closeMenu();
  };

  const navigate = (delta) => setView((prev) => addMonths(prev.year, prev.month, delta));

  const todayInRange = (!min || today >= min) && (!max || today <= max);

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
        <span className={`flex-1 truncate tabular-nums ${value ? 'text-ink font-medium' : 'text-ink-muted'}`}>
          {value ? formatDisplayDate(value) : placeholder}
        </span>
      </button>

      {open && coords && createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-modal="false"
          aria-label="Choose date"
          style={{
            position: 'fixed',
            left: coords.left,
            top: coords.top,
            width: coords.width,
          }}
          className="z-dropdown bg-surface rounded-xl shadow-popover overflow-hidden animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="p-3">
            {/* Month navigation header */}
            <div className="flex items-center justify-between gap-1 mb-2">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Previous month"
                className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="font-heading text-sm font-bold text-ink tabular-nums">
                {new Date(Date.UTC(view.year, view.month, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleToday}
                  disabled={!todayInRange}
                  className="px-2 py-1 rounded-lg text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => navigate(1)}
                  aria-label="Next month"
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <CalendarGrid
              year={view.year}
              month={view.month}
              selectedYMD={value || ''}
              onSelect={handleSelect}
              onMonthChange={(y, m) => setView({ year: y, month: m })}
              min={min}
              max={max}
              statusForDate={statusForDate}
            />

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
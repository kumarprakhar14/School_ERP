import { useState, useRef, useEffect } from 'react';
import {
  buildMonthGrid,
  formatYMD,
  getMonthStr,
  parseYMD,
  shiftYMD,
  getLocalTodayStr,
  WEEKDAY_LABELS,
} from '../../lib/dateUtils';

/**
 * CalendarGrid (internal primitive)
 *
 * Monday-first month day-grid with roving-focus keyboard navigation
 * (Arrow keys ±1 day, PageUp/PageDown ±1 month, Enter/Space selects).
 * Rendered inside DatePicker popovers and the Academic Calendar month view.
 *
 * @param {Number} year - Displayed year.
 * @param {Number} month - Displayed 0-based month.
 * @param {String} selectedYMD - Selected 'YYYY-MM-DD' (or empty).
 * @param {Function} onSelect - (ymd) => void when a day is committed.
 * @param {Function} [onMonthChange] - (year, month0) => void when keyboard nav crosses a month boundary.
 * @param {String} [min] - Minimum selectable 'YYYY-MM-DD'.
 * @param {String} [max] - Maximum selectable 'YYYY-MM-DD'.
 * @param {Function} [statusForDate] - (ymd) => 'HOLIDAY'|'VACATION'|'WORKING'|null for day tinting.
 * @param {Function} [dayContent] - Optional (cell, status) => JSX rendered inside the day cell (e.g. event labels).
 * @param {String} className - Extra classes for the grid wrapper.
 */

const STATUS_STYLES = {
  HOLIDAY: 'bg-red-50 text-red-700 hover:bg-red-100',
  VACATION: 'bg-blue-50 text-blue-800 hover:bg-blue-100',
  WORKING: 'hover:bg-surface-muted',
};

const STATUS_DOT_STYLES = {
  HOLIDAY: 'bg-red-500',
  VACATION: 'bg-blue-500',
  WORKING: 'bg-emerald-500',
};

export default function CalendarGrid({
  year,
  month,
  selectedYMD,
  onSelect,
  onMonthChange,
  min,
  max,
  statusForDate,
  dayContent,
  className = '',
}) {
  const today = getLocalTodayStr();
  const containerRef = useRef(null);
  const shouldFocusRef = useRef(false);

  const initialFocus = () => {
    if (selectedYMD && getMonthStr(selectedYMD) === getMonthStr(formatYMD(year, month, 1))) return selectedYMD;
    if (getMonthStr(today) === getMonthStr(formatYMD(year, month, 1))) return today;
    return formatYMD(year, month, 1);
  };

  const [focusedYMD, setFocusedYMD] = useState(initialFocus);

  // Re-sync focus when the displayed month changes externally (prev/next buttons).
  useEffect(() => {
    const displayed = getMonthStr(formatYMD(year, month, 1));
    if (getMonthStr(focusedYMD) !== displayed) {
      setFocusedYMD(initialFocus());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  // Move DOM focus after keyboard-driven focus changes.
  useEffect(() => {
    if (shouldFocusRef.current) {
      shouldFocusRef.current = false;
      containerRef.current
        ?.querySelector(`[data-ymd="${focusedYMD}"]`)
        ?.focus();
    }
  }, [focusedYMD]);

  const cells = buildMonthGrid(year, month, today);

  const moveFocus = (nextYMD) => {
    const nextDisplayed = getMonthStr(nextYMD);
    const currentDisplayed = getMonthStr(formatYMD(year, month, 1));
    if (nextDisplayed !== currentDisplayed && onMonthChange) {
      const { year: y, month: m } = parseYMD(nextYMD);
      onMonthChange(y, m);
    }
    shouldFocusRef.current = true;
    setFocusedYMD(nextYMD);
  };

  const isDisabled = (ymd) => Boolean((min && ymd < min) || (max && ymd > max));

  const handleKeyDown = (e) => {
    let next;
    switch (e.key) {
      case 'ArrowLeft': next = shiftYMD(focusedYMD, -1); break;
      case 'ArrowRight': next = shiftYMD(focusedYMD, 1); break;
      case 'ArrowUp': next = shiftYMD(focusedYMD, -7); break;
      case 'ArrowDown': next = shiftYMD(focusedYMD, 7); break;
      case 'PageUp': next = shiftYMD(focusedYMD, -28); break;
      case 'PageDown': next = shiftYMD(focusedYMD, 28); break;
      case 'Home': {
        // Start of the current week (Monday).
        const { year: fy, month: fm, day: fd } = parseYMD(focusedYMD);
        const weekdayIndex = (new Date(Date.UTC(fy, fm, fd)).getUTCDay() + 6) % 7; // Mon=0
        next = shiftYMD(focusedYMD, -weekdayIndex);
        break;
      }
      case 'End': {
        // End of the current week (Sunday).
        const { year: fy, month: fm, day: fd } = parseYMD(focusedYMD);
        const weekdayIndex = (new Date(Date.UTC(fy, fm, fd)).getUTCDay() + 6) % 7; // Mon=0
        next = shiftYMD(focusedYMD, 6 - weekdayIndex);
        break;
      }
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (!isDisabled(focusedYMD)) onSelect(focusedYMD);
        return;
      default:
        return;
    }
    e.preventDefault();
    moveFocus(next);
  };

  return (
    <div
      ref={containerRef}
      role="grid"
      aria-label="Calendar"
      onKeyDown={handleKeyDown}
      className={`select-none ${className}`}
    >
      <div role="row" className="grid grid-cols-7 mb-1">
        {WEEKDAY_LABELS.map((label, i) => (
          <div
            key={label}
            role="columnheader"
            aria-label={label}
            className={`h-8 flex items-center justify-center text-xs font-semibold ${
              i === 6 ? 'text-ink-subtle' : 'text-ink-muted'
            }`}
          >
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((cell) => {
          const status = statusForDate ? statusForDate(cell.ymd) : null;
          const isSelected = cell.ymd === selectedYMD;
          const disabled = isDisabled(cell.ymd);
          const isFocused = cell.ymd === focusedYMD;

          let cellClasses = 'text-sm tabular-nums';
          if (isSelected) {
            cellClasses += ' bg-blue-600 text-white font-semibold hover:bg-blue-700';
          } else if (status && STATUS_STYLES[status]) {
            cellClasses += ` ${STATUS_STYLES[status]} font-medium`;
          } else {
            cellClasses += cell.inMonth ? ' text-ink hover:bg-surface-muted' : ' text-ink-subtle hover:bg-surface-subtle';
          }
          if (cell.isToday && !isSelected) {
            cellClasses += ' font-bold text-blue-700';
            if (status && STATUS_STYLES[status]) cellClasses += ' text-blue-700';
          }
          if (disabled) {
            cellClasses += ' opacity-40 cursor-not-allowed hover:bg-transparent';
          }

          return (
            <button
              key={cell.ymd}
              type="button"
              role="gridcell"
              data-ymd={cell.ymd}
              disabled={disabled}
              aria-disabled={disabled || undefined}
              aria-selected={isSelected || undefined}
              aria-current={cell.isToday ? 'date' : undefined}
              tabIndex={isFocused && !disabled ? 0 : -1}
              onClick={() => { if (!disabled) { onSelect(cell.ymd); setFocusedYMD(cell.ymd); } }}
              className={`relative h-9 w-full max-w-9 mx-auto rounded-lg flex items-center justify-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset cursor-pointer disabled:cursor-not-allowed ${cellClasses}`}
            >
              {dayContent ? dayContent(cell, status) : cell.day}
              {status && STATUS_DOT_STYLES[status] && !isSelected && (
                <span
                  className={`absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${STATUS_DOT_STYLES[status]}`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
import { useState, useRef, useEffect, useId, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import usePopoverPosition from '../../hooks/usePopoverPosition';

/**
 * Select
 *
 * Themed listbox replacement for native <select> elements with small, static
 * option lists (status types, months, payment modes, presets, roles, ...).
 * For large searchable datasets use EntityCombobox instead.
 *
 * - Trigger styled exactly like the app's other form controls (hairline border,
 *   subtle surface, xl radius, school-brand focus ring).
 * - Popover is portal-rendered with fixed positioning, so it never clips inside
 *   modals or scroll containers, and flips above the trigger near the viewport
 *   bottom.
 * - Full keyboard support: ArrowUp/Down, Home/End, type-ahead, Enter/Space to
 *   commit, Escape/Tab to close. ARIA listbox pattern with aria-activedescendant.
 *
 * @param {Array} options - Options as strings or { value, label, disabled? } objects.
 * @param {String|Number} value - Currently selected option value.
 * @param {Function} onChange - (value) => void when an option is committed.
 * @param {String} placeholder - Shown when nothing is selected.
 * @param {String} emptyLabel - Optional "All …"/"None" option with value ''.
 * @param {Component} icon - Optional leading lucide icon component.
 * @param {Boolean} disabled - Disables the trigger.
 * @param {String} className - Extra classes for the wrapper/trigger (e.g. width).
 * @param {String} id - Optional id for the trigger (form association).
 * @param {String} ariaLabel - Accessible name when no visible label is wired.
 */

const TYPE_AHEAD_RESET_MS = 500;

function normalizeOptions(options) {
  return (options || []).map((opt) =>
    opt !== null && typeof opt === 'object' ? opt : { value: opt, label: String(opt) }
  );
}

export default function Select({
  options = [],
  value,
  onChange,
  placeholder = 'Select...',
  emptyLabel,
  icon: Icon,
  disabled = false,
  className = '',
  triggerClassName,
  id,
  ariaLabel,
}) {
  const reactId = useId();
  const listboxId = `${reactId}-listbox`;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const typeAheadRef = useRef({ buffer: '', timer: null });

  const allOptions = useMemo(() => {
    const base = normalizeOptions(options);
    return emptyLabel !== undefined ? [{ value: '', label: emptyLabel }, ...base] : base;
  }, [options, emptyLabel]);

  const selectedOption = allOptions.find((opt) => opt.value === value);
  const coords = usePopoverPosition(open, triggerRef);

  // Close on outside pointer down.
  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (e) => {
      if (triggerRef.current?.contains(e.target)) return;
      if (popoverRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  useEffect(() => () => clearTimeout(typeAheadRef.current.timer), []);

  const openMenu = () => {
    if (disabled) return;
    const idx = allOptions.findIndex((opt) => opt.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
    setOpen(true);
  };

  const closeMenu = ({ refocus = true } = {}) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };

  const commit = (index) => {
    const opt = allOptions[index];
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    closeMenu();
  };

  const moveActive = useCallback((direction) => {
    setActiveIndex((prev) => {
      const total = allOptions.length;
      if (total === 0) return prev;
      let next = prev;
      for (let step = 0; step < total; step++) {
        next = (next + direction + total) % total;
        if (!allOptions[next].disabled) break;
      }
      return allOptions[next].disabled ? prev : next;
    });
  }, [allOptions]);

  const scrollActiveIntoView = (index) => {
    requestAnimationFrame(() => {
      popoverRef.current
        ?.querySelector(`[data-option-index="${index}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    });
  };

  const handleTypeAhead = (char) => {
    const state = typeAheadRef.current;
    clearTimeout(state.timer);
    state.buffer += char.toLowerCase();
    state.timer = setTimeout(() => { state.buffer = ''; }, TYPE_AHEAD_RESET_MS);
    const start = Math.max(activeIndex + 1, 0);
    for (let offset = 0; offset < allOptions.length; offset++) {
      const idx = (start + offset) % allOptions.length;
      const opt = allOptions[idx];
      if (!opt.disabled && opt.label.toLowerCase().startsWith(state.buffer)) {
        setActiveIndex(idx);
        scrollActiveIntoView(idx);
        break;
      }
    }
  };

  const handleKeyDown = (e) => {
    if (disabled) return;

    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        moveActive(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        moveActive(-1);
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(allOptions.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        commit(activeIndex);
        break;
      case 'Escape':
        e.preventDefault();
        closeMenu();
        break;
      case 'Tab':
        setOpen(false);
        break;
      default:
        if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          handleTypeAhead(e.key);
        }
    }
  };

  // Keep the active option visible when the highlight moves via keyboard.
  // scrollActiveIntoView is an inline helper; deps intentionally limited to the
  // values that should trigger a scroll.
  useEffect(() => {
    if (open && activeIndex >= 0) scrollActiveIntoView(activeIndex);
  }, [activeIndex, open]);

  const defaultTriggerClasses = disabled
    ? 'border-hairline bg-surface-muted text-ink-muted opacity-60 cursor-not-allowed'
    : open
      ? 'border-blue-500 bg-surface ring-2 ring-blue-100 cursor-pointer'
      : 'border-hairline bg-surface-subtle text-ink cursor-pointer hover:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

  // `triggerClassName` fully replaces the default color classes (caller owns
  // border/bg/text), so it never fights the defaults via CSS specificity.
  const triggerClasses = triggerClassName || defaultTriggerClasses;
  const inheritsTriggerColor = Boolean(triggerClassName);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? closeMenu({ refocus: false }) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`w-full flex items-center gap-2 px-3.5 py-2.5 border rounded-xl text-sm text-left transition-colors outline-none ${triggerClasses} ${className}`}
      >
        {Icon && <Icon className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />}
        <span className={`flex-1 truncate ${inheritsTriggerColor ? 'font-medium' : selectedOption ? 'text-ink font-medium' : 'text-ink-muted'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-ink-muted shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && coords && createPortal(
        <div
          ref={popoverRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel || placeholder}
          style={{
            position: 'fixed',
            left: coords.left,
            top: coords.top,
            width: coords.width,
            maxHeight: coords.maxHeight,
          }}
          className="z-dropdown bg-surface rounded-xl shadow-popover overflow-hidden animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="max-h-full overflow-y-auto custom-scrollbar p-1.5">
            {allOptions.map((opt, index) => {
              const isSelected = opt.value === value;
              const isActive = index === activeIndex;
              return (
                <div
                  key={`${opt.value}-${index}`}
                  data-option-index={index}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled || undefined}
                  onClick={() => commit(index)}
                  onMouseMove={() => { if (!opt.disabled && index !== activeIndex) setActiveIndex(index); }}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm transition-colors ${
                    opt.disabled
                      ? 'opacity-50 cursor-not-allowed text-ink-muted'
                      : isSelected
                        ? 'bg-blue-50 text-blue-900 font-medium cursor-pointer'
                        : isActive
                          ? 'bg-surface-muted text-ink cursor-pointer'
                          : 'text-ink cursor-pointer hover:bg-surface-subtle'
                  }`}
                >
                  <span className="flex-1 truncate">{opt.label}</span>
                  {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />}
                </div>
              );
            })}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
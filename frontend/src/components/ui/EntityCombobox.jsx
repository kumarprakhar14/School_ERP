import { useState, useRef, useEffect, useId, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronDown, Check } from 'lucide-react';
import usePopoverPosition from '../../hooks/usePopoverPosition';

/**
 * EntityCombobox
 *
 * A reusable, searchable combobox to replace native <select> elements
 * for large datasets (like students, staff, etc.). For small static lists
 * use Select instead.
 *
 * The popover is portal-rendered with fixed positioning (never clips inside
 * modals/scroll panels), supports full keyboard navigation, and follows the
 * ARIA combobox + listbox pattern.
 *
 * @param {Array} options - The array of objects to select from (must have `id`)
 * @param {String|Number} value - The currently selected option's id/value
 * @param {Function} onChange - Callback when an option is selected: (value) => void
 * @param {Function} getDisplayValue - Function to get the string to show in the closed button: (option) => string
 * @param {Function} filterFn - Function to filter the options based on search query: (options, query) => array
 * @param {Function} renderItem - Function to render the rich UI for an option in the list: (option) => JSX
 * @param {String} placeholder - Text when nothing is selected
 * @param {String} searchPlaceholder - Text for the search input
 * @param {Boolean} disabled - Whether the combobox is disabled
 * @param {Function} onSearchChange - Optional callback when the search query changes
 */
export default function EntityCombobox({
  options = [],
  value,
  onChange,
  getDisplayValue,
  filterFn,
  renderItem,
  placeholder = "Select an option...",
  searchPlaceholder = "Search...",
  disabled = false,
  onSearchChange
}) {
  const reactId = useId();
  const listboxId = `${reactId}-listbox`;
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const searchRef = useRef(null);

  const coords = usePopoverPosition(isOpen, triggerRef);

  // Close when clicking outside the component (trigger or portaled popover)
  useEffect(() => {
    if (!isOpen) return undefined;
    function handleClickOutside(event) {
      if (
        wrapperRef.current && !wrapperRef.current.contains(event.target) &&
        popoverRef.current && !popoverRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Filter options based on the search query
  const filteredOptions = filterFn ? filterFn(options, query) : options;

  // Find the currently selected option object
  const selectedOption = options.find(opt => opt.id === value);

  const openMenu = () => {
    if (disabled) return;
    setQuery('');
    const idx = filteredOptions.findIndex(opt => opt.id === value);
    setActiveIndex(idx >= 0 ? idx : 0);
    setIsOpen(true);
  };

  const closeMenu = ({ refocus = true } = {}) => {
    setIsOpen(false);
    setQuery('');
    if (onSearchChange) onSearchChange('');
    if (refocus) triggerRef.current?.focus();
  };

  const commit = (index) => {
    const option = filteredOptions[index];
    if (!option) return;
    onChange(option.id);
    closeMenu();
  };

  const moveActive = useCallback((direction) => {
    setActiveIndex((prev) => {
      const total = filteredOptions.length;
      if (total === 0) return prev;
      return (prev + direction + total) % total;
    });
  }, [filteredOptions.length]);

  // Reset the active option whenever the result set changes.
  useEffect(() => {
    if (!isOpen) return;
    const idx = filteredOptions.findIndex(opt => opt.id === value);
    setActiveIndex(idx >= 0 ? idx : (filteredOptions.length > 0 ? 0 : -1));
  }, [query, isOpen, filteredOptions, value]);

  // Keep the active option visible as the highlight moves.
  useEffect(() => {
    if (isOpen && activeIndex >= 0) {
      requestAnimationFrame(() => {
        popoverRef.current
          ?.querySelector(`[data-option-index="${activeIndex}"]`)
          ?.scrollIntoView({ block: 'nearest' });
      });
    }
  }, [activeIndex, isOpen]);

  const handleSearchKeyDown = (e) => {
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
        setActiveIndex(filteredOptions.length - 1);
        break;
      case 'Enter':
        e.preventDefault();
        commit(activeIndex);
        break;
      case 'Escape':
        e.preventDefault();
        closeMenu();
        break;
      case 'Tab':
        setIsOpen(false);
        break;
      default:
        break;
    }
  };

  const activeOptionId = activeIndex >= 0 ? `${reactId}-opt-${activeIndex}` : undefined;

  return (
    <div className="relative w-full" ref={wrapperRef}>
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        className={`w-full border rounded-xl px-3.5 py-2.5 text-sm flex justify-between items-center gap-2 transition-colors outline-none ${
          disabled
            ? 'border-hairline opacity-60 cursor-not-allowed bg-surface-muted text-ink-muted'
            : isOpen
              ? 'border-blue-500 bg-surface ring-2 ring-blue-100 cursor-pointer'
              : 'border-hairline bg-surface cursor-pointer hover:border-hairline-strong focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
        }`}
        onClick={() => (isOpen ? closeMenu({ refocus: false }) : openMenu())}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!disabled) (isOpen ? closeMenu({ refocus: false }) : openMenu());
          }
        }}
      >
        <span className={`truncate text-left ${selectedOption ? 'text-ink font-medium' : 'text-ink-muted'}`}>
          {selectedOption ? getDisplayValue(selectedOption) : placeholder}
        </span>
        <ChevronDown className={`w-4 h-4 text-ink-muted shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {/* Dropdown Popover (portal-rendered so it escapes modal/scroll clipping) */}
      {isOpen && coords && createPortal(
        <div
          ref={popoverRef}
          style={{
            position: 'fixed',
            left: coords.left,
            top: coords.top,
            width: coords.width,
            maxHeight: coords.maxHeight,
          }}
          className="z-dropdown bg-surface rounded-xl shadow-popover overflow-hidden animate-in fade-in zoom-in-95 duration-100 flex flex-col"
        >
          <div className="p-2 border-b border-hairline flex items-center bg-surface-subtle shrink-0">
            <Search className="w-4 h-4 text-ink-muted ml-2 shrink-0" aria-hidden="true" />
            <input
              ref={searchRef}
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls={listboxId}
              aria-activedescendant={activeOptionId}
              aria-label={searchPlaceholder}
              className="w-full pl-2 pr-4 py-1.5 bg-transparent border-none text-sm focus:ring-0 outline-none text-ink placeholder:text-ink-subtle"
              placeholder={searchPlaceholder}
              value={query}
              onChange={e => {
                const nextQ = e.target.value;
                setQuery(nextQ);
                if (onSearchChange) onSearchChange(nextQ);
              }}
              onKeyDown={handleSearchKeyDown}
              autoFocus
            />
          </div>

          <div id={listboxId} role="listbox" className="flex-1 min-h-0 max-h-64 overflow-y-auto custom-scrollbar p-1.5">
            {filteredOptions.length === 0 ? (
              <div className="p-6 text-center text-sm text-ink-muted">
                {query.trim()
                  ? <p>No results found for "{query}"</p>
                  : <p>No options available yet.</p>}
              </div>
            ) : (
              filteredOptions.map((option, index) => {
                const isSelected = value === option.id;
                const isActive = index === activeIndex;
                return (
                  <div
                    key={option.id}
                    id={`${reactId}-opt-${index}`}
                    data-option-index={index}
                    role="option"
                    aria-selected={isSelected}
                    className={`flex items-center p-2.5 rounded-lg cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50 text-blue-900'
                        : isActive
                          ? 'bg-surface-muted'
                          : 'hover:bg-surface-subtle'
                    }`}
                    onClick={() => commit(index)}
                    onMouseMove={() => { if (index !== activeIndex) setActiveIndex(index); }}
                  >
                    <div className="flex-1 min-w-0">
                      {renderItem ? renderItem(option, isSelected) : (
                        <span className="text-sm font-medium text-ink">{getDisplayValue(option)}</span>
                      )}
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0 ml-2" aria-hidden="true" />}
                  </div>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
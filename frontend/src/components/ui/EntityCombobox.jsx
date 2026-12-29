import { useState, useRef, useEffect } from 'react';
import { Search, ChevronDown, Check } from 'lucide-react';

/**
 * EntityCombobox
 * 
 * A reusable, searchable combobox to replace native <select> elements
 * for large datasets (like students, staff, etc.).
 * 
 * @param {Array} options - The array of objects to select from
 * @param {String|Number} value - The currently selected option's id/value
 * @param {Function} onChange - Callback when an option is selected: (value) => void
 * @param {Function} getDisplayValue - Function to get the string to show in the closed button: (option) => string
 * @param {Function} filterFn - Function to filter the options based on search query: (options, query) => array
 * @param {Function} renderItem - Function to render the rich UI for an option in the list: (option) => JSX
 * @param {String} placeholder - Text when nothing is selected
 * @param {String} searchPlaceholder - Text for the search input
 * @param {Boolean} disabled - Whether the combobox is disabled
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
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef(null);

  // Close when clicking outside the component
  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Filter options based on the search query
  const filteredOptions = filterFn ? filterFn(options, query) : options;

  // Find the currently selected option object
  const selectedOption = options.find(opt => opt.id === value);

  return (
    <div className="relative w-full" ref={wrapperRef}>
      {/* Trigger Button */}
      <div 
        className={`w-full border border-hairline rounded-xl px-3.5 py-2.5 text-sm bg-surface flex justify-between items-center transition-colors ${
          disabled ? 'opacity-60 cursor-not-allowed bg-surface-subtle' : 'cursor-pointer hover:border-hairline-strong focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
        }`}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!disabled) setIsOpen(!isOpen);
          }
        }}
      >
        <span className={`truncate ${selectedOption ? 'text-ink font-medium' : 'text-ink-muted'}`}>
          {selectedOption ? getDisplayValue(selectedOption) : placeholder}
        </span>
        <ChevronDown className={`w-4 h-4 text-ink-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </div>

      {/* Dropdown Popover */}
      {isOpen && (
        <div className="absolute z-popover w-full mt-1.5 bg-surface rounded-xl shadow-popover overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          <div className="p-2 border-b border-hairline flex items-center bg-surface-subtle">
            <Search className="w-4 h-4 text-ink-muted ml-2 shrink-0" />
            <input 
              type="text" 
              className="w-full pl-2 pr-4 py-1.5 bg-transparent border-none text-sm focus:ring-0 outline-none text-ink placeholder:text-ink-subtle" 
              placeholder={searchPlaceholder}
              value={query}
              onChange={e => {
                const nextQ = e.target.value;
                setQuery(nextQ);
                if (onSearchChange) onSearchChange(nextQ);
              }}
              autoFocus
            />
          </div>
          
          <div className="max-h-64 overflow-y-auto custom-scrollbar p-1.5">
            {filteredOptions.length === 0 ? (
              <div className="p-6 text-center text-sm text-ink-muted">
                {query.trim()
                  ? <p>No results found for "{query}"</p>
                  : <p>No options available yet.</p>}
              </div>
            ) : (
              filteredOptions.map(option => {
                const isSelected = value === option.id;
                return (
                  <div 
                    key={option.id}
                    className={`flex items-center p-2.5 rounded-lg cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50 text-blue-900' : 'hover:bg-surface-subtle'
                    }`}
                    onClick={() => {
                      onChange(option.id);
                      setIsOpen(false);
                      setQuery('');
                      if (onSearchChange) onSearchChange('');
                    }}
                  >
                    <div className="flex-1">
                      {renderItem ? renderItem(option, isSelected) : (
                        <span className="text-sm font-medium text-ink">{getDisplayValue(option)}</span>
                      )}
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0 ml-2" />}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

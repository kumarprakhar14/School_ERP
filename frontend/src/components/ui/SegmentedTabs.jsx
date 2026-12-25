/**
 * Tactile segmented tab switcher for view modes and sub-sections.
 */
export default function SegmentedTabs({ tabs = [], value, onChange, className = '' }) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center gap-1 p-1 rounded-xl bg-surface-muted border border-hairline ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.value === value;
        const Icon = tab.icon;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.value)}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap ${
              isActive
                ? 'bg-surface text-ink shadow-surface'
                : 'text-ink-muted hover:text-ink bg-transparent'
            }`}
          >
            {Icon && <Icon className={`w-4 h-4 ${isActive ? 'text-blue-600' : 'text-ink-muted'}`} />}
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-2xs font-bold tabular-nums ${
                  isActive ? 'bg-blue-50 text-blue-700' : 'bg-surface text-ink-muted'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

import { ChevronDown, ChevronUp } from 'lucide-react';

/**
 * Reusable fold/unfold footer button for bounded, single-API-call lists.
 */
export default function FoldToggle({
  isExpanded,
  onToggle,
  totalCount,
  visibleCount,
  noun = 'items',
  hasMore = false,
  className = '',
}) {
  if (!hasMore && (!totalCount || totalCount <= visibleCount)) return null;

  const hiddenCount = Math.max(0, totalCount - visibleCount);

  return (
    <div className={`pt-3 mt-3 border-t border-hairline flex justify-center ${className}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-blue-700 bg-blue-50/70 hover:bg-blue-50 border border-blue-200/80 transition-colors cursor-pointer"
      >
        {isExpanded ? (
          <>
            <span>Show fewer {noun}</span>
            <ChevronUp className="w-3.5 h-3.5" />
          </>
        ) : hasMore ? (
          <>
            <span>Show all {totalCount}+ {noun}</span>
            {hiddenCount > 0 && (
              <span className="text-blue-600/80 font-medium tabular-nums">(+{hiddenCount} loaded)</span>
            )}
            <ChevronDown className="w-3.5 h-3.5" />
          </>
        ) : (
          <>
            <span>Show all {totalCount} {noun}</span>
            <span className="text-blue-600/80 font-medium tabular-nums">(+{hiddenCount})</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </>
        )}
      </button>
    </div>
  );
}

import InfiniteScroll from 'react-infinite-scroll-component';
import { AlertTriangle } from 'lucide-react';
import EmptyState from './EmptyState';
import Spinner from './Spinner';

/**
 * ResponsiveTable
 *
 * A reusable table component that automatically handles:
 * - Desktop: Standard Table layout
 * - Tablet: Standard Table but with a sticky first column
 * - Mobile: Card-based layout (via renderMobileCard)
 *
 * State handling (mutually exclusive, only when `data` is empty):
 * - `loading` → spinner row ("Loading records...")
 * - `error`   → error EmptyState with an optional `onRetry` ("Try again")
 * - otherwise → empty EmptyState (`emptyMessage` / `emptyTitle` / `emptyAction` / `emptyVariant`)
 *
 * @param {Array} data - Array of records to display.
 * @param {Array} columns - Array of column definitions: { header: String, key?: String, align?: 'left'|'center'|'right', render: Function(item) }
 * @param {Function} renderMobileCard - Function that takes an item and returns JSX for the mobile card view.
 * @param {Function} keyExtractor - Function that takes an item and returns a unique key string/number.
 * @param {String} emptyMessage - Description shown when data is empty.
 * @param {String} emptyTitle - Optional bold heading shown above `emptyMessage`.
 * @param {React.Component} emptyIcon - Icon component to render when data is empty (e.g. from lucide-react).
 * @param {'default'|'first-use'|'cleared'|'error'|'no-results'} emptyVariant - EmptyState tone for the empty (non-error) case.
 * @param {React.ReactNode} emptyAction - Optional CTA node rendered inside the empty state.
 * @param {Boolean} loading - Whether the first page of data is being fetched (shows spinner when data is empty).
 * @param {Boolean} error - Whether the last fetch failed (shows error state instead of empty copy).
 * @param {Function} onRetry - Retry callback rendered as "Try again" in the error state.
 * @param {Boolean} hasMore - Whether there are more items to load via pagination.
 * @param {Function} onLoadMore - Function to call when scrolling to the bottom.
 */
export default function ResponsiveTable({
  data = [],
  columns = [],
  renderMobileCard,
  keyExtractor,
  emptyMessage = 'No records found.',
  emptyTitle,
  emptyIcon: EmptyIcon,
  emptyVariant = 'default',
  emptyAction,
  loading = false,
  error = false,
  onRetry,
  onRowClick,
  hasMore = false,
  onLoadMore = () => {}
}) {
  const renderEmptyContent = () => {
    if (loading) {
      return (
        <div className="flex flex-col items-center gap-3 py-4" aria-busy="true">
          <Spinner className="w-6 h-6 text-blue-600" label="Loading records" />
          <p className="text-sm text-ink-muted">Loading records...</p>
        </div>
      );
    }

    if (error) {
      return (
        <EmptyState
          bare
          variant="error"
          icon={EmptyIcon || AlertTriangle}
          title={emptyTitle || "Couldn't load records"}
          description="We couldn't fetch this data. This is usually temporary — check your connection and try again."
          onRetry={onRetry}
        />
      );
    }

    return (
      <EmptyState
        bare
        variant={emptyVariant}
        icon={EmptyIcon}
        title={emptyTitle}
        description={emptyMessage}
        action={emptyAction}
      />
    );
  };

  return (
    <InfiniteScroll
      dataLength={data.length}
      next={onLoadMore}
      hasMore={hasMore}
      scrollableTarget="app-scroll-container"
      loader={
        <div className="p-4 mt-3 text-center text-xs font-semibold text-ink-muted bg-surface rounded-xl border border-hairline">
          Loading more records...
        </div>
      }
      style={{ overflow: 'visible' }}
    >
      {/* Desktop / Tablet View (Hidden on Mobile) */}
      <div className="hidden md:block bg-surface rounded-2xl border border-hairline overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-table tabular-nums">
            <thead>
              <tr className="bg-surface-subtle border-b border-hairline text-2xs font-bold text-ink-muted uppercase tracking-wider">
                {columns.map((col, idx) => {
                  const isSticky = idx === 0;
                  const alignClass = col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left';
                  const stickyClasses = isSticky ? 'sticky left-0 z-10 bg-surface-subtle' : '';
                  return (
                    <th key={col.key || idx} className={`px-4 py-3.5 ${alignClass} ${stickyClasses}`}>
                      {col.header}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline/70">
              {data.map((item) => (
                <tr 
                  key={keyExtractor(item)} 
                  className={`hover:bg-surface-subtle/80 transition-colors group ${onRowClick ? 'cursor-pointer' : ''}`}
                  onClick={() => onRowClick && onRowClick(item)}
                >
                  {columns.map((col, idx) => {
                    const isSticky = idx === 0;
                    const alignClass = col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left';
                    const stickyClasses = isSticky ? 'sticky left-0 z-10 bg-surface group-hover:bg-surface-subtle transition-colors' : '';
                    
                    return (
                      <td key={col.key || idx} className={`px-4 py-3.5 text-sm text-ink ${alignClass} ${stickyClasses}`}>
                        {col.render(item)}
                      </td>
                    );
                  })}
                </tr>
              ))}
              
              {data.length === 0 && (
                <tr>
                  <td colSpan={columns.length} className="p-12 text-center">
                    {renderEmptyContent()}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile View (Hidden on Desktop/Tablet) */}
      <div className="grid md:hidden grid-cols-1 gap-3.5">
        {data.length > 0 ? (
          data.map((item) => (
            <div 
              key={keyExtractor(item)}
              onClick={() => onRowClick && onRowClick(item)}
              className={onRowClick ? 'cursor-pointer' : ''}
            >
              {renderMobileCard ? renderMobileCard(item) : (
                <div className="bg-surface rounded-2xl border border-hairline p-4 space-y-2.5 tabular-nums">
                  {columns.map((col, idx) => (
                    <div key={col.key || idx} className="flex flex-col sm:flex-row sm:justify-between sm:items-start border-b border-hairline/60 last:border-0 pb-2 last:pb-0">
                      <span className="text-xs text-ink-muted font-medium mb-1 sm:mb-0">{col.header}</span>
                      <div className="text-sm text-ink">{col.render(item)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="bg-surface rounded-2xl border border-hairline p-8 text-center">
            {renderEmptyContent()}
          </div>
        )}
      </div>
    </InfiniteScroll>
  );
}
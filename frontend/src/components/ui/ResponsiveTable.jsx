import InfiniteScroll from 'react-infinite-scroll-component';

/**
 * ResponsiveTable
 * 
 * A reusable table component that automatically handles:
 * - Desktop: Standard Table layout
 * - Tablet: Standard Table but with a sticky first column
 * - Mobile: Card-based layout (via renderMobileCard)
 * 
 * @param {Array} data - Array of records to display.
 * @param {Array} columns - Array of column definitions: { header: String, key?: String, align?: 'left'|'center'|'right', render: Function(item) }
 * @param {Function} renderMobileCard - Function that takes an item and returns JSX for the mobile card view.
 * @param {Function} keyExtractor - Function that takes an item and returns a unique key string/number.
 * @param {String} emptyMessage - Text to show when data is empty.
 * @param {React.Component} emptyIcon - Icon component to render when data is empty (e.g. from lucide-react).
 * @param {Boolean} hasMore - Whether there are more items to load via pagination.
 * @param {Function} onLoadMore - Function to call when scrolling to the bottom.
 */
export default function ResponsiveTable({
  data = [],
  columns = [],
  renderMobileCard,
  keyExtractor,
  emptyMessage = 'No records found.',
  emptyIcon: EmptyIcon,
  onRowClick,
  hasMore = false,
  onLoadMore = () => {}
}) {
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
                    <div className="flex flex-col items-center">
                      {EmptyIcon && (
                        <div className="w-11 h-11 rounded-2xl bg-surface-muted text-ink-muted flex items-center justify-center mb-3">
                          <EmptyIcon className="w-5 h-5" />
                        </div>
                      )}
                      <p className="text-sm font-medium text-ink-muted">{emptyMessage}</p>
                    </div>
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
          <div className="bg-surface rounded-2xl border border-hairline p-8 text-center flex flex-col items-center justify-center">
            {EmptyIcon && (
              <div className="w-11 h-11 rounded-2xl bg-surface-muted text-ink-muted flex items-center justify-center mb-3">
                <EmptyIcon className="w-5 h-5" />
              </div>
            )}
            <p className="text-sm font-medium text-ink-muted">{emptyMessage}</p>
          </div>
        )}
      </div>
    </InfiniteScroll>
  );
}

import { useState, useEffect, useRef } from 'react';
import { CreditCard, Search, Calendar, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import api from '../../lib/api';
import { toast } from 'sonner';
import ResponsiveTable from '../../components/ui/ResponsiveTable';
import Button from '../../components/ui/Button';
import { PanelSpinner } from '../../components/ui/Spinner';
import useDebounce from '../../hooks/useDebounce';

export default function BillingManagement() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const reqIdRef = useRef(0);

  const fetchOrders = async (pageNum = 1, q = debouncedSearch) => {
    const reqId = ++reqIdRef.current;
    if (pageNum === 1) setLoading(true);
    try {
      const params = { page: pageNum, limit: 20 };
      if (q && q.trim()) params.q = q.trim();
      const res = await api.get('/billing/orders', { params });
      if (reqId !== reqIdRef.current) return;
      const { data, pagination } = res.data;
      if (pageNum === 1) {
        setOrders(data || []);
      } else {
        setOrders(prev => [...prev, ...(data || [])]);
      }
      setHasMore(pageNum < (pagination?.totalPages || 1));
      setError(false);
    } catch {
      setError(true);
      toast.error('Failed to load billing orders');
    } finally {
      if (reqId === reqIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchOrders(page, debouncedSearch);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedSearch]);

  const getStatusBadge = (status) => {
    switch(status) {
      case 'PAID': return <span className="inline-flex items-center px-2 py-1 rounded text-xs font-bold bg-green-100 text-green-700 uppercase"><CheckCircle2 className="w-3 h-3 mr-1"/> Paid</span>;
      case 'FAILED': return <span className="inline-flex items-center px-2 py-1 rounded text-xs font-bold bg-red-100 text-red-700 uppercase"><XCircle className="w-3 h-3 mr-1"/> Failed</span>;
      case 'CREATED': return <span className="inline-flex items-center px-2 py-1 rounded text-xs font-bold bg-surface-muted text-ink-secondary uppercase"><Calendar className="w-3 h-3 mr-1"/> Created</span>;
      case 'AWAITING_PAYMENT': return <span className="inline-flex items-center px-2 py-1 rounded text-xs font-bold bg-blue-100 text-blue-700 uppercase"><RefreshCw className="w-3 h-3 mr-1"/> Awaiting</span>;
      case 'CANCELLED': return <span className="inline-flex items-center px-2 py-1 rounded text-xs font-bold bg-surface-muted text-ink-secondary uppercase">Cancelled</span>;
      default: return <span className="inline-flex items-center px-2 py-1 rounded text-xs font-bold bg-surface-muted text-ink-secondary uppercase">{status}</span>;
    }
  };

  const filteredOrders = orders;

  // Server-side search is driven by the debounced value actually sent to the API
  const hasSearch = Boolean(debouncedSearch.trim());

  const clearSearch = () => {
    setSearch('');
    if (page === 1) fetchOrders(1, '');
    else setPage(1);
  };

  if (loading && page === 1) return <PanelSpinner label="Loading billing orders" />;

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 animate-in fade-in zoom-in duration-300 space-y-6">
      
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-2">
        <div>
          <h1 className="text-2xl font-bold text-ink flex items-center"><CreditCard className="w-6 h-6 mr-3 text-blue-600"/> Billing & Payments</h1>
          <p className="text-ink-muted mt-2 max-w-3xl text-sm">Global overview of all payment orders, transactions, and subscription purchases across all schools.</p>
        </div>
        <button onClick={() => { if (page === 1) fetchOrders(1, debouncedSearch); else setPage(1); }} className="bg-surface border border-hairline hover:bg-surface-subtle text-ink-secondary px-4 py-2 rounded-xl flex items-center font-medium transition-colors shadow-surface text-sm">
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </button>
      </div>

      <div className="bg-surface rounded-3xl border border-hairline shadow-card overflow-hidden">
        <div className="p-4 border-b border-hairline flex items-center bg-surface-subtle">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
            <input 
              type="text" 
              placeholder="Search by school or order ID..." 
              value={search}
              onChange={e => { setPage(1); setSearch(e.target.value); }}
              className="w-full pl-9 pr-4 py-2 bg-surface border border-hairline rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <ResponsiveTable
            data={filteredOrders}
            error={error}
            onRetry={() => (page === 1 ? fetchOrders(1, debouncedSearch) : setPage(1))}
            hasMore={hasMore}
            onLoadMore={() => setPage(p => p + 1)}
            keyExtractor={(o) => o.id}
            emptyVariant={hasSearch ? 'no-results' : 'default'}
            emptyTitle={hasSearch ? `No orders match "${debouncedSearch.trim()}"` : undefined}
            emptyMessage={hasSearch
              ? 'Check the school name or order ID and try again.'
              : 'No billing orders found.'}
            emptyIcon={CreditCard}
            emptyAction={hasSearch ? (
              <Button variant="secondary" size="sm" onClick={clearSearch}>
                Clear search
              </Button>
            ) : undefined}
            columns={[
              {
                header: 'School',
                render: (o) => (
                  <div>
                    <div className="font-bold text-ink">{o.school.name}</div>
                    <div className="text-xs text-ink-muted font-mono mt-0.5">{o.school.code}</div>
                  </div>
                )
              },
              {
                header: 'Order ID',
                render: (o) => (
                  <div>
                    <div className="font-mono text-xs text-ink-secondary truncate max-w-id-cell" title={o.id}>{o.id}</div>
                    {o.provider && <div className="text-2xs uppercase bg-surface-muted text-ink-muted px-1.5 py-0.5 rounded inline-block mt-1">{o.provider}</div>}
                  </div>
                )
              },
              {
                header: 'Amount',
                render: (o) => (
                  <div>
                    <div className="font-bold text-ink">{o.currency} {parseFloat(o.amount).toFixed(2)}</div>
                    <div className="text-xs text-ink-muted">{o.planPricing?.plan?.name || 'Unknown Plan'}</div>
                  </div>
                )
              },
              {
                header: 'Purpose',
                render: (o) => (
                  <span className="text-xs font-medium text-ink-secondary bg-surface-muted px-2 py-1 rounded">{o.purpose.replace(/_/g, ' ')}</span>
                )
              },
              {
                header: 'Status',
                render: (o) => getStatusBadge(o.status)
              },
              {
                header: 'Created At',
                render: (o) => (
                  <span className="text-ink-muted text-xs">{new Date(o.createdAt).toLocaleString()}</span>
                )
              }
            ]}
          />
        </div>
      </div>
    </div>
  );
}

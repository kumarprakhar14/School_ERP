import { useState, useEffect } from 'react';
import { CheckCircle, XCircle, Search, FileText, Image as ImageIcon, ExternalLink } from 'lucide-react';
import api from '../lib/api';
import { toast } from 'sonner';
import ResponsiveTable from './ui/ResponsiveTable';
import ConfirmDialog from './ui/ConfirmDialog';
import Button from './ui/Button';
import { TableSkeleton } from './ui/Skeleton';

export default function PaymentVerification() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  
  const [verifyConfirm, setVerifyConfirm] = useState({ isOpen: false, payment: null, action: null });

  const fetchPendingPayments = async (pageNum = 1) => {
    if (pageNum === 1) setLoading(true);
    try {
      const res = await api.get(`/fees/upi/pending?page=${pageNum}&limit=20`);
      const { data, pagination } = res.data;
      if (pageNum === 1) {
        setPayments(data || []);
      } else {
        setPayments(prev => [...prev, ...(data || [])]);
      }
      setHasMore(pageNum < (pagination?.totalPages || 1));
      setError(false);
    } catch (error) {
      console.error(error);
      setError(true);
      toast.error('Failed to load pending payments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPendingPayments(page);
  }, [page]);

  const handleVerify = async () => {
    try {
      const { payment, action } = verifyConfirm;
      await api.post(`/fees/upi/${payment.id}/verify`, { action });
      toast.success(`Payment ${action === 'approve' ? 'approved' : 'rejected'} successfully`);
      setVerifyConfirm({ isOpen: false, payment: null, action: null });
      if (page === 1) fetchPendingPayments(1);
      else setPage(1);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to verify payment');
    }
  };

  const filteredPayments = payments.filter(p => {
    const q = search.toLowerCase();
    return (
      p.invoice?.student?.name?.toLowerCase().includes(q) ||
      p.invoice?.student?.erpId?.toLowerCase().includes(q) ||
      p.utr?.toLowerCase().includes(q)
    );
  });

  const hasSearch = Boolean(search.trim());

  const clearSearch = () => {
    setSearch('');
    if (page === 1) fetchPendingPayments(1);
    else setPage(1);
  };

  if (loading && page === 1) {
    return <TableSkeleton rows={5} columns={6} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 bg-surface p-3.5 rounded-2xl border border-hairline justify-between items-center">
        <div className="relative w-full max-w-sm">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input 
            type="text" 
            placeholder="Search student, ERP ID, or UTR..." 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-colors"
          />
        </div>
        <div className="text-xs font-semibold text-ink-muted tabular-nums">
          {hasSearch ? `${filteredPayments.length} of ${payments.length} pending` : `${payments.length} pending`}
        </div>
      </div>

      <ResponsiveTable
        data={filteredPayments}
        hasMore={hasMore}
        onLoadMore={() => setPage(p => p + 1)}
        keyExtractor={(payment) => payment.id}
        emptyVariant={hasSearch ? 'no-results' : 'cleared'}
        emptyTitle={hasSearch ? `No pending payments match "${search.trim()}"` : "You're all caught up"}
        emptyMessage={hasSearch
          ? 'Search only covers payments loaded so far — scroll to load more, or clear the search.'
          : 'No UPI payments are awaiting verification right now.'}
        emptyIcon={FileText}
        emptyAction={hasSearch ? (
          <Button variant="secondary" size="sm" onClick={clearSearch}>
            Clear search
          </Button>
        ) : undefined}
        error={error}
        onRetry={() => fetchPendingPayments(page)}
        columns={[
          {
            header: 'Student & Invoice',
            render: (p) => (
              <div>
                <p className="font-semibold text-ink">{p.invoice?.student?.name}</p>
                <div className="flex gap-2 items-center text-xs text-ink-muted font-mono mt-0.5">
                  <span>{p.invoice?.student?.erpId}</span>
                  <span className="bg-surface-muted px-1.5 py-0.5 rounded border border-hairline">{p.invoice?.invoiceNumber}</span>
                </div>
              </div>
            )
          },
          {
            header: 'Amount',
            render: (p) => <span className="font-mono font-bold text-emerald-700 tabular-nums">₹{(p.amount / 100).toFixed(2)}</span>
          },
          {
            header: 'UTR No.',
            render: (p) => <span className="font-mono text-xs text-ink-secondary bg-surface-subtle px-2 py-1 rounded-lg border border-hairline">{p.utr}</span>
          },
          {
            header: 'Screenshot',
            render: (p) => p.screenshotUrl ? (
              <a href={p.screenshotUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-blue-700 hover:underline text-xs font-semibold">
                <ImageIcon className="w-4 h-4 mr-1" /> View
              </a>
            ) : <span className="text-ink-subtle text-xs">None</span>
          },
          { header: 'Submitted At', render: (p) => <span className="text-xs text-ink-muted tabular-nums">{new Date(p.createdAt).toLocaleString()}</span> },
          {
            header: 'Actions',
            align: 'right',
            render: (p) => (
              <div className="flex justify-end gap-2">
                <button 
                  onClick={() => setVerifyConfirm({ isOpen: true, payment: p, action: 'approve' })}
                  className="inline-flex items-center px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  <CheckCircle className="w-3.5 h-3.5 mr-1" /> Approve
                </button>
                <button 
                  onClick={() => setVerifyConfirm({ isOpen: true, payment: p, action: 'reject' })}
                  className="inline-flex items-center px-3 py-1.5 bg-red-50 text-red-800 border border-red-200 hover:bg-red-100 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                </button>
              </div>
            )
          }
        ]}
        renderMobileCard={(p) => (
          <div className="bg-surface rounded-2xl border border-hairline p-4 space-y-3">
            <div className="flex justify-between items-start border-b border-hairline pb-3">
              <div>
                <h3 className="font-semibold text-ink">{p.invoice?.student?.name}</h3>
                <p className="text-xs text-ink-muted font-mono">ID: {p.invoice?.student?.erpId}</p>
              </div>
              <span className="font-mono font-bold text-base text-emerald-700 tabular-nums">₹{(p.amount / 100).toFixed(2)}</span>
            </div>
            
            <div className="grid grid-cols-2 gap-2 text-sm bg-surface-subtle p-3 rounded-xl border border-hairline">
              <div className="col-span-2">
                <span className="text-ink-muted text-xs block">Invoice</span>
                <span className="font-mono text-ink-secondary text-xs">{p.invoice?.invoiceNumber}</span>
              </div>
              <div className="col-span-2">
                <span className="text-ink-muted text-xs block">UTR Number</span>
                <span className="font-mono text-ink bg-surface px-2 py-1 rounded-lg border border-hairline inline-block mt-1 text-xs">{p.utr}</span>
              </div>
              <div className="col-span-2 mt-1">
                <span className="text-ink-muted text-xs block mb-1">Screenshot</span>
                {p.screenshotUrl ? (
                  <a href={p.screenshotUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors">
                    <ExternalLink className="w-3 h-3 mr-1" /> Open Image
                  </a>
                ) : <span className="text-ink-subtle text-xs">Not provided</span>}
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button 
                onClick={() => setVerifyConfirm({ isOpen: true, payment: p, action: 'reject' })}
                className="flex-1 flex justify-center items-center px-3 py-2 bg-red-50 text-red-800 border border-red-200 hover:bg-red-100 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
              >
                <XCircle className="w-4 h-4 mr-1.5" /> Reject
              </button>
              <button 
                onClick={() => setVerifyConfirm({ isOpen: true, payment: p, action: 'approve' })}
                className="flex-1 flex justify-center items-center px-3 py-2 bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
              >
                <CheckCircle className="w-4 h-4 mr-1.5" /> Approve
              </button>
            </div>
          </div>
        )}
      />

      <ConfirmDialog 
        isOpen={verifyConfirm.isOpen}
        title={`${verifyConfirm.action === 'approve' ? 'Approve' : 'Reject'} Payment`}
        message={`Are you sure you want to ${verifyConfirm.action} this payment of ₹${((verifyConfirm.payment?.amount || 0) / 100).toFixed(2)} from ${verifyConfirm.payment?.invoice?.student?.name}?`}
        confirmText={`Yes, ${verifyConfirm.action}`}
        onConfirm={handleVerify}
        onCancel={() => setVerifyConfirm({ isOpen: false, payment: null, action: null })}
      />
    </div>
  );
}

import { useState, useEffect } from 'react';
import { CreditCard, PlayCircle, CheckCircle2, XCircle, AlertCircle, RefreshCw } from 'lucide-react';
import api from '../../../lib/api';
import { toast } from 'sonner';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import ResponsiveTable from '../../../components/ui/ResponsiveTable';
import { PanelSpinner } from '../../../components/ui/Spinner';
import Select from '../../../components/ui/Select';

export default function SchoolBillingTab({ schoolId, onBillingUpdated }) {
  const [orders, setOrders] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [simulateModal, setSimulateModal] = useState({ isOpen: false, orderId: null });
  const [createModalOpen, setCreateModalOpen] = useState(false);
  
  const [formData, setFormData] = useState({
    planPricingId: '',
    purpose: 'SUBSCRIPTION_PURCHASE'
  });

  const fetchData = async (pageNum = 1) => {
    if (pageNum === 1) setLoading(true);
    try {
      const [ordersRes, plansRes] = await Promise.all([
        api.get(`/billing/orders/school/${schoolId}?page=${pageNum}&limit=10`),
        api.get('/plans')
      ]);
      const { data, pagination } = ordersRes.data;
      if (pageNum === 1) {
        setOrders(data || []);
      } else {
        setOrders(prev => [...prev, ...(data || [])]);
      }
      setHasMore(pageNum < (pagination?.totalPages || 1));
      if (pageNum === 1) setPlans(plansRes.data);
      setError(false);
    } catch {
      setError(true);
      toast.error('Failed to load billing data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (schoolId) fetchData(page);
  }, [schoolId, page]);

  const refreshData = () => {
    setPage(1);
    fetchData(1);
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    // Native `required` no longer applies to themed Select controls.
    if (!formData.planPricingId) {
      toast.error('Choose a plan and pricing to bill.');
      return;
    }
    try {
      await api.post('/billing/orders', { schoolId, ...formData });
      toast.success('Payment order created successfully');
      setCreateModalOpen(false);
      refreshData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to create order');
    }
  };

  const handleSimulatePayment = async (result) => {
    try {
      await api.post(`/billing/orders/${simulateModal.orderId}/simulate`, { result });
      toast.success(`Payment simulation ${result.toLowerCase()} recorded`);
      setSimulateModal({ isOpen: false, orderId: null });
      refreshData();
      if (onBillingUpdated) onBillingUpdated();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to simulate payment');
    }
  };

  const getStatusBadge = (status) => {
    switch(status) {
      case 'PAID': return <span className="inline-flex items-center px-2 py-1 rounded text-xs font-bold bg-green-100 text-green-700 uppercase"><CheckCircle2 className="w-3 h-3 mr-1"/> Paid</span>;
      case 'FAILED': return <span className="inline-flex items-center px-2 py-1 rounded text-xs font-bold bg-red-100 text-red-700 uppercase"><XCircle className="w-3 h-3 mr-1"/> Failed</span>;
      case 'AWAITING_PAYMENT': return <span className="inline-flex items-center px-2 py-1 rounded text-xs font-bold bg-blue-100 text-blue-700 uppercase"><RefreshCw className="w-3 h-3 mr-1"/> Awaiting</span>;
      default: return <span className="inline-flex items-center px-2 py-1 rounded text-xs font-bold bg-surface-muted text-ink-secondary uppercase">{status}</span>;
    }
  };

  if (loading && page === 1) return <PanelSpinner label="Loading billing data" />;

  return (
    <div className="space-y-6">
      
      <div className="bg-surface rounded-3xl border border-hairline shadow-card overflow-hidden">
        <div className="p-6 sm:p-8 flex justify-between items-center border-b border-hairline bg-surface-subtle">
          <div>
            <h2 className="text-xl font-bold text-ink flex items-center"><CreditCard className="w-5 h-5 mr-2 text-blue-600"/> Payment Orders</h2>
            <p className="text-sm text-ink-muted mt-1">Lifecycle of purchase intent for this school.</p>
          </div>
          <button 
            onClick={() => setCreateModalOpen(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl flex items-center font-medium transition-colors shadow-surface text-sm"
          >
            Create Test Order
          </button>
        </div>
        
        <div className="overflow-x-auto">
          <ResponsiveTable
            data={orders}
            loading={loading && page > 1}
            error={error}
            onRetry={() => (page === 1 ? fetchData(1) : setPage(1))}
            hasMore={hasMore}
            onLoadMore={() => setPage(p => p + 1)}
            keyExtractor={(o) => o.id}
            emptyMessage="No payment orders found for this school."
            emptyIcon={CreditCard}
            columns={[
              {
                header: 'Order ID / Provider',
                render: (o) => (
                  <div>
                    <div className="font-mono text-xs font-bold text-ink truncate max-w-id-cell" title={o.id}>{o.id}</div>
                    <div className="text-xs text-ink-muted mt-1 uppercase">{o.provider || 'None'}</div>
                  </div>
                )
              },
              {
                header: 'Amount',
                render: (o) => (
                  <div>
                    <div className="font-bold text-ink">{o.currency} {parseFloat(o.amount).toFixed(2)}</div>
                    <div className="text-xs text-ink-muted">{o.planPricing?.plan?.name || '-'}</div>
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
                header: 'Actions',
                align: 'right',
                render: (o) => (
                  o.status === 'AWAITING_PAYMENT' && (
                    <button 
                      onClick={() => setSimulateModal({ isOpen: true, orderId: o.id })}
                      className="inline-flex items-center text-xs font-medium bg-blue-50 text-blue-700 px-3 py-1.5 rounded-lg hover:bg-blue-100 transition-colors"
                    >
                      <PlayCircle className="w-4 h-4 mr-1.5" /> Simulate
                    </button>
                  )
                )
              }
            ]}
          />
        </div>
      </div>

      {/* Create Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-modal flex items-center justify-center bg-ink/50 backdrop-blur-sm p-4">
          <div className="bg-surface rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-hairline bg-surface-subtle flex justify-between">
              <h2 className="font-bold text-ink">Create Payment Order</h2>
              <button onClick={() => setCreateModalOpen(false)} className="text-ink-subtle hover:text-ink-secondary">✕</button>
            </div>
            <form onSubmit={handleCreateOrder} className="p-6 space-y-4">
              
              <div className="bg-blue-50 border border-blue-200 text-blue-800 p-3 rounded-lg flex items-start text-sm mb-4">
                <AlertCircle className="w-5 h-5 mr-2 shrink-0 mt-0.5" />
                <p>This generates a dummy intent and moves the order to <strong>AWAITING_PAYMENT</strong>. You can simulate the webhook in the next step.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-secondary mb-1">Select Plan & Pricing</label>
                <Select
                  value={formData.planPricingId}
                  onChange={val => setFormData({...formData, planPricingId: val})}
                  placeholder="-- Choose Plan --"
                  options={plans.flatMap(p => (p.pricing || []).map(pr => ({
                    value: pr.id,
                    label: `${p.name} - ${pr.interval} (${pr.currency} ${pr.price})`,
                  })))}
                  ariaLabel="Select Plan & Pricing"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-secondary mb-1">Purpose</label>
                <Select
                  value={formData.purpose}
                  onChange={val => setFormData({...formData, purpose: val})}
                  options={[
                    { value: 'SUBSCRIPTION_PURCHASE', label: 'Initial Purchase' },
                    { value: 'SUBSCRIPTION_RENEWAL', label: 'Renewal' },
                    { value: 'SUBSCRIPTION_UPGRADE', label: 'Upgrade' },
                  ]}
                  ariaLabel="Purpose"
                />
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t border-hairline">
                <button type="button" onClick={() => setCreateModalOpen(false)} className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface-subtle rounded-xl hover:bg-surface-muted">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700">Create Order</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Simulate Modal */}
      {simulateModal.isOpen && (
        <ConfirmDialog
          isOpen={true}
          title="Simulate Payment Webhook"
          message="Simulate the payment gateway's callback. A SUCCESS simulation will immediately generate a PaymentTransaction and assign the subscription."
          onConfirm={() => handleSimulatePayment('SUCCESS')}
          onCancel={() => setSimulateModal({ isOpen: false, orderId: null })}
          confirmText="Simulate SUCCESS"
          cancelText="Cancel"
          isDestructive={false}
        />
      )}
    </div>
  );
}

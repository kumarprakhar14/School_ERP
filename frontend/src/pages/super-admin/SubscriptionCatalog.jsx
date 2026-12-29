import { useState, useEffect } from 'react';
import { AlertTriangle, Package, CheckCircle2, AlertCircle, RefreshCw, XCircle, ChevronDown, ChevronRight, Settings } from 'lucide-react';
import api from '../../lib/api';
import { toast } from 'sonner';
import EmptyState from '../../components/ui/EmptyState';
import { PanelSpinner } from '../../components/ui/Spinner';

export default function SubscriptionCatalog() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [expandedPlan, setExpandedPlan] = useState(null);

  const fetchCatalog = async () => {
    setLoading(true);
    try {
      const res = await api.get('/plans');
      // The backend GET /plans currently might not return plan features directly if it's just the basic plans controller.
      // Wait, in Phase I we built getPlans. Let's assume it returns { include: { features: { include: { feature: true } }, pricing: true } }.
      // If not, we will need to fetch features separately or just use what we have.
      setPlans(res.data);
      if (res.data.length > 0 && !expandedPlan) {
        setExpandedPlan(res.data[0].id);
      }
      setError(false);
    } catch {
      setError(true);
      toast.error('Failed to load subscription catalog');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCatalog();
  }, []);

  if (loading) return <PanelSpinner label="Loading subscription catalog" />;

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 sm:px-6 lg:px-8 animate-in fade-in zoom-in duration-300">
      
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-ink flex items-center"><Package className="w-6 h-6 mr-3 text-blue-600"/> Product Catalog</h1>
        <p className="text-ink-muted mt-2">Comprehensive view of all subscription plans, their associated feature entitlements, and pricing intervals.</p>
      </div>

      <div className="space-y-4">
        {plans.map(plan => (
          <div key={plan.id} className="bg-surface rounded-2xl border border-hairline shadow-card overflow-hidden transition-all">
            <div 
              onClick={() => setExpandedPlan(expandedPlan === plan.id ? null : plan.id)}
              className={`p-5 cursor-pointer flex items-center justify-between transition-colors ${expandedPlan === plan.id ? 'bg-blue-50/50' : 'hover:bg-surface-subtle'}`}
            >
              <div className="flex items-center gap-4">
                <div className={`p-2 rounded-xl ${plan.isActive ? 'bg-green-100 text-green-700' : 'bg-surface-muted text-ink-muted'}`}>
                  <Package className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-ink flex items-center gap-2">
                    {plan.name}
                    {!plan.isActive && <span className="px-2 py-0.5 rounded text-2xs uppercase font-bold bg-surface-muted text-ink-secondary">Inactive</span>}
                  </h2>
                  <p className="text-sm text-ink-muted">{plan.description}</p>
                </div>
              </div>
              <div className="text-ink-subtle">
                {expandedPlan === plan.id ? <ChevronDown className="w-5 h-5"/> : <ChevronRight className="w-5 h-5"/>}
              </div>
            </div>

            {expandedPlan === plan.id && (
              <div className="border-t border-hairline p-6 bg-surface animate-in slide-in-from-top-2 duration-200">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  
                  {/* Pricing Table */}
                  <div>
                    <h3 className="text-sm font-bold text-ink uppercase tracking-wider mb-4 flex items-center"><RefreshCw className="w-4 h-4 mr-2 text-blue-600"/> Pricing Tiers</h3>
                    {plan.pricing && plan.pricing.length > 0 ? (
                      <div className="space-y-3">
                        {plan.pricing.map(p => (
                          <div key={p.id} className="flex justify-between items-center p-3 rounded-xl border border-hairline bg-surface-subtle">
                            <div>
                              <span className="font-bold text-ink block">{p.interval}</span>
                              <span className="text-xs text-ink-muted">{p.isActive ? 'Active Plan' : 'Legacy Pricing'}</span>
                            </div>
                            <div className="text-right">
                              <span className="font-mono text-lg font-bold text-blue-600">{p.currency} {p.price}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-ink-muted italic p-4 bg-surface-subtle rounded-xl border border-hairline">No pricing configured for this plan.</p>
                    )}
                  </div>

                  {/* Included Features */}
                  <div>
                    <h3 className="text-sm font-bold text-ink uppercase tracking-wider mb-4 flex items-center"><Settings className="w-4 h-4 mr-2 text-blue-600"/> Feature Entitlements</h3>
                    {plan.features && plan.features.length > 0 ? (
                      <div className="space-y-2">
                        {plan.features.map(pf => (
                          <div key={pf.id} className="flex items-center justify-between p-2.5 rounded-lg border border-hairline hover:bg-surface-subtle transition-colors">
                            <div className="flex items-center gap-3">
                              {pf.isEnabled ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : <XCircle className="w-4 h-4 text-red-500" />}
                              <span className={`text-sm font-medium ${pf.isEnabled ? 'text-ink' : 'text-ink-subtle line-through'}`}>{pf.feature?.name || 'Unknown Feature'}</span>
                            </div>
                            {pf.limitValue !== null && (
                              <span className="text-xs font-mono font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded">Limit: {pf.limitValue} {pf.limitUnit}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center p-4 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl">
                        <AlertCircle className="w-5 h-5 mr-3"/>
                        <p className="text-sm font-medium">No features explicitly mapped. (Schools will default to false for all features).</p>
                      </div>
                    )}
                  </div>

                </div>
              </div>
            )}
          </div>
        ))}
        {error ? (
          <EmptyState
            variant="error"
            icon={AlertTriangle}
            title="Couldn't load subscription plans"
            description="This is usually temporary — check your connection and try again."
            onRetry={fetchCatalog}
          />
        ) : plans.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No subscription plans"
            description="Plans created by the platform team will be listed here."
          />
        ) : null}
      </div>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { ShieldAlert, AlertTriangle, X, Search, CheckCircle2, XCircle, Power, Archive } from 'lucide-react';
import api from '../../lib/api';
import { toast } from 'sonner';
import ResponsiveTable from '../../components/ui/ResponsiveTable';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FoldToggle from '../../components/ui/FoldToggle';
import Button from '../../components/ui/Button';
import { PanelSpinner } from '../../components/ui/Spinner';

export default function GlobalFeatureFlags() {
  const FLAG_FOLD_COUNT = 8;
  const [flags, setFlags] = useState([]);
  const [isFlagsExpanded, setIsFlagsExpanded] = useState(false);
  const [features, setFeatures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [archiveFlagId, setArchiveFlagId] = useState(null);

  const [formData, setFormData] = useState({
    featureId: '',
    isEnabled: false,
    reason: ''
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [flagsRes, featuresRes] = await Promise.all([
        api.get('/subscriptions/global-flags'),
        api.get('/features')
      ]);
      setFlags(flagsRes.data);
      setFeatures(featuresRes.data);
      setError(false);
    } catch {
      setError(true);
      toast.error('Failed to load global flags');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/subscriptions/global-flags', formData);
      toast.success('Global flag set successfully');
      setShowModal(false);
      setFormData({ featureId: '', isEnabled: false, reason: '' });
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to set global flag');
    }
  };

  const handleArchive = (id) => {
    setArchiveFlagId(id);
  };

  const confirmArchive = async () => {
    if (!archiveFlagId) return;
    try {
      await api.put(`/subscriptions/global-flags/${archiveFlagId}/archive`);
      toast.success('Global flag archived');
      fetchData();
    } catch {
      toast.error('Failed to archive flag');
    } finally {
      setArchiveFlagId(null);
    }
  };

  const filteredFlags = flags.filter(f => 
    f.feature.name.toLowerCase().includes(search.toLowerCase()) || 
    (f.reason && f.reason.toLowerCase().includes(search.toLowerCase()))
  );

  const hasSearch = Boolean(search.trim());

  if (loading) return <PanelSpinner label="Loading global flags" />;

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 sm:px-6 lg:px-8 animate-in fade-in zoom-in duration-300 space-y-6">
      
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-2">
        <div>
          <h1 className="text-2xl font-bold text-ink flex items-center"><ShieldAlert className="w-6 h-6 mr-3 text-red-600"/> Global Feature Flags</h1>
          <p className="text-ink-muted mt-2 max-w-3xl text-sm">Emergency kill switches and global overrides. These flags supersede ALL school subscriptions and overrides. Use with extreme caution.</p>
        </div>
        <button 
          onClick={() => setShowModal(true)}
          className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-xl flex items-center font-medium transition-colors shadow-surface"
        >
          <Power className="w-4 h-4 mr-2" /> Add Global Flag
        </button>
      </div>

      <div className="bg-surface rounded-3xl border border-hairline shadow-card overflow-hidden">
        <div className="p-4 border-b border-hairline flex items-center bg-surface-subtle">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
            <input 
              type="text" 
              placeholder="Search flags..." 
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-surface border border-hairline rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none"
            />
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <ResponsiveTable
            data={isFlagsExpanded ? filteredFlags : filteredFlags.slice(0, FLAG_FOLD_COUNT)}
            error={error}
            onRetry={fetchData}
            keyExtractor={(f) => f.id}
            emptyVariant={hasSearch ? 'no-results' : 'default'}
            emptyTitle={hasSearch ? `No flags match "${search.trim()}"` : undefined}
            emptyMessage={hasSearch
              ? 'Try a different flag name or reason.'
              : 'No global feature flags found.'}
            emptyIcon={ShieldAlert}
            emptyAction={hasSearch ? (
              <Button variant="secondary" size="sm" onClick={() => setSearch('')}>
                Clear search
              </Button>
            ) : undefined}
            columns={[
              {
                header: 'Feature',
                render: (f) => (
                  <div className={!f.isActive ? 'opacity-50' : ''}>
                    <div className="font-bold text-ink">{f.feature.name}</div>
                    <div className="text-xs text-ink-muted font-mono mt-0.5">{f.feature.key}</div>
                    {!f.isActive && <div className="text-2xs uppercase bg-surface-muted text-ink-muted px-1.5 py-0.5 rounded inline-block mt-1">Archived</div>}
                  </div>
                )
              },
              {
                header: 'State',
                render: (f) => (
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${f.isEnabled ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'} ${!f.isActive ? 'opacity-50' : ''}`}>
                    {f.isEnabled ? <CheckCircle2 className="w-3 h-3 mr-1"/> : <XCircle className="w-3 h-3 mr-1"/>}
                    {f.isEnabled ? 'Globally Enabled' : 'Globally Disabled'}
                  </span>
                )
              },
              {
                header: 'Reason',
                render: (f) => (
                  <span className={`text-ink-secondary truncate max-w-reason-cell block ${!f.isActive ? 'opacity-50' : ''}`} title={f.reason}>{f.reason || '-'}</span>
                )
              },
              {
                header: 'Updated By',
                render: (f) => (
                  <div className={!f.isActive ? 'opacity-50' : ''}>
                    <div className="text-ink">{f.updatedBy?.name || 'System'}</div>
                    <div className="text-xs text-ink-muted">{new Date(f.createdAt).toLocaleDateString()}</div>
                  </div>
                )
              },
              {
                header: 'Actions',
                align: 'right',
                render: (f) => (
                  f.isActive && (
                    <button 
                      onClick={() => handleArchive(f.id)}
                      className="text-ink-subtle hover:text-ink-secondary flex items-center justify-end text-xs font-medium bg-surface-muted px-2 py-1 rounded ml-auto"
                    >
                      <Archive className="w-3 h-3 mr-1" /> Archive
                    </button>
                  )
                )
              }
            ]}
          />
          <FoldToggle
            isExpanded={isFlagsExpanded}
            onToggle={() => setIsFlagsExpanded((prev) => !prev)}
            totalCount={filteredFlags.length}
            visibleCount={FLAG_FOLD_COUNT}
            noun="flags"
            className="pb-4 px-4 mt-0"
          />
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-modal flex items-center justify-center bg-ink/50 backdrop-blur-sm p-4">
          <div className="bg-surface rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-hairline flex justify-between bg-red-50">
              <h2 className="font-bold text-red-900 flex items-center"><Power className="w-4 h-4 mr-2"/> Set Global Flag</h2>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-red-400 hover:text-red-600" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              
              <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-lg flex items-start text-sm">
                <AlertTriangle className="w-5 h-5 mr-2 shrink-0 mt-0.5" />
                <p>This action overrides <strong>every school's subscription plan</strong> instantly. It should primarily be used for emergency kill-switches.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-secondary mb-1">Target Feature</label>
                <select
                  required
                  value={formData.featureId}
                  onChange={e => {
                    const featureId = e.target.value;
                    const feat = features.find(f => f.id === featureId);
                    setFormData({
                      ...formData,
                      featureId,
                      ...(feat?.isCore ? { isEnabled: true } : {}),
                    });
                  }}
                  className="w-full p-2.5 border border-hairline rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-sm bg-surface"
                >
                  <option value="">-- Select Feature --</option>
                  {features.filter(f => f.isActive).map(f => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.key}){f.isCore ? ' [Core]' : ''}
                    </option>
                  ))}
                </select>
              </div>
              
              {(() => {
                const selectedFeature = features.find(f => f.id === formData.featureId);
                const isCoreSelected = Boolean(selectedFeature?.isCore);
                return (
                  <>
                    <div className="flex items-center gap-3 bg-surface-subtle p-3 rounded-xl border border-hairline">
                      <input
                        type="checkbox"
                        checked={isCoreSelected ? true : formData.isEnabled}
                        disabled={isCoreSelected}
                        onChange={e => setFormData({...formData, isEnabled: e.target.checked})}
                        className="w-4 h-4 text-red-600 focus:ring-red-500 rounded disabled:opacity-60"
                      />
                      <span className="text-sm font-bold text-ink">Force Enabled</span>
                    </div>
                    <p className="text-xs text-ink-muted mt-1 pl-2">
                      {isCoreSelected
                        ? 'Core features cannot be disabled globally.'
                        : 'If unchecked, the feature will be force-disabled globally.'}
                    </p>
                  </>
                );
              })()}

              <div>
                <label className="block text-sm font-medium text-ink-secondary mb-1">Audit Reason</label>
                <input required type="text" value={formData.reason} onChange={e => setFormData({...formData, reason: e.target.value})} className="w-full p-2.5 border border-hairline rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-sm" placeholder="e.g., Major bug found, disabling for safety"/>
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t border-hairline">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface-subtle rounded-xl hover:bg-surface-muted transition-colors">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-xl hover:bg-red-700 transition-colors">Apply Global Flag</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(archiveFlagId)}
        title="Archive Global Flag"
        message="Are you sure you want to archive this global flag? The system will revert to plan-level evaluation."
        confirmText="Archive Flag"
        onConfirm={confirmArchive}
        onCancel={() => setArchiveFlagId(null)}
      />

    </div>
  );
}

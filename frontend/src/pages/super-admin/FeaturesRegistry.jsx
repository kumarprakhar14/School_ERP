import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Shield, X, Filter } from 'lucide-react';
import { featureService } from '../../services/api/subscription';
import { toast } from 'sonner';
import ResponsiveTable from '../../components/ui/ResponsiveTable';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FoldToggle from '../../components/ui/FoldToggle';
import { PanelSpinner } from '../../components/ui/Spinner';

export default function FeaturesRegistry() {
  const FEATURE_FOLD_COUNT = 8;
  const [features, setFeatures] = useState([]);
  const [isFeaturesExpanded, setIsFeaturesExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFeature, setEditingFeature] = useState(null);
  const [filterCategory, setFilterCategory] = useState('All');
  const [deleteId, setDeleteId] = useState(null);

  const [formData, setFormData] = useState({
    key: '',
    name: '',
    category: '',
    description: '',
    icon: '',
    displayOrder: 0,
    isCore: false,
    isActive: true
  });

  const fetchFeatures = async () => {
    try {
      setIsLoading(true);
      const res = await featureService.getFeatures();
      setFeatures(res.data);
      setError(false);
    } catch {
      setError(true);
      toast.error('Failed to load features');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchFeatures();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingFeature) {
        await featureService.updateFeature(editingFeature.id, formData);
        toast.success('Feature updated');
      } else {
        await featureService.createFeature(formData);
        toast.success('Feature created');
      }
      setIsModalOpen(false);
      fetchFeatures();
    } catch (error) {
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Failed to save feature');
    }
  };

  const handleDelete = (id) => {
    setDeleteId(id);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
      await featureService.deleteFeature(deleteId);
      toast.success('Feature deleted');
      fetchFeatures();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to delete feature');
    } finally {
      setDeleteId(null);
    }
  };

  const openModal = (feature = null) => {
    if (feature) {
      setEditingFeature(feature);
      setFormData({
        key: feature.key,
        name: feature.name,
        category: feature.category,
        description: feature.description || '',
        icon: feature.icon || '',
        displayOrder: feature.displayOrder,
        isCore: feature.isCore,
        isActive: feature.isActive
      });
    } else {
      setEditingFeature(null);
      setFormData({ key: '', name: '', category: '', description: '', icon: '', displayOrder: features.length + 1, isCore: false, isActive: true });
    }
    setIsModalOpen(true);
  };

  const categories = ['All', ...new Set(features.map(f => f.category))];
  const filteredFeatures = filterCategory === 'All' ? features : features.filter(f => f.category === filterCategory);

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Features Registry</h1>
          <p className="text-ink-muted text-sm mt-1">Manage the master list of sellable modules and add-ons</p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-48">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-subtle" />
            <select 
              value={filterCategory} 
              onChange={e => setFilterCategory(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-surface border border-hairline rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none"
            >
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <button
            onClick={() => openModal()}
            className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-surface font-medium shrink-0"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Feature
          </button>
        </div>
      </div>

      {isLoading ? (
        <PanelSpinner label="Loading features" />
      ) : (
        <div className="bg-surface border border-hairline rounded-xl shadow-card overflow-hidden">
          <ResponsiveTable
            data={isFeaturesExpanded ? filteredFeatures : filteredFeatures.slice(0, FEATURE_FOLD_COUNT)}
            error={error}
            onRetry={fetchFeatures}
            keyExtractor={(f) => f.id}
            emptyMessage="No features found in this category."
            emptyIcon={Shield}
            columns={[
              {
                header: 'Key / Name',
                render: (f) => (
                  <div className="flex items-start gap-3">
                    <div className="mt-1">
                      {f.isCore ? (
                        <div className="p-1.5 bg-blue-50 text-blue-600 rounded-md" title="Core Infrastructure"><Shield className="w-4 h-4" /></div>
                      ) : (
                        <div className="p-1.5 bg-surface-subtle border border-hairline text-ink-subtle rounded-md"><span className="w-4 h-4 flex items-center justify-center font-mono text-xs">{f.icon || f.name.charAt(0)}</span></div>
                      )}
                    </div>
                    <div>
                      <div className="font-bold text-ink flex items-center gap-2">
                        {f.name}
                        {f.isCore && <span className="text-2xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full uppercase tracking-wider font-bold">Core</span>}
                      </div>
                      <div className="text-ink-muted font-mono text-xs mt-0.5">{f.key}</div>
                      {f.description && <div className="text-ink-subtle text-xs mt-1 truncate max-w-xs">{f.description}</div>}
                    </div>
                  </div>
                )
              },
              {
                header: 'Category',
                render: (f) => (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-surface-muted text-ink-secondary">
                    {f.category}
                  </span>
                )
              },
              {
                header: 'Status',
                render: (f) => (
                  f.isActive ? (
                    <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">Active</span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-surface-subtle text-ink-secondary border border-hairline">Inactive</span>
                  )
                )
              },
              {
                header: 'Actions',
                align: 'right',
                render: (f) => (
                  <div className="flex items-center justify-end gap-2">
                    <button onClick={() => openModal(f)} className="p-1.5 text-ink-subtle hover:text-blue-600 hover:bg-blue-50 rounded transition-colors" title="Edit Feature">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    {!f.isCore && (
                      <button onClick={() => handleDelete(f.id)} className="p-1.5 text-ink-subtle hover:text-red-600 hover:bg-red-50 rounded transition-colors" title="Delete Feature">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )
              }
            ]}
          />
          <FoldToggle
            isExpanded={isFeaturesExpanded}
            onToggle={() => setIsFeaturesExpanded((prev) => !prev)}
            totalCount={filteredFeatures.length}
            visibleCount={FEATURE_FOLD_COUNT}
            noun="features"
            className="pb-4 px-4 mt-0"
          />
        </div>
      )}

      {/* Feature Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-ink/50 backdrop-blur-sm flex items-center justify-center z-modal p-4">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-modal">
            <div className="px-6 py-4 border-b border-hairline flex justify-between items-center bg-surface-subtle shrink-0">
              <h2 className="text-lg font-bold text-ink">{editingFeature ? 'Edit Feature' : 'Create Feature'}</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-ink-subtle hover:text-ink-secondary"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-ink-secondary mb-1">Unique Key <span className="text-red-500">*</span></label>
                  <input required type="text" placeholder="e.g. attendance" value={formData.key} onChange={e => setFormData({...formData, key: e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, '')})} disabled={!!editingFeature} className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none disabled:bg-surface-subtle disabled:text-ink-muted font-mono text-sm" />
                  <p className="text-2xs text-ink-subtle mt-1">Lowercase letters, numbers, hyphens, underscores only. Cannot be changed.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-ink-secondary mb-1">Display Name <span className="text-red-500">*</span></label>
                  <input required type="text" placeholder="e.g. Attendance Management" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-ink-secondary mb-1">Category <span className="text-red-500">*</span></label>
                <input required type="text" list="categories-list" placeholder="e.g. Academic, Administration" value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})} className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                <datalist id="categories-list">
                  {categories.filter(c => c !== 'All').map(c => <option key={c} value={c} />)}
                </datalist>
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-secondary mb-1">Description</label>
                <textarea rows="2" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-ink-secondary mb-1">Icon (optional text/emoji)</label>
                  <input type="text" value={formData.icon} onChange={e => setFormData({...formData, icon: e.target.value})} className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ink-secondary mb-1">Display Order</label>
                  <input type="number" required value={formData.displayOrder} onChange={e => setFormData({...formData, displayOrder: parseInt(e.target.value) || 0})} className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>

              <div className="bg-surface-subtle p-4 rounded-lg border border-hairline space-y-3">
                <label className="flex items-start gap-3 text-sm text-ink-secondary cursor-pointer">
                  <div className="pt-0.5">
                    <input type="checkbox" checked={formData.isCore} onChange={e => setFormData({...formData, isCore: e.target.checked})} className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-semibold text-ink block mb-0.5">Core Infrastructure</span>
                    <span className="text-xs text-ink-muted">Enable this if the feature is mandatory and should never be disabled (e.g. Dashboard, Auth).</span>
                  </div>
                </label>
                
                <hr className="border-hairline" />
                
                <label className="flex items-center gap-3 text-sm text-ink-secondary cursor-pointer">
                  <input type="checkbox" checked={formData.isActive} onChange={e => setFormData({...formData, isActive: e.target.checked})} className="rounded text-green-600 focus:ring-green-500 w-4 h-4" />
                  <span className="font-semibold text-ink">Active (Available for mapping)</span>
                </label>
              </div>

              <div className="pt-4 border-t border-hairline flex justify-end gap-3">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-ink-secondary hover:bg-surface-muted bg-surface border border-hairline rounded-lg font-medium transition-colors">Cancel</button>
                <button type="submit" className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium shadow-surface transition-colors">Save Feature</button>
              </div>

            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteId)}
        title="Delete Feature"
        message="Are you sure you want to delete this feature? This action cannot be undone."
        confirmText="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import { toast } from 'sonner';
import { Plus, Building2, Users, X, ChevronRight, CheckCircle2, XCircle } from 'lucide-react';
import ResponsiveTable from '../../components/ui/ResponsiveTable';
import { PanelSpinner } from '../../components/ui/Spinner';
import { DEFAULT_THEME_COLOR } from '../../styles/pdfTokens';

export default function SchoolsManagement() {
  const navigate = useNavigate();
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  
  // Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    validUntil: '',
    themeColor: DEFAULT_THEME_COLOR,
    description: '',
    adminName: '',
    adminPassword: ''
  });

  const fetchSchools = async (pageNum = 1) => {
    if (pageNum === 1) setLoading(true);
    try {
      const res = await api.get(`/schools?includeArchived=true&page=${pageNum}&limit=20`);
      // Since getSchools uses unwrapped pagination when hasPagination is true
      const { data, pagination } = res.data;
      if (pageNum === 1) {
        setSchools(data || []);
      } else {
        setSchools(prev => [...prev, ...(data || [])]);
      }
      setHasMore(pageNum < (pagination?.totalPages || 1));
      setError(false);
    } catch (error) {
      console.error('Failed to fetch schools', error);
      setError(true);
      toast.error('Failed to load schools');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchools(page);
  }, [page]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const payload = { ...formData };
      if (!payload.adminPassword || !payload.adminPassword.trim()) {
        delete payload.adminPassword;
      }
      await api.post('/schools', payload);
      setShowAddModal(false);
      setFormData({ name: '', code: '', validUntil: '', themeColor: DEFAULT_THEME_COLOR, description: '', adminName: '', adminPassword: '' });
      if (page === 1) fetchSchools(1);
      else setPage(1); // Reset to page 1 which triggers fetch
      toast.success('School created successfully');
    } catch (error) {
      console.error('Failed to create school', error);
      toast.error(error.response?.data?.message || 'Failed to create school');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="animate-in fade-in zoom-in duration-300">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Schools Directory</h1>
          <p className="text-sm text-gray-500 mt-1">Detailed management of all tenant schools</p>
        </div>
        <button 
          onClick={() => setShowAddModal(true)}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-xl shadow-sm hover:bg-blue-700 transition-all font-medium text-sm focus:ring-4 focus:ring-blue-100"
        >
          <Plus className="w-4 h-4 mr-2" /> Add School
        </button>
      </div>

      {loading ? (
        <PanelSpinner label="Loading schools" />
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <ResponsiveTable
            data={schools}
            error={error}
            onRetry={() => (page === 1 ? fetchSchools(1) : setPage(1))}
            hasMore={hasMore}
            onLoadMore={() => setPage(p => p + 1)}
            keyExtractor={(school) => school.id}
            emptyMessage="No schools found. Add a school to get started."
            emptyIcon={Building2}
            onRowClick={(school) => navigate(`/super-admin/schools/${school.id}`)}
            columns={[
              {
                header: 'School Name',
                render: (school) => (
                  <div className="flex items-center">
                    <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mr-3 border border-blue-100 shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 truncate">{school.name}</p>
                      <p className="text-xs text-gray-500 truncate">{school.settings?.description || 'No description'}</p>
                    </div>
                  </div>
                )
              },
              {
                header: 'Code',
                render: (school) => (
                  <span className="font-mono text-sm text-gray-700 bg-gray-100 px-2 py-1 rounded">{school.code}</span>
                )
              },
              {
                header: 'Users',
                render: (school) => (
                  <div className="flex items-center text-gray-600 font-medium text-sm">
                    <Users className="w-4 h-4 mr-1.5 text-blue-500" />
                    <span>{school._count?.users || 0}</span>
                  </div>
                )
              },
              {
                header: 'Status',
                render: (school) => {
                  const isActive = new Date(school.validUntil) > new Date();
                  return (
                    <div className="flex flex-col gap-1 items-start">
                      <div className={`inline-flex items-center px-2.5 py-1 rounded-full text-2xs font-medium border ${
                        isActive 
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-red-50 text-red-700 border-red-200'
                      }`}>
                        {isActive ? <CheckCircle2 className="w-3 h-3 mr-1" /> : <XCircle className="w-3 h-3 mr-1" />}
                        {isActive ? 'Valid Sub' : 'Expired Sub'}
                      </div>
                      
                      {school.isArchived ? (
                        <div className="inline-flex items-center px-2 py-0.5 rounded-md text-2xs font-bold bg-gray-100 text-gray-600 border border-gray-200 uppercase tracking-wider">Archived</div>
                      ) : school.status === 'INACTIVE' ? (
                        <div className="inline-flex items-center px-2 py-0.5 rounded-md text-2xs font-bold bg-red-50 text-red-600 border border-red-100 uppercase tracking-wider">Inactive</div>
                      ) : (
                        <div className="inline-flex items-center px-2 py-0.5 rounded-md text-2xs font-bold bg-green-50 text-green-600 border border-green-100 uppercase tracking-wider">Active</div>
                      )}
                    </div>
                  );
                }
              },
              {
                header: 'Action',
                align: 'right',
                render: () => (
                  <button className="p-1.5 text-gray-400 group-hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )
              }
            ]}
            renderMobileCard={(school) => {
              const isActive = new Date(school.validUntil) > new Date();
              return (
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 space-y-3">
                  <div className="flex justify-between items-start border-b border-gray-50 pb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-gray-900">{school.name}</h3>
                        <p className="text-xs text-gray-500 font-mono">Code: {school.code}</p>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <span className="text-gray-500 text-xs block">Users</span>
                      <div className="flex items-center text-gray-600 font-medium mt-0.5">
                        <Users className="w-3.5 h-3.5 mr-1 text-blue-500" />
                        <span>{school._count?.users || 0}</span>
                      </div>
                    </div>
                    <div>
                      <span className="text-gray-500 text-xs block mb-1">Status</span>
                      <div className="flex flex-col gap-1 items-start">
                        <div className={`inline-flex items-center px-2.5 py-1 rounded-full text-2xs font-medium border ${
                          isActive ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-red-50 text-red-700 border-red-200'
                        }`}>
                          {isActive ? 'Valid Sub' : 'Expired Sub'}
                        </div>
                        {!school.isArchived && school.status === 'ACTIVE' && (
                          <div className="inline-flex items-center px-2 py-0.5 rounded-md text-2xs font-bold bg-green-50 text-green-600 border border-green-100 uppercase tracking-wider">Active</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            }}
          />
        </div>
      )}

      {/* ADD SCHOOL MODAL */}
      {showAddModal && createPortal(
        <div className="fixed inset-0 z-modal flex items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4 sm:p-6">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md flex flex-col max-h-modal overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 shrink-0">
              <h2 className="text-lg font-bold text-gray-900">Add New School</h2>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600 p-1 rounded-md hover:bg-gray-100 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="p-6 space-y-4 overflow-y-auto custom-scrollbar">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">School Name</label>
                <input required type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" placeholder="e.g. Springfield High" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">School Code (Numeric)</label>
                <input required type="number" value={formData.code} onChange={e => setFormData({...formData, code: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" placeholder="e.g. 660" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Valid Until</label>
                <input required type="date" min={new Date().toISOString().split('T')[0]} value={formData.validUntil} onChange={e => setFormData({...formData, validUntil: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Theme Color</label>
                <div className="flex items-center space-x-3">
                  <input type="color" value={formData.themeColor} onChange={e => setFormData({...formData, themeColor: e.target.value})} className="h-10 w-10 rounded border border-gray-200 cursor-pointer p-0" />
                  <span className="text-sm text-gray-500 font-mono">{formData.themeColor}</span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description (Optional)</label>
                <textarea rows={2} value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" placeholder="Short description..." />
              </div>
              
              <div className="pt-4 border-t border-gray-100">
                <h3 className="text-sm font-bold text-gray-900 mb-4">Initial Admin User</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Admin Name</label>
                    <input type="text" value={formData.adminName} onChange={e => setFormData({...formData, adminName: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" placeholder="e.g. John Doe" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                    <input type="password" value={formData.adminPassword} onChange={e => setFormData({...formData, adminPassword: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" placeholder="••••••••" />
                  </div>
                  <p className="text-xs text-gray-500">
                    The admin's login ID (ERP ID) will be automatically generated based on the school code (e.g. {formData.code || 'XXX'}001).
                  </p>
                </div>
              </div>

              <div className="pt-4 flex justify-end space-x-3">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" disabled={isSubmitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-70 flex items-center">
                  {isSubmitting ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin mr-2"></span> : 'Create School'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

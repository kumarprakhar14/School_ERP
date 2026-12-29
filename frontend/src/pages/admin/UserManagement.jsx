import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import { UserPlus, User, X, Star, Search } from 'lucide-react';
import { toast } from 'sonner';
import useAuthStore from '../../store/authStore';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import ResponsiveTable from '../../components/ui/ResponsiveTable';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import { TableSkeleton } from '../../components/ui/Skeleton';

export default function UserManagement() {
  const { user: currentUser } = useAuthStore();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Pagination State
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Debounce search query and reset page together to avoid double-fetch race
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '', password: '', role: 'STUDENT', email: '', phoneNo: '',
    designation: '', sectionId: '', classId: '', teacherSectionIds: []
  });

  const [showPrimaryConfirm, setShowPrimaryConfirm] = useState(false);
  const [selectedAdminForPrimary, setSelectedAdminForPrimary] = useState(null);
  const [lifecycleConfirm, setLifecycleConfirm] = useState(null);

  const amIPrimary = currentUser?.isPrimary;

  const openAddUserModal = () => setShowAddModal(true);

  // True when any search/role-filter control is active (drives the no-results empty state)
  const trimmedSearch = searchQuery.trim();
  const hasUserFilters = Boolean(trimmedSearch) || Boolean(filter);

  const clearUserFilters = () => {
    setSearchQuery('');
    setFilter('');
    setPage(1);
  };

  const resetForm = () => {
    setFormData({ name: '', password: '', role: 'STUDENT', email: '', phoneNo: '', designation: '', sectionId: '', classId: '', teacherSectionIds: [] });
  };

  const fetchClasses = async () => {
    try {
      const res = await api.get('/classes');
      setClasses(res.data);
    } catch (error) {
      console.error('Failed to fetch classes', error);
      toast.error(error.response?.data?.message || 'Failed to load classes');
    }
  };

  const fetchUsers = async (pageNum = 1) => {
    if (pageNum === 1) setLoading(true);
    try {
      const roleParam = filter ? `role=${filter}&` : '';
      const searchParam = debouncedSearch ? `q=${encodeURIComponent(debouncedSearch)}&` : '';
      
      const res = await api.get(`/users?${roleParam}${searchParam}includeArchived=true&page=${pageNum}&limit=20`);
      
      const newData = res.data.data;
      const pagination = res.data.pagination;

      if (pageNum === 1) {
        setUsers(newData);
      } else {
        setUsers(prev => [...prev, ...newData]);
      }
      
      setHasMore(pageNum < pagination.totalPages);
      setError(false);
    } catch (error) {
      console.error('Failed to fetch users', error);
      setError(true);
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers(page);
  }, [page, filter, debouncedSearch]);

  useEffect(() => {
    fetchClasses();
  }, []);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name,
        password: formData.password || undefined,
        role: formData.role,
        email: formData.email || undefined,
        phoneNo: formData.phoneNo || undefined,
        profileData: formData.role === 'ADMIN' ? undefined : {
          designation: formData.designation,
          sectionId: formData.sectionId || undefined,
          assignedSectionIds: formData.teacherSectionIds.length > 0 ? formData.teacherSectionIds : undefined
        }
      };
      const response = await api.post('/users', payload);
      toast.success(`User created! ERP ID is ${response.data.user.erpId}`);
      setShowAddModal(false);
      resetForm();
      setPage(1);
      fetchUsers(1);
    } catch (error) {
      console.error('Failed to create user', error);
      toast.error(error.response?.data?.message || 'Failed to create user');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMakePrimary = async () => {
    setIsSubmitting(true);
    try {
      await api.put(`/users/${selectedAdminForPrimary.id}`, { isPrimary: true });
      toast.success(`${selectedAdminForPrimary.name} is now the primary Admin`);
      
      // Update local storage user if their status changed
      if (currentUser.id === selectedAdminForPrimary.id) {
        useAuthStore.setState({ user: { ...currentUser, isPrimary: true } });
      } else if (amIPrimary) {
        useAuthStore.setState({ user: { ...currentUser, isPrimary: false } });
      }
      
      setPage(1);
      fetchUsers(1);
      setShowPrimaryConfirm(false);
      setSelectedAdminForPrimary(null);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to transfer primary status');
    } finally {
      setIsSubmitting(false);
    }
  };

  const performLifecycleAction = async (userId, action) => {
    try {
      await api.patch(`/users/${userId}/${action}`);
      toast.success(`User ${action}d successfully`);
      
      // Update locally to avoid fetching from top (or refetch if desired)
      setUsers(prev => prev.map(u => {
        if (u.id === userId) {
          if (action === 'disable') return { ...u, isActive: false };
          if (action === 'enable') return { ...u, isActive: true };
          if (action === 'archive') return { ...u, isArchived: true };
          if (action === 'restore') return { ...u, isArchived: false };
        }
        return u;
      }));
    } catch (error) {
      toast.error(error.response?.data?.message || `Failed to ${action} user`);
    }
  };

  const handleLifecycleAction = (e, userObj, action) => {
    e.stopPropagation();
    if (action === 'archive') {
      setLifecycleConfirm({ userId: userObj.id, name: userObj.name, action });
      return;
    }
    performLifecycleAction(userObj.id, action);
  };

  const getRoleColor = (role) => {
    switch (role) {
      case 'ADMIN': return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'TEACHER': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'ACCOUNTS': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'STUDENT': return 'bg-blue-100 text-blue-700 border-blue-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="User Management"
        subtitle="Manage teachers, students, accounts staff, and administrators."
        actions={
          <Button onClick={openAddUserModal}>
            <UserPlus className="w-4 h-4" /> Add User
          </Button>
        }
      />

      <div className="bg-surface rounded-2xl border border-hairline overflow-hidden">
        <div className="p-4 border-b border-hairline flex flex-col xl:flex-row gap-3 bg-surface-subtle justify-between items-start xl:items-center">
          <div className="relative w-full xl:w-72 shrink-0">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input 
              type="text" 
              placeholder="Search user or ERP ID..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-surface border border-hairline rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { val: 'ADMIN', label: 'ADMIN', active: 'bg-purple-50 text-purple-800 border-purple-200' },
              { val: 'TEACHER', label: 'TEACHER', active: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
              { val: 'STUDENT', label: 'STUDENT', active: 'bg-blue-50 text-blue-800 border-blue-200' },
              { val: 'ACCOUNTS', label: 'ACCOUNTS', active: 'bg-amber-50 text-amber-800 border-amber-200' }
            ].map(opt => (
              <button
                key={opt.val}
                onClick={() => {
                  setFilter(filter === opt.val ? '' : opt.val);
                  setPage(1);
                }}
                className={`flex items-center px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  filter === opt.val 
                    ? opt.active
                    : 'bg-surface text-ink-muted border-hairline hover:bg-surface-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        
        {loading && page === 1 ? (
          <div className="p-4">
            <TableSkeleton rows={6} columns={5} />
          </div>
        ) : (
          <ResponsiveTable
            data={users}
            hasMore={hasMore}
            onLoadMore={() => setPage(p => p + 1)}
            keyExtractor={(user) => user.id}
            emptyVariant={hasUserFilters ? 'no-results' : 'first-use'}
            emptyIcon={hasUserFilters ? Search : UserPlus}
            emptyTitle={hasUserFilters
              ? (trimmedSearch && !filter ? `No results for "${trimmedSearch}"` : 'No users match your filters')
              : 'No users yet'}
            emptyMessage={hasUserFilters
              ? 'Try a different search or role filter.'
              : 'Add your first user, or import teachers and students in bulk from the Import page.'}
            emptyAction={hasUserFilters ? (
              <Button variant="secondary" size="sm" onClick={clearUserFilters}>
                Clear search &amp; filters
              </Button>
            ) : (
              <>
                <Button size="sm" onClick={openAddUserModal}>Add User</Button>
                <Button variant="secondary" size="sm" onClick={() => navigate('/admin/import')}>Bulk Import</Button>
              </>
            )}
            error={error}
            onRetry={() => fetchUsers(page)}
            columns={[
              {
                header: 'User',
                render: (user) => (
                  <div className="flex items-center cursor-pointer" onClick={() => navigate(`/admin/users/${user.id}`)}>
                    <div className="h-9 w-9 rounded-full bg-gradient-to-br from-gray-100 to-gray-200 border border-gray-300 flex items-center justify-center text-gray-600 mr-3 shrink-0">
                      <User className="h-4 w-4" />
                    </div>
                    <span className="font-semibold text-gray-900 hover:text-blue-600 transition-colors">{user.name}</span>
                  </div>
                )
              },
              {
                header: 'ERP ID',
                render: (user) => <span className="text-sm text-gray-600 font-mono bg-gray-50/50 rounded-lg inline-block px-2 py-1 border border-gray-100">{user.erpId}</span>
              },
              {
                header: 'Role',
                render: (user) => (
                  <div className="flex flex-col gap-1 items-start">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold border shadow-sm ${getRoleColor(user.role)}`}>
                      {user.role}
                    </span>
                    {user.isArchived ? (
                      <span className="px-2 py-0.5 rounded-full text-2xs font-bold bg-gray-100 text-gray-600 border border-gray-200">Archived</span>
                    ) : !user.isActive ? (
                      <span className="px-2 py-0.5 rounded-full text-2xs font-bold bg-red-50 text-red-600 border border-red-100">Disabled</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-2xs font-bold bg-green-50 text-green-600 border border-green-100">Active</span>
                    )}
                  </div>
                )
              },
              {
                header: 'Details',
                render: (user) => (
                  <span className="text-sm text-gray-500">
                    {user.role === 'TEACHER' && user.teacherProfile?.designation}
                    {user.role === 'STUDENT' && user.studentProfile && 'Student Profile'}
                    {user.role === 'ACCOUNTS' && 'Accounts Staff'}
                    {user.role === 'ADMIN' && 'Administrator'}
                  </span>
                )
              },
              {
                header: 'Actions',
                align: 'right',
                render: (user) => (
                  <div className="flex justify-end gap-2 items-center">
                    {user.role === 'ADMIN' && user.isPrimary ? (
                      <span className="inline-flex items-center px-2 py-1 bg-yellow-100 text-yellow-800 rounded text-xs font-semibold border border-yellow-200">
                        <Star className="w-3 h-3 mr-1 fill-current" />
                        Primary
                      </span>
                    ) : null}
                    {user.role === 'ADMIN' && !user.isPrimary && amIPrimary && (
                      <button
                        onClick={(e) => { e.stopPropagation(); setSelectedAdminForPrimary(user); setShowPrimaryConfirm(true); }}
                        className="text-blue-600 hover:text-blue-900 bg-blue-50 px-2 py-1.5 rounded-lg text-xs font-medium border border-blue-100 transition-colors"
                      >
                        Make Primary
                      </button>
                    )}
                    {!user.isPrimary && (
                      <div className="flex gap-1 ml-2">
                        {user.isArchived ? (
                          <button onClick={(e) => handleLifecycleAction(e, user, 'restore')} className="px-3 py-1.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg text-xs font-medium transition-colors">Restore</button>
                        ) : (
                          <button onClick={(e) => handleLifecycleAction(e, user, 'archive')} className="px-3 py-1.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg text-xs font-medium transition-colors">Archive</button>
                        )}
                        
                        {!user.isArchived && (
                          user.isActive ? (
                            <button onClick={(e) => handleLifecycleAction(e, user, 'disable')} className="px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg text-xs font-medium transition-colors">Disable</button>
                          ) : (
                            <button onClick={(e) => handleLifecycleAction(e, user, 'enable')} className="px-3 py-1.5 bg-green-50 text-green-600 hover:bg-green-100 rounded-lg text-xs font-medium transition-colors">Enable</button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                )
              }
            ]}
            renderMobileCard={(user) => (
              <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 space-y-3 cursor-pointer hover:border-blue-200 transition-colors" onClick={() => navigate(`/admin/users/${user.id}`)}>
                <div className="flex justify-between items-start border-b border-gray-50 pb-3">
                  <div className="flex items-center">
                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-gray-100 to-gray-200 border border-gray-300 flex items-center justify-center text-gray-600 mr-3 shrink-0">
                      <User className="h-5 w-5" />
                    </div>
                    <div className="flex flex-col items-start gap-1">
                      <h3 className="font-bold text-gray-900 leading-none">{user.name}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-2xs font-bold border ${getRoleColor(user.role)}`}>
                        {user.role}
                      </span>
                    </div>
                  </div>
                  <div>
                    {user.isArchived ? (
                      <span className="px-2 py-1 rounded-md text-2xs font-bold bg-gray-100 text-gray-600 border border-gray-200">Archived</span>
                    ) : !user.isActive ? (
                      <span className="px-2 py-1 rounded-md text-2xs font-bold bg-red-50 text-red-600 border border-red-100">Disabled</span>
                    ) : (
                      <span className="px-2 py-1 rounded-md text-2xs font-bold bg-green-50 text-green-600 border border-green-100">Active</span>
                    )}
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-2 text-sm bg-gray-50 p-3 rounded-lg border border-gray-100/50">
                  <div><span className="text-gray-500 text-xs block">ERP ID</span><span className="font-mono text-gray-700 font-medium">{user.erpId}</span></div>
                  <div>
                    <span className="text-gray-500 text-xs block">Details</span>
                    <span className="text-gray-700">
                      {user.role === 'TEACHER' ? (user.teacherProfile?.designation || '-') : 
                       user.role === 'STUDENT' ? 'Student Profile' : 
                       user.role === 'ACCOUNTS' ? 'Accounts Staff' : 
                       user.role === 'ADMIN' ? 'Administrator' : '-'}
                    </span>
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2 border-t border-gray-50 mt-2" onClick={e => e.stopPropagation()}>
                  {user.role === 'ADMIN' && user.isPrimary ? (
                    <span className="inline-flex items-center px-2 py-1.5 bg-yellow-100 text-yellow-800 rounded-lg text-xs font-semibold w-full justify-center border border-yellow-200">
                      <Star className="w-3.5 h-3.5 mr-1 fill-current" />
                      Primary Admin
                    </span>
                  ) : null}
                  
                  {user.role === 'ADMIN' && !user.isPrimary && amIPrimary && (
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelectedAdminForPrimary(user); setShowPrimaryConfirm(true); }}
                      className="flex-1 text-center text-blue-600 hover:bg-blue-50 bg-blue-50/50 px-3 py-1.5 rounded-lg text-xs font-medium border border-blue-100 transition-colors"
                    >
                      Make Primary
                    </button>
                  )}
                  
                  {!user.isPrimary && (
                    <div className="flex gap-2 w-full">
                      {user.isArchived ? (
                        <button onClick={(e) => handleLifecycleAction(e, user, 'restore')} className="flex-1 py-1.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg text-xs font-medium transition-colors">Restore</button>
                      ) : (
                        <button onClick={(e) => handleLifecycleAction(e, user, 'archive')} className="flex-1 py-1.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg text-xs font-medium transition-colors">Archive</button>
                      )}
                      
                      {!user.isArchived && (
                        user.isActive ? (
                          <button onClick={(e) => handleLifecycleAction(e, user, 'disable')} className="flex-1 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg text-xs font-medium transition-colors">Disable</button>
                        ) : (
                          <button onClick={(e) => handleLifecycleAction(e, user, 'enable')} className="flex-1 py-1.5 bg-green-50 text-green-600 hover:bg-green-100 rounded-lg text-xs font-medium transition-colors">Enable</button>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          />
        )}
      </div>

      {/* ADD USER MODAL */}
      {showAddModal && createPortal(
        <div className="fixed inset-0 z-modal flex items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4 sm:p-6">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md flex flex-col max-h-modal overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 shrink-0">
              <h2 className="text-lg font-bold text-gray-900">Add New User</h2>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600 p-1 rounded-md hover:bg-gray-100 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="p-6 space-y-4 overflow-y-auto custom-scrollbar">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                <input required type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="John Doe" />
              </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                  <input type="password" value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="(Default: password123)" />
                </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email (Optional)</label>
                <input type="email" pattern="^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Email address" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone No. (Optional)</label>
                <input type="text" pattern="^\+?[0-9\s()-]{7,20}$" value={formData.phoneNo} onChange={e => setFormData({...formData, phoneNo: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Phone number" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                <select value={formData.role} onChange={e => setFormData({...formData, role: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white">
                  <option value="STUDENT">Student</option>
                  <option value="TEACHER">Teacher</option>
                  <option value="ACCOUNTS">Accounts</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
              
              {formData.role === 'TEACHER' && (
                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100 space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-emerald-800 mb-1">Designation</label>
                    <input type="text" value={formData.designation} onChange={e => setFormData({...formData, designation: e.target.value})} className="w-full border border-emerald-200 rounded-lg p-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none bg-white" placeholder="e.g. Science Teacher" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-emerald-800 mb-2">Assign Sections</label>
                    <div className="w-full border border-emerald-200 rounded-lg p-3 bg-white max-h-48 overflow-y-auto space-y-4 custom-scrollbar">
                      {classes.map(cls => (
                        <div key={cls.id}>
                          <div className="text-2xs font-bold text-gray-500 uppercase tracking-wider mb-2">Class {cls.name}</div>
                          <div className="flex flex-wrap gap-2">
                            {cls.sections?.map(sec => (
                              <label key={sec.id} className={`cursor-pointer flex items-center px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors select-none ${formData.teacherSectionIds.includes(sec.id) ? 'bg-emerald-50 border-emerald-300 text-emerald-700 shadow-sm' : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'}`}>
                                <input
                                  type="checkbox"
                                  className="hidden"
                                  checked={formData.teacherSectionIds.includes(sec.id)}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setFormData({...formData, teacherSectionIds: [...formData.teacherSectionIds, sec.id]});
                                    } else {
                                      setFormData({...formData, teacherSectionIds: formData.teacherSectionIds.filter(id => id !== sec.id)});
                                    }
                                  }}
                                />
                                Section {sec.name}
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                      {classes.length === 0 && <div className="text-xs text-ink-muted italic">No classes available</div>}
                    </div>
                  </div>
                </div>
              )}

              {formData.role === 'STUDENT' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-blue-50 rounded-xl border border-blue-100">
                  <div>
                    <label className="block text-sm font-medium text-blue-800 mb-1">Class</label>
                    <select required={formData.role === 'STUDENT'} value={formData.classId} onChange={e => setFormData({...formData, classId: e.target.value, sectionId: ''})} className="w-full border border-blue-200 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white">
                      <option value="">Select Class...</option>
                      {classes.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blue-800 mb-1">Section</label>
                    <select required={formData.role === 'STUDENT'} value={formData.sectionId} onChange={e => setFormData({...formData, sectionId: e.target.value})} className="w-full border border-blue-200 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white" disabled={!formData.classId}>
                      <option value="">Select Section...</option>
                      {formData.classId && classes.find(c => c.id === formData.classId)?.sections?.map(s => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              
              <div className="pt-4 flex justify-end space-x-3 border-t border-gray-100 mt-6">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" disabled={isSubmitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-70 flex items-center">
                  {isSubmitting ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin mr-2"></span> : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      <ConfirmDialog
        isOpen={showPrimaryConfirm}
        onCancel={() => { setShowPrimaryConfirm(false); setSelectedAdminForPrimary(null); }}
        onConfirm={handleMakePrimary}
        title="Transfer Primary Admin"
        message={`Are you sure you want to make ${selectedAdminForPrimary?.name} the Primary Admin? You will lose primary admin privileges.`}
        confirmText="Confirm Transfer"
        isDestructive={false}
      />

      <ConfirmDialog
        isOpen={Boolean(lifecycleConfirm)}
        onCancel={() => setLifecycleConfirm(null)}
        onConfirm={async () => {
          if (!lifecycleConfirm) return;
          await performLifecycleAction(lifecycleConfirm.userId, lifecycleConfirm.action);
          setLifecycleConfirm(null);
        }}
        title="Archive User"
        message={`Are you sure you want to archive ${lifecycleConfirm?.name || 'this user'}? Archived users will be excluded from active school operations until restored.`}
        confirmText="Archive"
        confirmColor="red"
      />
    </div>
  );
}

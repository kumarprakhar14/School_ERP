import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import { toast } from 'sonner';
import { User, Phone, Mail, Edit2, Camera, Save, School, Shield, Briefcase, BookOpen, Layers, Star, KeyRound, AlertCircle } from 'lucide-react';
import useAuthStore from '../../store/authStore';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Badge from '../../components/ui/Badge';

export default function AdminUserProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const currentUser = useAuthStore(state => state.user);
  const isSelf = currentUser?.id === id;
  
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [classes, setClasses] = useState([]);
  
  // Local state for edits
  const [formData, setFormData] = useState({});
  const [profilePic, setProfilePic] = useState(null);
  const [previewPicUrl, setPreviewPicUrl] = useState(null);
  const [showImageModal, setShowImageModal] = useState(false);

  // Editing state for inline edits
  const [editingField, setEditingField] = useState(null);
  const editInputRef = useRef(null);
  const previewBlobUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (previewBlobUrlRef.current) {
        URL.revokeObjectURL(previewBlobUrlRef.current);
      }
    };
  }, []);

  const fetchClasses = async () => {
    try {
      const res = await api.get('/classes');
      setClasses(res.data);
    } catch (error) {
      console.error('Failed to fetch classes', error);
    }
  };

  const fetchUser = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/users/${id}`);
      setUser(res.data);
      
      // Initialize form data
      const initialData = {
        name: res.data.name || '',
        email: res.data.email || '',
        phoneNo: res.data.phoneNo || '',
        role: res.data.role || '',
      };
      
      if (res.data.role === 'TEACHER' && res.data.teacherProfile) {
        initialData.designation = res.data.teacherProfile.designation || '';
        initialData.teacherSectionIds = res.data.teacherProfile.teacherAssignments?.map(a => a.sectionId) || [];
      } else if (res.data.role === 'STUDENT' && res.data.studentProfile) {
        initialData.classId = res.data.studentProfile.section?.classId || '';
        initialData.sectionId = res.data.studentProfile.sectionId || '';
      }
      
      setFormData(initialData);
      setPreviewPicUrl(res.data.profilePicUrl);
    } catch {
      toast.error('Failed to fetch user details');
      navigate('/admin/users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUser();
    fetchClasses();
  }, [id]);

  useEffect(() => {
    if (editingField && editInputRef.current) {
      editInputRef.current.focus();
    }
  }, [editingField]);

  const handleUpdate = async () => {
    setIsSubmitting(true);
    try {
      const formDataToSend = new FormData();
      formDataToSend.append('name', formData.name);
      formDataToSend.append('erpId', user.erpId);
      formDataToSend.append('role', formData.role);
      
      const profileData = {};
      if (formData.role === 'TEACHER') {
        profileData.designation = formData.designation;
        profileData.assignedSectionIds = formData.teacherSectionIds ?? [];
      } else if (formData.role === 'STUDENT') {
        profileData.sectionId = formData.sectionId || undefined;
      }
      
      formDataToSend.append('profileData', JSON.stringify(profileData));
      
      if (formData.email !== undefined) {
        formDataToSend.append('email', formData.email);
      }
      if (formData.phoneNo !== undefined) {
        formDataToSend.append('phoneNo', formData.phoneNo);
      }
      
      if (profilePic) {
        formDataToSend.append('profilePic', profilePic);
      }

      await api.put(`/users/${id}`, formDataToSend, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      
      toast.success('User updated successfully');
      fetchUser(); // Refresh data to get newly uploaded image url etc.
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update user');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLifecycleAction = async (action) => {
    try {
      await api.patch(`/users/${id}/${action}`);
      toast.success(`User ${action}d successfully`);
      fetchUser();
    } catch (error) {
      toast.error(error.response?.data?.message || `Failed to ${action} user`);
    }
  };

  const isRestrictedAdminTarget =
    !isSelf &&
    currentUser?.role === 'ADMIN' &&
    !currentUser?.isPrimary &&
    user?.role === 'ADMIN';
  const hasSavedEmail = Boolean(user?.email && user.email.trim());

  const handleResetPasswordClick = () => {
    if (isRestrictedAdminTarget) {
      toast.error('Only the primary Admin can reset passwords for other Admin accounts.');
      return;
    }
    if (!hasSavedEmail) {
      toast.warning(
        'No email address is set for this user. Please update their email first and then come back to reset the password.'
      );
      return;
    }
    setShowResetConfirm(true);
  };

  const handleConfirmResetPassword = async () => {
    setIsResettingPassword(true);
    try {
      const res = await api.post(`/users/${id}/reset-password`, {});
      toast.success(
        `${res.data?.message || 'Password reset link sent'} (${res.data?.email || user.email})`
      );
      setShowResetConfirm(false);
    } catch (error) {
      const msg = error.response?.data?.message || 'Failed to send password reset link';
      if (error.response?.data?.code === 'EMAIL_NOT_SET') {
        toast.warning(msg);
      } else {
        toast.error(msg);
      }
      setShowResetConfirm(false);
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleInlineEditSubmit = () => {
    setEditingField(null);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleInlineEditSubmit();
    } else if (e.key === 'Escape') {
      setEditingField(null);
    }
  };

  if (loading || !user) {
    return (
      <div className="flex justify-center p-12">
        <span className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></span>
      </div>
    );
  }

  const renderEditableField = (field, label, value, type = 'text', icon = null) => {
    const isEditing = editingField === field;
    
    return (
      <div className="flex items-center text-gray-700 bg-gray-50 rounded-2xl p-4 border border-gray-100 group transition-all hover:bg-gray-100">
        {icon && <div className="mr-3 text-gray-400">{icon}</div>}
        <div className="flex-1">
          <p className="text-xs text-gray-500 mb-1">{label}</p>
          {isEditing ? (
            <div className="flex items-center">
              {type === 'select' && field === 'role' ? (
                <select 
                  ref={editInputRef}
                  value={formData[field]} 
                  onChange={e => setFormData({...formData, [field]: e.target.value})}
                  onBlur={handleInlineEditSubmit}
                  onKeyDown={handleKeyDown}
                  className="w-full bg-white border border-blue-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="STUDENT">Student</option>
                  <option value="TEACHER">Teacher</option>
                  <option value="ACCOUNTS">Accounts</option>
                  <option value="ADMIN">Admin</option>
                </select>
              ) : (
                <input
                  ref={editInputRef}
                  type={type}
                  value={formData[field]}
                  onChange={e => setFormData({...formData, [field]: e.target.value})}
                  onBlur={handleInlineEditSubmit}
                  onKeyDown={handleKeyDown}
                  className="w-full bg-white border border-blue-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
                  {...(field === 'email'
                    ? { pattern: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$' }
                    : field === 'phoneNo'
                      ? { pattern: '^[+]?[0-9()-]{7,20}$' }
                      : {})}
                />
              )}
            </div>
          ) : (
            <div className="font-medium flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="break-all">{value || 'Not provided'}</span>
                {field === 'email' && user.email && (
                  <Badge tone={user.emailVerifiedAt ? 'success' : 'warning'}>
                    {user.emailVerifiedAt ? 'Verified' : 'Unverified'}
                  </Badge>
                )}
              </div>
              <button 
                onClick={() => setEditingField(field)}
                className="text-blue-500 hover:text-blue-700 p-1 rounded-md hover:bg-blue-50 transition-all shrink-0"
              >
                <Edit2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8 animate-in fade-in zoom-in duration-300">
      <div className="bg-white rounded-3xl shadow-card border border-gray-100 overflow-hidden">
        {/* Header Banner */}
        <div className="h-32 bg-gradient-to-r from-blue-500 to-indigo-600"></div>
        
        <div className="px-8 pb-8 relative">
          {/* Profile Picture */}
          <div className="absolute -top-16 left-8">
            <div className="relative group">
              <div className="w-32 h-32 bg-white rounded-full p-2 shadow-lg">
                <div 
                  className={`w-full h-full bg-gradient-to-tr from-blue-100 to-indigo-100 rounded-full flex items-center justify-center text-blue-600 overflow-hidden ${previewPicUrl ? 'cursor-pointer hover:opacity-90 transition-opacity' : ''}`}
                  onClick={() => previewPicUrl && setShowImageModal(true)}
                >
                  {previewPicUrl ? (
                    <img src={previewPicUrl} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-12 h-12" />
                  )}
                </div>
              </div>
              <label className="absolute bottom-0 right-0 w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white cursor-pointer shadow-md hover:bg-blue-700 transition-colors border-2 border-white z-10">
                <Camera className="w-5 h-5" />
                <input type="file" className="hidden" accept="image/jpeg,image/png,image/webp" onChange={(e) => {
                  if (e.target.files[0]) {
                    if (previewBlobUrlRef.current) {
                      URL.revokeObjectURL(previewBlobUrlRef.current);
                    }
                    const nextUrl = URL.createObjectURL(e.target.files[0]);
                    previewBlobUrlRef.current = nextUrl;
                    setProfilePic(e.target.files[0]);
                    setPreviewPicUrl(nextUrl);
                  }
                }} />
              </label>
            </div>
          </div>

          <div className="flex sm:justify-end pt-20 sm:pt-4 pb-4 sm:pb-8">
            <div className="inline-flex items-center px-3 py-2 bg-blue-50 text-blue-700 rounded-xl border border-blue-200 text-xs sm:text-sm font-medium">
              <Shield className="w-4 h-4 mr-2 flex-shrink-0" />
              <span>Admin Mode: You can edit this user's details inline.</span>
            </div>
          </div>

          {/* User Info */}
          <div className="mt-2 sm:mt-4 max-w-lg">
            {editingField === 'name' ? (
              <input
                ref={editInputRef}
                type="text"
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
                onBlur={handleInlineEditSubmit}
                onKeyDown={handleKeyDown}
                className="text-2xl sm:text-3xl font-bold text-gray-900 bg-white border border-blue-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500 w-full mb-1"
              />
            ) : (
              <div className="flex items-center group flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mr-3">{formData.name}</h1>
                {user.role === 'ADMIN' && user.isPrimary && (
                  <span className="mr-3 inline-flex items-center px-2.5 py-1 bg-yellow-100 text-yellow-800 rounded-lg text-xs font-bold">
                    <Star className="w-3 h-3 mr-1 fill-current" />
                    Primary
                  </span>
                )}
                {user.isArchived ? (
                  <span className="mr-2 px-2.5 py-1 rounded-lg text-xs font-bold bg-gray-100 text-gray-600 border border-gray-200 uppercase tracking-wider">Archived</span>
                ) : !user.isActive ? (
                  <span className="mr-2 px-2.5 py-1 rounded-lg text-xs font-bold bg-red-50 text-red-600 border border-red-100 uppercase tracking-wider">Disabled</span>
                ) : (
                  <span className="mr-2 px-2.5 py-1 rounded-lg text-xs font-bold bg-green-50 text-green-600 border border-green-100 uppercase tracking-wider">Active</span>
                )}
                <button 
                  onClick={() => setEditingField('name')}
                  className="text-blue-500 hover:text-blue-700 p-1 rounded-md hover:bg-blue-50 transition-all"
                >
                  <Edit2 className="w-5 h-5" />
                </button>
              </div>
            )}
            <p className="text-base sm:text-lg text-gray-500 font-medium capitalize mt-1">
              {formData.role.replace('_', ' ')}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-3">Account Details</h3>
                <div className="space-y-3">
                  <div className="flex items-center text-gray-700 bg-gray-50 rounded-2xl p-4 border border-gray-100">
                    <User className="w-5 h-5 mr-3 text-gray-400" />
                    <div>
                      <p className="text-xs text-gray-500">ERP ID (Read-only)</p>
                      <p className="font-medium text-gray-500">{user.erpId}</p>
                    </div>
                  </div>

                  {user.school && (
                    <div className="flex items-center text-gray-700 bg-gray-50 rounded-2xl p-4 border border-gray-100">
                      <School className="w-5 h-5 mr-3 text-gray-400" />
                      <div>
                        <p className="text-xs text-gray-500">School & Code (Read-only)</p>
                        <p className="font-medium text-gray-500">{user.school.name} ({user.school.code})</p>
                      </div>
                    </div>
                  )}

                  {isSelf ? (
                    <div className="flex items-center text-gray-700 bg-gray-50 rounded-2xl p-4 border border-gray-100">
                      <Shield className="w-5 h-5 mr-3 text-gray-400" />
                      <div>
                        <p className="text-xs text-gray-500">Role (Cannot edit own role)</p>
                        <p className="font-medium text-gray-500">{formData.role}</p>
                      </div>
                    </div>
                  ) : (
                    renderEditableField('role', 'Role', formData.role, 'select', <Shield className="w-5 h-5" />)
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-3">Contact & Profile</h3>
                <div className="space-y-3">
                  {renderEditableField('email', 'Email', formData.email, 'email', <Mail className="w-5 h-5" />)}
                  {renderEditableField('phoneNo', 'Phone No.', formData.phoneNo, 'text', <Phone className="w-5 h-5" />)}
                  
                  {formData.role === 'TEACHER' && (
                    <>
                      {renderEditableField('designation', 'Designation', formData.designation, 'text', <Briefcase className="w-5 h-5" />)}
                      
                      {/* Special handling for assigned sections inline edit */}
                      <div className="flex items-start text-gray-700 bg-gray-50 rounded-2xl p-4 border border-gray-100 group transition-all hover:bg-gray-100">
                        <Layers className="w-5 h-5 mr-3 text-gray-400 mt-1" />
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <p className="text-xs text-gray-500 mb-1">Assigned Sections</p>
                            <button 
                              onClick={() => setEditingField(editingField === 'sections' ? null : 'sections')}
                              className="text-blue-500 hover:text-blue-700 p-1 rounded-md hover:bg-blue-50 transition-all"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          </div>
                          
                          {editingField === 'sections' ? (
                            <div className="w-full border border-blue-300 rounded-lg p-3 bg-white max-h-48 overflow-y-auto space-y-4 mt-2 custom-scrollbar">
                              {classes.map(cls => (
                                <div key={cls.id}>
                                  <div className="text-2xs font-bold text-gray-500 uppercase tracking-wider mb-2">Class {cls.name}</div>
                                  <div className="flex flex-wrap gap-2">
                                    {cls.sections?.map(sec => (
                                      <label key={sec.id} className={`cursor-pointer flex items-center px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors select-none ${formData.teacherSectionIds?.includes(sec.id) ? 'bg-blue-50 border-blue-300 text-blue-700 shadow-sm' : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'}`}>
                                        <input
                                          type="checkbox"
                                          className="hidden"
                                          checked={formData.teacherSectionIds?.includes(sec.id) || false}
                                          onChange={(e) => {
                                            const currentIds = formData.teacherSectionIds || [];
                                            if (e.target.checked) {
                                              setFormData({...formData, teacherSectionIds: [...currentIds, sec.id]});
                                            } else {
                                              setFormData({...formData, teacherSectionIds: currentIds.filter(id => id !== sec.id)});
                                            }
                                          }}
                                        />
                                        Section {sec.name}
                                      </label>
                                    ))}
                                  </div>
                                </div>
                              ))}
                              {classes.length === 0 && <div className="text-xs text-gray-400 italic">No classes available</div>}
                            </div>
                          ) : (
                            <div className="font-medium mt-1">
                              {formData.teacherSectionIds?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {formData.teacherSectionIds.map(id => {
                                    // Find section name
                                    let secName = '';
                                    classes.forEach(c => {
                                      const s = c.sections?.find(sec => sec.id === id);
                                      if (s) secName = `${c.name}-${s.name}`;
                                    });
                                    return <span key={id} className="bg-gray-200 text-gray-700 px-2 py-0.5 rounded text-xs">{secName || id}</span>;
                                  })}
                                </div>
                              ) : 'None'}
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )}

                  {formData.role === 'STUDENT' && (
                    <div className="flex items-start text-gray-700 bg-gray-50 rounded-2xl p-4 border border-gray-100 group transition-all hover:bg-gray-100">
                      <BookOpen className="w-5 h-5 mr-3 text-gray-400 mt-1" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <p className="text-xs text-gray-500 mb-1">Class & Section</p>
                          <button 
                            onClick={() => setEditingField(editingField === 'studentClass' ? null : 'studentClass')}
                            className="text-blue-500 hover:text-blue-700 p-1 rounded-md hover:bg-blue-50 transition-all"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        </div>
                        
                        {editingField === 'studentClass' ? (
                          <div className="flex space-x-2 mt-2">
                            <select 
                              value={formData.classId || ''} 
                              onChange={e => setFormData({...formData, classId: e.target.value, sectionId: ''})} 
                              className="w-1/2 border border-blue-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              <option value="">Class</option>
                              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                            <select 
                              value={formData.sectionId || ''} 
                              onChange={e => setFormData({...formData, sectionId: e.target.value})} 
                              className="w-1/2 border border-blue-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
                              disabled={!formData.classId}
                            >
                              <option value="">Section</option>
                              {formData.classId && classes.find(c => c.id === formData.classId)?.sections?.map(s => (
                                <option key={s.id} value={s.id}>{s.name}</option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div className="font-medium mt-1">
                            {formData.classId ? (
                              <span>
                                {classes.find(c => c.id === formData.classId)?.name || 'Unknown'} 
                                {formData.sectionId && ` - ${classes.find(c => c.id === formData.classId)?.sections?.find(s => s.id === formData.sectionId)?.name || 'Unknown'}`}
                              </span>
                            ) : 'Not assigned'}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                </div>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-col sm:flex-row justify-between items-center pt-6 border-t border-gray-100 gap-4">
            <div className="flex space-x-3">
              {!user.isPrimary && (
                <>
                  {user.isArchived ? (
                    <button 
                      onClick={() => handleLifecycleAction('restore')}
                      className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors font-medium border border-gray-200 text-sm"
                    >
                      Restore User
                    </button>
                  ) : (
                    <button 
                      onClick={() => handleLifecycleAction('archive')}
                      className="px-4 py-2 bg-white text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium border border-gray-300 text-sm"
                    >
                      Archive User
                    </button>
                  )}

                  {!user.isArchived && (
                    user.isActive ? (
                      <button 
                        onClick={() => handleLifecycleAction('disable')}
                        className="px-4 py-2 bg-red-50 text-red-600 rounded-xl hover:bg-red-100 transition-colors font-medium border border-red-200 text-sm"
                      >
                        Disable User
                      </button>
                    ) : (
                      <button 
                        onClick={() => handleLifecycleAction('enable')}
                        className="px-4 py-2 bg-green-50 text-green-600 rounded-xl hover:bg-green-100 transition-colors font-medium border border-green-200 text-sm"
                      >
                        Enable User
                      </button>
                    )
                  )}
                </>
              )}
            </div>

            <button 
              onClick={handleUpdate}
              disabled={isSubmitting}
              className="flex items-center px-6 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all font-medium shadow-md hover:shadow-lg disabled:opacity-70"
            >
              {isSubmitting ? (
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin mr-2"></span>
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              Update Profile
            </button>
          </div>

          <div className="mt-8 pt-6 border-t border-hairline">
            <h3 className="text-xs font-bold text-ink-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4" /> Password Reset
            </h3>

            {isRestrictedAdminTarget ? (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                <p className="text-xs text-amber-900">
                  Only the primary Admin can reset passwords for other Admin accounts.
                </p>
              </div>
            ) : (
              <div className="bg-surface-subtle border border-hairline rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="font-semibold text-ink text-sm">Send Password Reset Link</h4>
                  {hasSavedEmail ? (
                    <p className="text-xs text-ink-muted">
                      Sends a secure, single-use reset link (valid for 30 minutes) to{' '}
                      <span className="font-medium text-ink">{user.email}</span>. You do not need to enter a new password.
                    </p>
                  ) : (
                    <p className="text-xs text-amber-800 inline-flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-700 mt-0.5 shrink-0" />
                      <span>
                        No email address is set for this user. Please update and save their email first, then come back to send a reset link.
                      </span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleResetPasswordClick}
                  disabled={isResettingPassword || user.isArchived}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-blue-50 text-blue-800 border border-blue-200 rounded-xl hover:bg-blue-100 transition-colors font-semibold text-sm shrink-0 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
                >
                  <KeyRound className="w-4 h-4" />
                  {isResettingPassword ? 'Sending...' : 'Reset Password'}
                </button>
              </div>
            )}
          </div>

        </div>
      </div>

      <ConfirmDialog
        isOpen={showResetConfirm}
        onCancel={() => setShowResetConfirm(false)}
        onConfirm={handleConfirmResetPassword}
        title="Send Password Reset Link"
        message={`A secure, single-use password reset link will be sent to ${user.email}. The link will expire after 30 minutes.`}
        confirmText="Send Reset Link"
      />

      {showImageModal && previewPicUrl && createPortal(
        <div className="fixed inset-0 z-modal flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm" onClick={() => setShowImageModal(false)}>
          <div className="relative max-w-5xl w-full flex justify-center animate-in zoom-in duration-200">
            <img 
              src={previewPicUrl} 
              alt="Profile Preview" 
              className="max-w-full max-h-image-modal rounded-xl shadow-2xl object-contain" 
              onClick={(e) => e.stopPropagation()} 
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

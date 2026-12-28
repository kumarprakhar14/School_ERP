import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import { toast } from 'sonner';
import { User, Phone, Mail, Edit2, Camera, Save, Shield, Calendar, Activity, Database, Clock, Star, Trash2, KeyRound, AlertCircle } from 'lucide-react';
import useAuthStore from '../../store/authStore';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmailUpdateModal from '../../components/modals/EmailUpdateModal';
import Badge from '../../components/ui/Badge';

export default function SuperAdminProfile() {
  const navigate = useNavigate();
  const { user: authUser } = useAuthStore();
  const id = authUser?.id;
  
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isSendingVerify, setIsSendingVerify] = useState(false);
  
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

  const fetchUser = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/users/${id}`);
      setUser(res.data);
      
      // Initialize form data with all available schema fields (empty string if null/undefined)
      setFormData({
        name: res.data.name || '',
        email: res.data.email || '',
        phoneNo: res.data.phoneNo || '',
        erpId: res.data.erpId || '',
        password: '' // New password field
      });
      setPreviewPicUrl(res.data.profilePicUrl);
    } catch {
      toast.error('Failed to fetch user details');
      navigate('/super-admin/schools');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      fetchUser();
    }
  }, [id]);

  useEffect(() => {
    if (editingField && editInputRef.current) {
      editInputRef.current.focus();
    }
  }, [editingField]);

  const handleUpdate = async () => {
    const trimmedName = formData.name?.trim();
    const trimmedErpId = formData.erpId?.trim();
    if (!trimmedName) {
      toast.error('Name cannot be empty');
      return;
    }
    if (!trimmedErpId) {
      toast.error('ERP ID cannot be empty');
      return;
    }

    setIsSubmitting(true);
    try {
      const formDataToSend = new FormData();
      formDataToSend.append('name', trimmedName);
      formDataToSend.append('erpId', trimmedErpId);
      
      if (formData.password) {
        formDataToSend.append('password', formData.password);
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
      
      toast.success('Super Admin profile updated successfully');
      setFormData(prev => ({...prev, name: trimmedName, erpId: trimmedErpId, password: ''}));
      await Promise.all([fetchUser(), useAuthStore.getState().fetchProfile()]);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update profile');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await api.delete(`/users/${id}`);
      toast.success('Account deleted successfully');
      useAuthStore.getState().logout();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete account');
      setShowDeleteConfirm(false);
    }
  };

  const hasSavedEmail = Boolean(user?.email && user.email.trim());

  const handleResetPasswordClick = () => {
    if (!hasSavedEmail) {
      toast.warning(
        'No email address is set for your account. Please update your email first and then come back to reset your password.'
      );
      return;
    }
    setShowResetConfirm(true);
  };

  const handleConfirmResetPassword = async () => {
    setIsResettingPassword(true);
    try {
      const res = await api.post('/users/me/password-reset', {});
      toast.success(
        `${res.data?.message || 'Password reset link sent'} (${res.data?.email || user.email})`
      );
      setShowResetConfirm(false);
    } catch (error) {
      const data = error.response?.data;
      if (data?.code === 'EMAIL_NOT_SET') {
        toast.warning(data.message);
      } else {
        toast.error(data?.message || 'Failed to send password reset link');
      }
      setShowResetConfirm(false);
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleSendVerificationLink = async () => {
    setIsSendingVerify(true);
    try {
      const res = await api.post('/users/me/email/send-verification', {});
      toast.success(res.data?.message || 'Verification link sent to your email.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to send verification link');
    } finally {
      setIsSendingVerify(false);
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

  const renderEditableField = (field, label, value, type = 'text', icon = null, placeholder = 'Not provided') => {
    const isEditing = editingField === field;
    
    return (
      <div className="flex items-center text-gray-700 bg-gray-50 rounded-2xl p-4 border border-gray-100 group transition-all hover:bg-gray-100">
        {icon && <div className="mr-3 text-gray-400">{icon}</div>}
        <div className="flex-1">
          <p className="text-xs text-gray-500 mb-1">{label}</p>
          {isEditing ? (
            <div className="flex items-center">
              <input
                ref={editInputRef}
                type={type}
                value={formData[field]}
                onChange={e => setFormData({...formData, [field]: e.target.value})}
                onBlur={handleInlineEditSubmit}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                className="w-full bg-white border border-blue-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
                {...(field === 'email'
                  ? { pattern: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$' }
                  : field === 'phoneNo'
                    ? { pattern: '^[+]?[0-9()-]{7,20}$' }
                    : {})}
              />
            </div>
          ) : (
            <div className="font-medium flex items-center justify-between">
              <span>{value || placeholder}</span>
              <button 
                onClick={() => setEditingField(field)}
                className="text-blue-500 hover:text-blue-700 p-1 rounded-md hover:bg-blue-50 transition-all"
              >
                <Edit2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderReadOnlyField = (label, value, icon = null) => (
    <div className="flex items-center text-gray-700 bg-gray-50/50 rounded-2xl p-4 border border-gray-100">
      {icon && <div className="mr-3 text-gray-400">{icon}</div>}
      <div className="flex-1">
        <p className="text-xs text-gray-500 mb-1">{label}</p>
        <p className="font-medium text-gray-500">{value || 'N/A'}</p>
      </div>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8 animate-in fade-in zoom-in duration-300">
      <div className="bg-white rounded-3xl shadow-card border border-gray-100 overflow-hidden">
        {/* Header Banner */}
        <div className="h-32 bg-gradient-to-r from-blue-600 to-purple-700"></div>
        
        <div className="px-8 pb-8 relative">
          {/* Profile Picture */}
          <div className="absolute -top-16 left-8">
            <div className="relative group">
              <div className="w-32 h-32 bg-white rounded-full p-2 shadow-lg">
                <div 
                  className={`w-full h-full bg-gradient-to-tr from-blue-100 to-purple-100 rounded-full flex items-center justify-center text-blue-600 overflow-hidden ${previewPicUrl ? 'cursor-pointer hover:opacity-90 transition-opacity' : ''}`}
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
            <div className="inline-flex items-center px-3 py-2 bg-purple-50 text-purple-700 rounded-xl border border-purple-200 text-xs sm:text-sm font-medium">
              <Shield className="w-4 h-4 mr-2 flex-shrink-0" />
              <span>Super Admin Profile</span>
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
                placeholder="Full Name"
              />
            ) : (
              <div className="flex items-center group">
                <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mr-3">{formData.name || 'Not provided'}</h1>
                <button 
                  onClick={() => setEditingField('name')}
                  className="text-blue-500 hover:text-blue-700 p-1 rounded-md hover:bg-blue-50 transition-all"
                >
                  <Edit2 className="w-5 h-5" />
                </button>
              </div>
            )}
            <div className="flex items-center mt-1">
              <p className="text-base sm:text-lg text-gray-500 font-medium capitalize mr-3">
                Super Administrator
              </p>
              {user.isPrimary && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                  <Star className="w-3 h-3 mr-1 fill-amber-500" /> Primary
                </span>
              )}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-3">Editable Profile Details</h3>
                <div className="space-y-3">
                  <div className="flex items-center text-gray-700 bg-gray-50 rounded-2xl p-4 border border-gray-100 group transition-all hover:bg-gray-100">
                    <div className="mr-3 text-gray-400"><Mail className="w-5 h-5" /></div>
                    <div className="flex-1">
                      <p className="text-xs text-gray-500 mb-1">Email</p>
                      <div className="font-medium flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="break-all">{user.email || 'Email address'}</span>
                          {user.email && (
                            <Badge tone={user.emailVerifiedAt ? 'success' : 'warning'}>
                              {user.emailVerifiedAt ? 'Verified' : 'Unverified'}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {user.email && !user.emailVerifiedAt && (
                            <button
                              type="button"
                              onClick={handleSendVerificationLink}
                              disabled={isSendingVerify}
                              className="text-xs font-semibold text-amber-800 hover:text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md cursor-pointer disabled:opacity-55"
                            >
                              {isSendingVerify ? 'Sending...' : 'Verify'}
                            </button>
                          )}
                          <button
                            onClick={() => setShowEmailModal(true)}
                            className="text-blue-500 hover:text-blue-700 p-1 rounded-md hover:bg-blue-50 transition-all cursor-pointer"
                            title="Update email securely"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  {renderEditableField('phoneNo', 'Phone No.', formData.phoneNo, 'text', <Phone className="w-5 h-5" />, 'Phone number')}
                  {renderEditableField('password', 'New Password', formData.password ? '••••••••' : '', 'password', <Shield className="w-5 h-5" />, 'Leave blank to keep unchanged')}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-3">System Attributes</h3>
                <div className="space-y-3">
                  {renderEditableField('erpId', 'ERP ID', formData.erpId, 'text', <User className="w-5 h-5" />)}
                  {renderReadOnlyField('Role', user.role, <Shield className="w-5 h-5" />)}
                  {renderReadOnlyField('Internal ID', user.id, <Database className="w-5 h-5" />)}
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-3">System Meta (Read-Only)</h3>
                <div className="space-y-3">
                  {renderReadOnlyField('Account Status', user.isActive ? 'Active' : 'Inactive', <Activity className="w-5 h-5" />)}
                  {renderReadOnlyField('Archived', user.isArchived ? 'Yes' : 'No', <Database className="w-5 h-5" />)}
                  {renderReadOnlyField('Created At', new Date(user.createdAt).toLocaleString(), <Calendar className="w-5 h-5" />)}
                  {renderReadOnlyField('Last Updated At', new Date(user.updatedAt).toLocaleString(), <Clock className="w-5 h-5" />)}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-12 flex justify-end items-center pt-6 border-t border-gray-100">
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
              Save Changes
            </button>
          </div>

          <div className="mt-8 pt-6 border-t border-hairline">
            <h3 className="text-xs font-bold text-ink-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4" /> Password Reset
            </h3>
            <div className="bg-surface-subtle rounded-2xl p-5 border border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h4 className="font-semibold text-ink text-sm">Send Password Reset Link</h4>
                {hasSavedEmail ? (
                  <p className="text-xs text-ink-muted">
                    Sends a secure, single-use reset link (valid for 30 minutes) to{' '}
                    <span className="font-medium text-ink">{user.email}</span>.
                  </p>
                ) : (
                  <p className="text-xs text-amber-800 inline-flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-700 mt-0.5 shrink-0" />
                    <span>
                      No email address is set for your account. Please update your email first, then come back to reset your password.
                    </span>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleResetPasswordClick}
                disabled={isResettingPassword}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-blue-50 text-blue-800 border border-blue-200 rounded-xl hover:bg-blue-100 transition-colors font-semibold text-sm shrink-0 cursor-pointer disabled:opacity-55"
              >
                <KeyRound className="w-4 h-4" />
                {isResettingPassword ? 'Sending...' : 'Reset Password'}
              </button>
            </div>
          </div>

          {!user.isPrimary && (
            <div className="mt-8 bg-red-50/50 rounded-2xl border border-red-100 p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 className="text-lg font-bold text-red-900 mb-1">Danger Zone</h3>
                <p className="text-sm text-red-700/80">
                  Permanently delete your Super Admin account. You will be logged out immediately.
                </p>
              </div>
              <button 
                onClick={() => setShowDeleteConfirm(true)}
                className="flex items-center px-4 py-2 bg-red-600 text-white rounded-xl shadow-sm hover:bg-red-700 transition-all font-medium text-sm shrink-0 focus:ring-4 focus:ring-red-100"
              >
                <Trash2 className="w-4 h-4 mr-2" /> Delete Account
              </button>
            </div>
          )}

        </div>
      </div>

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title="Delete Your Account"
        message="WARNING: You are about to permanently delete your own account. This action cannot be undone and you will lose access immediately. Are you absolutely certain you wish to proceed?"
        confirmText="Yes, Delete My Account"
        cancelText="Cancel"
        onConfirm={handleDeleteAccount}
        onCancel={() => setShowDeleteConfirm(false)}
      />

      <EmailUpdateModal
        isOpen={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        currentEmail={user.email}
        emailVerifiedAt={user.emailVerifiedAt}
        onSuccess={async () => {
          await Promise.all([fetchUser(), useAuthStore.getState().fetchProfile()]);
        }}
      />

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

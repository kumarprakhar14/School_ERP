import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';
import api from '../lib/api';
import { toast } from 'sonner';
import { User, Phone, Mail, AlertCircle, School, Shield, Briefcase, BookOpen, Layers, Edit2, Save, Trash2, Camera, Star, KeyRound } from 'lucide-react';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmailUpdateModal from '../components/modals/EmailUpdateModal';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { DashboardSkeleton } from '../components/ui/Skeleton';

export default function Profile() {
  const { user, fetchProfile, logout } = useAuthStore();
  const navigate = useNavigate();

  const isAdmin = user?.role === 'ADMIN';

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isSendingVerify, setIsSendingVerify] = useState(false);
  
  // Local state for edits
  const [formData, setFormData] = useState({});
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

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || '',
        email: user.email || '',
        phoneNo: user.phoneNo || '',
        password: ''
      });
      setPreviewPicUrl(user.profilePicUrl);
    }
  }, [user]);

  useEffect(() => {
    if (editingField && editInputRef.current) {
      editInputRef.current.focus();
    }
  }, [editingField]);

  if (!user) {
    return <DashboardSkeleton />;
  }

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast.error('Image size should be less than 2MB');
        return;
      }
      if (previewBlobUrlRef.current) {
        URL.revokeObjectURL(previewBlobUrlRef.current);
      }
      const nextPreviewUrl = URL.createObjectURL(file);
      previewBlobUrlRef.current = nextPreviewUrl;
      setPreviewPicUrl(nextPreviewUrl);
      
      const formDataToSend = new FormData();
      formDataToSend.append('profilePic', file);
      
      setIsSubmitting(true);
      try {
        await api.put(`/users/${user.id}`, formDataToSend, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        toast.success('Profile picture updated successfully');
        fetchProfile();
      } catch (error) {
        toast.error(error.response?.data?.message || 'Failed to update profile picture');
        setPreviewPicUrl(user.profilePicUrl);
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handleUpdate = async () => {
    setIsSubmitting(true);
    try {
      const payload = {};
      if ((formData.name ?? '') !== (user.name ?? '')) payload.name = formData.name;
      if ((formData.phoneNo ?? '') !== (user.phoneNo ?? '')) payload.phoneNo = formData.phoneNo;
      if (formData.password) payload.password = formData.password;

      if (Object.keys(payload).length === 0) {
        toast.info("No changes to update");
        setIsSubmitting(false);
        return;
      }

      await api.put(`/users/${user.id}`, payload);
      toast.success('Profile updated successfully');
      setFormData({ ...formData, password: '' });
      fetchProfile();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update profile');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInlineEditSubmit = () => {
    setEditingField(null);
  };

  const handleDeleteAccount = async () => {
    try {
      await api.delete(`/users/${user.id}`);
      toast.success('Account deleted successfully');
      setShowDeleteConfirm(false);
      logout();
      navigate('/login');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete account');
      setShowDeleteConfirm(false);
    }
  };

  const hasSavedEmail = Boolean(user.email && user.email.trim());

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

  const renderField = (label, fieldKey, value, icon = null, isEditable = false, type = 'text') => {
    const isEditing = editingField === fieldKey;

    return (
      <div className="flex items-center text-ink bg-surface-subtle rounded-xl p-3.5 border border-hairline group transition-colors">
        {icon && <div className="mr-3 text-ink-muted shrink-0">{icon}</div>}
        <div className="flex-1 min-w-0">
          <p className="text-xs text-ink-muted mb-0.5">{label}</p>
          {isEditing ? (
            <div className="flex items-center">
              <input
                ref={editInputRef}
                type={type}
                name={fieldKey}
                value={formData[fieldKey]}
                onChange={handleInputChange}
                onBlur={handleInlineEditSubmit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleInlineEditSubmit();
                  if (e.key === 'Escape') {
                    setFormData({...formData, [fieldKey]: user[fieldKey] || ''});
                    setEditingField(null);
                  }
                }}
                className="w-full bg-surface border border-blue-400 rounded-lg px-2.5 py-1 text-sm outline-none focus:ring-2 focus:ring-blue-100"
                placeholder={`Enter ${label.toLowerCase()}`}
                autoComplete="off"
                {...(fieldKey === 'email'
                  ? { pattern: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$' }
                  : fieldKey === 'phoneNo'
                    ? { pattern: '^[+]?[0-9()-]{7,20}$' }
                    : {})}
              />
            </div>
          ) : (
            <div className="font-medium text-sm flex items-center justify-between gap-2">
              <div className="min-w-0 flex flex-wrap items-center gap-2">
                <span className={fieldKey === 'erpId' ? 'font-mono' : ''}>
                  {fieldKey === 'password'
                    ? '••••••••'
                    : ((Object.prototype.hasOwnProperty.call(formData, fieldKey) ? formData[fieldKey] : value) || 'Not provided')}
                </span>
                {fieldKey === 'email' && user.email && (
                  <Badge tone={user.emailVerifiedAt ? 'success' : 'warning'}>
                    {user.emailVerifiedAt ? 'Verified' : 'Unverified'}
                  </Badge>
                )}
              </div>
              {fieldKey === 'email' ? (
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
                    className="text-blue-700 hover:text-blue-800 p-1 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                    title="Update email securely"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                isEditable && isAdmin && (
                  <button 
                    onClick={() => setEditingField(fieldKey)}
                    className="text-blue-700 hover:text-blue-800 p-1 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                    title="Edit"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-4xl mx-auto pb-8">
      <div className="bg-surface rounded-2xl border border-hairline overflow-hidden">
        {/* Header Accent */}
        <div className="h-28 bg-blue-600 relative">
          <div className="absolute inset-0 bg-gradient-to-r from-black/5 to-black/20" />
        </div>
        
        <div className="px-6 sm:px-8 pb-8 relative">
          {/* Profile Picture */}
          <div className="absolute -top-14 left-6 sm:left-8">
            <div className="relative group">
              <div className="w-28 h-28 bg-surface rounded-full p-1.5 border border-hairline">
                <div 
                  className={`w-full h-full bg-blue-50 rounded-full flex items-center justify-center text-blue-700 overflow-hidden ${previewPicUrl ? 'cursor-pointer hover:opacity-90 transition-opacity' : ''}`}
                  onClick={() => previewPicUrl && setShowImageModal(true)}
                >
                  {previewPicUrl ? (
                    <img src={previewPicUrl} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-10 h-10" />
                  )}
                </div>
              </div>
              
              {isAdmin && (
                <label className="absolute bottom-0 right-0 p-2 bg-blue-600 text-white rounded-full cursor-pointer hover:bg-blue-700 transition-colors z-10 border-2 border-surface">
                  <Camera className="w-4 h-4" />
                  <input type="file" className="hidden" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} disabled={isSubmitting} />
                </label>
              )}
            </div>
          </div>

          <div className="flex sm:justify-end pt-16 sm:pt-4 pb-3 sm:pb-6">
            {!isAdmin ? (
              <div className="inline-flex items-center px-3 py-2 bg-amber-50 text-amber-900 rounded-xl border border-amber-200 text-xs font-medium">
                <AlertCircle className="w-4 h-4 mr-2 flex-shrink-0 text-amber-700" />
                <span>You can update your email address or request a password reset link below. Contact your school administrator for other profile changes.</span>
              </div>
            ) : (
              user.isPrimary && (
                <Badge tone="warning">
                  <Star className="w-3.5 h-3.5 fill-current" /> Primary Admin
                </Badge>
              )
            )}
          </div>

          {/* User Info */}
          <div className="mt-1">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink">{user.name}</h1>
            <p className="text-sm text-ink-muted font-medium capitalize mt-1">
              {user.role.replace('_', ' ')}
            </p>
          </div>

          <div className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <h3 className="text-xs font-bold text-ink-muted uppercase tracking-wider">Account Details</h3>
              <div className="space-y-3">
                {renderField('ERP ID', 'erpId', user.erpId, <User className="w-4.5 h-4.5" />, false)}
                
                {user.schoolName && (
                  <div className="flex items-center text-ink bg-surface-subtle rounded-xl p-3.5 border border-hairline">
                    <School className="w-4.5 h-4.5 mr-3 text-ink-muted shrink-0" />
                    <div>
                      <p className="text-xs text-ink-muted mb-0.5">School & Code</p>
                      <p className="font-medium text-sm text-ink">{user.schoolName} ({user.schoolCode || 'N/A'})</p>
                    </div>
                  </div>
                )}

                {renderField('Role', 'role', user.role.replace('_', ' '), <Shield className="w-4.5 h-4.5" />, false)}
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-xs font-bold text-ink-muted uppercase tracking-wider">Contact & Profile</h3>
              <div className="space-y-3">
                {renderField('Name', 'name', user.name, <User className="w-4.5 h-4.5" />, true)}
                {renderField('Email', 'email', user.email, <Mail className="w-4.5 h-4.5" />, true, 'email')}
                {renderField('Phone No.', 'phoneNo', user.phoneNo, <Phone className="w-4.5 h-4.5" />, true)}
                {isAdmin && renderField('Password', 'password', null, <Shield className="w-4.5 h-4.5" />, true, 'password')}
                
                {user.role === 'TEACHER' && (
                  <>
                    {renderField('Designation', 'designation', user.teacherProfile?.designation || 'Teacher', <Briefcase className="w-4.5 h-4.5" />, false)}
                    
                    <div className="flex items-start text-ink bg-surface-subtle rounded-xl p-3.5 border border-hairline">
                      <Layers className="w-4.5 h-4.5 mr-3 text-ink-muted mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs text-ink-muted mb-1">Assigned Sections</p>
                        <div className="font-medium">
                          {user.teacherProfile?.teacherAssignments?.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              {user.teacherProfile.teacherAssignments.map(ta => (
                                <span key={ta.id || ta.section?.id} className="bg-surface border border-hairline text-ink-secondary px-2 py-0.5 rounded-md text-xs font-medium">
                                  {ta.section?.class?.name}-{ta.section?.name}
                                </span>
                              ))}
                            </div>
                          ) : <span className="text-sm text-ink-muted">None</span>}
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {user.role === 'STUDENT' && (
                  <div className="flex items-center text-ink bg-surface-subtle rounded-xl p-3.5 border border-hairline">
                    <BookOpen className="w-4.5 h-4.5 mr-3 text-ink-muted shrink-0" />
                    <div>
                      <p className="text-xs text-ink-muted mb-0.5">Class & Section</p>
                      <p className="font-medium text-sm text-ink">
                        {user.studentProfile?.section ? 
                          `${user.studentProfile.section.class?.name || 'Unknown'} - ${user.studentProfile.section.name}` : 
                          'Not assigned'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          
          {isAdmin && (
            <div className="mt-8 flex justify-end items-center pt-5 border-t border-hairline">
              <Button onClick={handleUpdate} loading={isSubmitting} size="lg">
                {!isSubmitting && <Save className="w-4 h-4" />}
                Update Profile
              </Button>
            </div>
          )}

          {/* Self-service Password Reset (all roles) */}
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
              <Button
                variant="soft"
                onClick={handleResetPasswordClick}
                loading={isResettingPassword}
                disabled={isResettingPassword}
              >
                {!isResettingPassword && <KeyRound className="w-4 h-4" />}
                Reset Password
              </Button>
            </div>
          </div>
          
          {isAdmin && !user.isPrimary && (
            <div className="mt-8 pt-6 border-t border-red-200">
              <h3 className="text-xs font-bold text-red-700 uppercase tracking-wider mb-3 flex items-center">
                <AlertCircle className="w-4 h-4 mr-1.5" /> Danger Zone
              </h3>
              <div className="bg-red-50 rounded-2xl p-5 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h4 className="font-semibold text-red-900 text-sm">Delete Account</h4>
                  <p className="text-xs text-red-800/85 mt-1">Permanently delete your admin account and all associated data. This action cannot be undone.</p>
                </div>
                <Button variant="danger" onClick={() => setShowDeleteConfirm(true)}>
                  <Trash2 className="w-4 h-4" />
                  Delete Account
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteAccount}
        title="Delete Account"
        message="Are you absolutely sure you want to permanently delete your admin account? You will be logged out immediately."
        confirmText="Yes, delete my account"
        isDestructive={true}
      />

      <EmailUpdateModal
        isOpen={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        currentEmail={user.email}
        emailVerifiedAt={user.emailVerifiedAt}
        onSuccess={() => fetchProfile()}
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
        <div className="fixed inset-0 z-modal flex items-center justify-center p-4 bg-ink/50 backdrop-blur-[2px]" onClick={() => setShowImageModal(false)}>
          <div className="relative max-w-5xl w-full flex justify-center animate-in zoom-in-95 duration-150">
            <img 
              src={previewPicUrl} 
              alt="Profile Preview" 
              className="max-w-full max-h-image-modal rounded-2xl shadow-popover object-contain" 
              onClick={(e) => e.stopPropagation()} 
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

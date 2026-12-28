import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, Mail, User } from 'lucide-react';
import api from '../../lib/api';
import ModalShell from '../ui/ModalShell';
import Button from '../ui/Button';

export default function ForgotPasswordModal({ isOpen, onClose, initialErpId = '' }) {
  const [erpId, setErpId] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [showSchoolId, setShowSchoolId] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [warningMsg, setWarningMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setErpId(initialErpId || '');
      setSchoolId('');
      setShowSchoolId(false);
      setErrorMsg('');
      setWarningMsg('');
      setSuccessMsg('');
      setIsSubmitting(false);
    }
  }, [isOpen, initialErpId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setWarningMsg('');

    const trimmedErpId = erpId.trim();
    if (!trimmedErpId) {
      setErrorMsg('Please enter your ERP ID.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = { erpId: trimmedErpId };
      if (schoolId.trim()) payload.schoolId = schoolId.trim();
      const res = await api.post('/auth/forgot-password', payload);
      setSuccessMsg(
        res.data?.message ||
          'If an account with that ERP ID exists and has an email address set, a password reset link has been sent.'
      );
    } catch (error) {
      const data = error.response?.data;
      if (data?.code === 'EMAIL_NOT_SET') {
        setWarningMsg(
          data.message ||
            'No email address is set for this account. Please update your email address first (or contact your school administrator), then come back to reset your password.'
        );
      } else if (data?.code === 'SCHOOL_ID_REQUIRED') {
        setShowSchoolId(true);
        setErrorMsg(
          data.message ||
            'Multiple accounts share this ERP ID. Please enter your School ID.'
        );
      } else {
        setErrorMsg(data?.message || 'Failed to send password reset link. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      disableClose={isSubmitting}
      size="sm"
      title="Forgot Password"
      subtitle="Enter your ERP ID to receive a secure, single-use password reset link."
    >
      {successMsg ? (
        <div className="space-y-4 text-center py-2">
          <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6 text-emerald-700" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-heading text-base font-bold text-ink">Check Your Email</h3>
            <p className="text-sm text-ink-secondary">{successMsg}</p>
            <p className="text-xs text-ink-muted">
              The reset link is valid for 30 minutes and can only be used once.
            </p>
          </div>
          <Button onClick={onClose} className="w-full">
            Back to Login
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="forgot-erp-id" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              ERP ID
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="forgot-erp-id"
                type="text"
                value={erpId}
                onChange={(e) => {
                  setErpId(e.target.value);
                  if (errorMsg) setErrorMsg('');
                  if (warningMsg) setWarningMsg('');
                }}
                placeholder="Enter your ERP ID"
                autoFocus
                autoComplete="username"
                disabled={isSubmitting}
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-surface border border-hairline rounded-xl text-ink outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {showSchoolId && (
            <div>
              <label htmlFor="forgot-school-id" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                School ID
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="forgot-school-id"
                  type="text"
                  value={schoolId}
                  onChange={(e) => {
                    setSchoolId(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="Enter your School UUID"
                  disabled={isSubmitting}
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-surface border border-hairline rounded-xl text-ink outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>
          )}

          {warningMsg && (
            <div className="flex items-start gap-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{warningMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
              {!isSubmitting && <Mail className="w-4 h-4" />}
              Send Reset Link
            </Button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}

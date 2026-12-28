import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Clock, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import api from '../lib/api';
import Wordmark from '../components/Wordmark';
import Button from '../components/ui/Button';

function formatTimestampIST(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date)} IST`;
  } catch {
    return date.toISOString();
  }
}

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();

  // status: 'validating' | 'invalid' | 'valid' | 'success'
  const [status, setStatus] = useState(token ? 'validating' : 'invalid');
  const [errorCode, setErrorCode] = useState(token ? '' : 'TOKEN_INVALID');
  const [errorMessage, setErrorMessage] = useState(
    token ? '' : 'This password reset link is invalid or missing a token. Please request a new reset link from your administrator.'
  );
  const [tokenMeta, setTokenMeta] = useState(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Immediately validate the token as soon as the user hits the link (before showing the form)
  useEffect(() => {
    if (!token) {
      setStatus('invalid');
      setErrorCode('TOKEN_INVALID');
      setErrorMessage(
        'This password reset link is invalid or missing a token. Please request a new reset link from your administrator.'
      );
      return;
    }

    let active = true;
    setStatus('validating');
    setErrorCode('');
    setErrorMessage('');

    api
      .get('/auth/reset-password/validate', { params: { token } })
      .then((res) => {
        if (!active) return;
        setTokenMeta(res.data);
        setStatus('valid');
      })
      .catch((err) => {
        if (!active) return;
        const data = err.response?.data;
        setErrorCode(data?.code || 'TOKEN_INVALID');
        setErrorMessage(
          data?.message ||
            'This password reset link is invalid or has expired. Please request a new reset link from your administrator.'
        );
        setStatus('invalid');
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (password.length < 6) {
      setSubmitError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.post('/auth/reset-password', { token, password });
      setStatus('success');
      toast.success(res.data?.message || 'Password reset successfully.');
    } catch (err) {
      const data = err.response?.data;
      if (['TOKEN_INVALID', 'TOKEN_EXPIRED', 'TOKEN_USED', 'ACCOUNT_ARCHIVED', 'SCHOOL_ARCHIVED'].includes(data?.code)) {
        setErrorCode(data.code);
        setErrorMessage(data.message || 'This password reset link is no longer valid.');
        setStatus('invalid');
      } else {
        setSubmitError(data?.message || 'Failed to reset password. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const invalidTitle =
    errorCode === 'TOKEN_EXPIRED'
      ? 'Reset Link Expired'
      : errorCode === 'TOKEN_USED'
        ? 'Reset Link Already Used'
        : 'Invalid Reset Link';

  return (
    <div className="relative min-h-viewport w-full flex items-center justify-center p-4 font-sans bg-auth-hero">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute rounded-full auth-glow-top" />
        <div className="absolute -top-24 auth-glow-ray" />
        <div className="absolute rounded-full auth-glow-bottom" />
        <div className="absolute inset-0 auth-grid-overlay" />
      </div>

      <div className="relative z-10 w-full max-w-md bg-surface rounded-2xl shadow-auth-card border border-hairline overflow-hidden">
        <div className="px-7 pt-7 pb-5 border-b border-hairline bg-surface-subtle text-center">
          <div className="flex justify-center mb-3">
            <Wordmark variant="light" />
          </div>
          <h1 className="font-heading text-xl font-bold text-ink">Reset Your Password</h1>
          <p className="text-xs text-ink-muted mt-1">Secure single-use password reset</p>
        </div>

        <div className="p-7">
          {status === 'validating' && (
            <div className="py-8 flex flex-col items-center text-center gap-3">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <p className="text-sm font-semibold text-ink">Verifying reset link...</p>
              <p className="text-xs text-ink-muted">
                Please wait while we check if this link is still valid.
              </p>
            </div>
          )}

          {status === 'invalid' && (
            <div className="space-y-5 text-center">
              <div className="mx-auto w-12 h-12 rounded-full bg-red-50 border border-red-200 flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-red-700" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-heading text-lg font-bold text-ink">{invalidTitle}</h2>
                <p className="text-sm text-ink-secondary">{errorMessage}</p>
              </div>
              <Link to="/login" className="block">
                <Button className="w-full">Back to Login</Button>
              </Link>
            </div>
          )}

          {status === 'success' && (
            <div className="space-y-5 text-center">
              <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-700" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-heading text-lg font-bold text-ink">Password Updated</h2>
                <p className="text-sm text-ink-secondary">
                  Your password has been reset successfully. You can now sign in with your new password.
                </p>
              </div>
              <Link to="/login" className="block">
                <Button className="w-full">Go to Login</Button>
              </Link>
            </div>
          )}

          {status === 'valid' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-blue-800 font-semibold">
                    {tokenMeta?.user?.schoolName || 'SchoolChakra'}
                  </span>
                  <span className="font-mono text-ink-muted">{tokenMeta?.user?.erpId}</span>
                </div>
                <p className="text-sm font-semibold text-ink">{tokenMeta?.user?.name}</p>
                {tokenMeta?.user?.emailMasked && (
                  <p className="text-xs text-ink-muted">{tokenMeta.user.emailMasked}</p>
                )}
                {tokenMeta?.expiresAt && (
                  <p className="text-xs text-ink-secondary inline-flex items-center gap-1 pt-1">
                    <Clock className="w-3.5 h-3.5 text-blue-700" />
                    Link expires at {formatTimestampIST(tokenMeta.expiresAt)}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="reset-new-password" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reset-new-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (submitError) setSubmitError('');
                    }}
                    placeholder="At least 6 characters"
                    autoFocus
                    autoComplete="new-password"
                    disabled={isSubmitting}
                    className="w-full pl-9 pr-10 py-2.5 text-sm bg-surface border border-hairline rounded-xl text-ink outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="reset-confirm-password" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reset-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (submitError) setSubmitError('');
                    }}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    disabled={isSubmitting}
                    className="w-full pl-9 pr-10 py-2.5 text-sm bg-surface border border-hairline rounded-xl text-ink outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {submitError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  {submitError}
                </div>
              )}

              <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
                Reset Password
              </Button>

              <div className="text-center pt-1">
                <Link to="/login" className="text-xs font-semibold text-blue-700 hover:text-blue-900">
                  Back to Login
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

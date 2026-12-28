import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../lib/api';
import ModalShell from '../ui/ModalShell';
import Button from '../ui/Button';
import Badge from '../ui/Badge';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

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
      second: '2-digit',
      hour12: true,
    }).format(date)} IST`;
  } catch {
    return date.toISOString();
  }
}

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function EmailUpdateModal({
  isOpen,
  onClose,
  currentEmail,
  emailVerifiedAt,
  onSuccess,
}) {
  // step: 'credentials' | 'verify_old' | 'verify_new' | 'done'
  const [step, setStep] = useState('credentials');
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpMeta, setOtpMeta] = useState(null);
  const [doneResult, setDoneResult] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resendLeft, setResendLeft] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setStep('credentials');
      setNewEmail('');
      setCurrentPassword('');
      setShowPassword(false);
      setOtp('');
      setOtpMeta(null);
      setDoneResult(null);
      setSecondsLeft(0);
      setResendLeft(0);
      setErrorMsg('');
      setIsBusy(false);
      setIsResending(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || (step !== 'verify_old' && step !== 'verify_new') || !otpMeta?.expiresAt) {
      return undefined;
    }

    const updateTimers = () => {
      const nowMs = Date.now();
      const expiresMs = new Date(otpMeta.expiresAt).getTime();
      const issuedMs = otpMeta.issuedAt ? new Date(otpMeta.issuedAt).getTime() : 0;
      const cooldownSec = Number(otpMeta.resendCooldownSeconds) || 60;

      setSecondsLeft(Math.max(0, Math.ceil((expiresMs - nowMs) / 1000)));
      setResendLeft(
        issuedMs ? Math.max(0, Math.ceil((issuedMs + cooldownSec * 1000 - nowMs) / 1000)) : 0
      );
    };

    updateTimers();
    const timer = setInterval(updateTimers, 1000);
    return () => clearInterval(timer);
  }, [isOpen, step, otpMeta]);

  const handleStart = async (e) => {
    e?.preventDefault();
    setErrorMsg('');

    const trimmedEmail = newEmail.trim().toLowerCase();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid new email address.');
      return;
    }
    if (currentEmail && currentEmail.trim().toLowerCase() === trimmedEmail) {
      setErrorMsg('New email must be different from your current email address.');
      return;
    }
    if (!currentPassword) {
      setErrorMsg('Please enter your current password to continue.');
      return;
    }

    setIsBusy(true);
    try {
      const res = await api.post('/users/me/email/start', {
        currentPassword,
        newEmail: trimmedEmail,
      });
      setOtpMeta(res.data);
      setOtp('');
      setCurrentPassword('');
      setStep(res.data?.stage === 'PENDING_OLD_OTP' ? 'verify_old' : 'verify_new');
      toast.success(res.data?.message || 'Verification OTP sent.');
    } catch (error) {
      setErrorMsg(error.response?.data?.message || 'Failed to start email change.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleResend = async () => {
    if (!otpMeta?.requestId) return;
    setErrorMsg('');
    setIsResending(true);
    try {
      const res = await api.post('/users/me/email/resend-otp', {
        requestId: otpMeta.requestId,
      });
      setOtpMeta(res.data);
      setOtp('');
      toast.success(res.data?.message || 'OTP resent.');
    } catch (error) {
      setErrorMsg(error.response?.data?.message || 'Failed to resend OTP.');
    } finally {
      setIsResending(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e?.preventDefault();
    setErrorMsg('');

    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMsg('Please enter the 6-digit numeric OTP.');
      return;
    }
    if (secondsLeft <= 0) {
      setErrorMsg('OTP has expired. Please click Resend OTP.');
      return;
    }

    setIsBusy(true);
    try {
      if (step === 'verify_old') {
        const res = await api.post('/users/me/email/verify-old-otp', {
          requestId: otpMeta.requestId,
          otp: cleanOtp,
        });
        setOtpMeta(res.data);
        setOtp('');
        setStep('verify_new');
        toast.success(res.data?.message || 'Current email verified. OTP sent to new email.');
      } else {
        const res = await api.post('/users/me/email/verify-new-otp', {
          requestId: otpMeta.requestId,
          otp: cleanOtp,
        });
        setDoneResult(res.data);
        setStep('done');
        toast.success('Email address updated and verified.');
        if (onSuccess) {
          await onSuccess(res.data);
        }
      }
    } catch (error) {
      setErrorMsg(error.response?.data?.message || 'Failed to verify OTP.');
    } finally {
      setIsBusy(false);
    }
  };

  const isExpired = (step === 'verify_old' || step === 'verify_new') && secondsLeft <= 0;
  const anyBusy = isBusy || isResending;

  const title =
    step === 'credentials'
      ? 'Update Email Address'
      : step === 'verify_old'
        ? 'Verify Current Email'
        : step === 'verify_new'
          ? 'Verify New Email'
          : 'Email Updated';

  const subtitle =
    step === 'credentials'
      ? 'Confirm your password to securely update your email.'
      : step === 'verify_old'
        ? 'Step 1 of 2: Enter the OTP sent to your current (old) email.'
        : step === 'verify_new'
          ? otpMeta?.oldEmailMasked
            ? 'Step 2 of 2: Enter the OTP sent to your new email.'
            : 'Enter the OTP sent to your new email address.'
          : 'Your email address has been securely updated.';

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      disableClose={anyBusy}
      size="sm"
      title={title}
      subtitle={subtitle}
    >
      {step === 'credentials' && (
        <form onSubmit={handleStart} className="space-y-4">
          <div className="bg-surface-subtle border border-hairline rounded-xl p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-ink-muted mb-0.5">Current Email</p>
              <p className="text-sm font-medium text-ink break-all">
                {currentEmail || 'Not provided'}
              </p>
            </div>
            {currentEmail && (
              <Badge tone={emailVerifiedAt ? 'success' : 'warning'}>
                {emailVerifiedAt ? 'Verified' : 'Unverified'}
              </Badge>
            )}
          </div>

          <div>
            <label htmlFor="email-change-new" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              New Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="email-change-new"
                type="email"
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="name@example.com"
                autoFocus
                autoComplete="email"
                disabled={anyBusy}
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-surface border border-hairline rounded-xl text-ink outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="email-change-password" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Current Password
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="email-change-password"
                type={showPassword ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Enter your current password"
                autoComplete="current-password"
                disabled={anyBusy}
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

          {currentEmail && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900 space-y-1">
              <p className="font-semibold">2-step verification required</p>
              <p>
                We will first send an OTP to your current email, and then to your new email. Don&apos;t have access to your old email? Contact your school administrator to update it.
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose} disabled={anyBusy}>
              Cancel
            </Button>
            <Button type="submit" loading={isBusy} disabled={anyBusy}>
              {!isBusy && <ShieldCheck className="w-4 h-4" />}
              Continue
            </Button>
          </div>
        </form>
      )}

      {(step === 'verify_old' || step === 'verify_new') && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 space-y-2">
            <div className="text-xs font-semibold text-blue-800">
              {step === 'verify_old'
                ? 'OTP sent to your current (old) email'
                : 'OTP sent to your new email'}
            </div>
            <p className="text-sm font-semibold text-ink break-all">
              {step === 'verify_old' ? otpMeta?.oldEmailMasked : otpMeta?.newEmail}
            </p>
            <div className="pt-2 border-t border-blue-200 space-y-1 text-xs text-ink-secondary">
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-muted">Sent at</span>
                <span className="font-medium tabular-nums">{formatTimestampIST(otpMeta?.issuedAt)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-muted">Expires at</span>
                <span className="font-medium tabular-nums">{formatTimestampIST(otpMeta?.expiresAt)}</span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="inline-flex items-center gap-1 text-ink-muted">
                  <Clock className="w-3.5 h-3.5" /> Time remaining
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    isExpired ? 'text-red-700' : 'text-blue-800'
                  }`}
                >
                  {isExpired ? 'Expired' : formatCountdown(secondsLeft)}
                </span>
              </div>
            </div>
          </div>

          {step === 'verify_old' && (
            <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Don&apos;t have access to your old email? Please contact your school administrator to update your email address.
              </span>
            </div>
          )}

          <div>
            <label htmlFor="email-change-otp" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              6-Digit Verification OTP
            </label>
            <div className="relative">
              <ShieldCheck className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="email-change-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setOtp(digitsOnly);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="000000"
                autoFocus
                autoComplete="one-time-code"
                disabled={anyBusy}
                className="w-full pl-9 pr-3 py-2.5 text-base font-mono tracking-widest tabular-nums bg-surface border border-hairline rounded-xl text-ink outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={anyBusy || resendLeft > 0}
              loading={isResending}
              onClick={handleResend}
            >
              {!isResending && <RefreshCw className="w-3.5 h-3.5" />}
              {resendLeft > 0 ? `Resend in ${resendLeft}s` : 'Resend OTP'}
            </Button>

            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={onClose} disabled={anyBusy}>
                Cancel
              </Button>
              <Button type="submit" loading={isBusy} disabled={anyBusy || isExpired || otp.length !== 6}>
                {!isBusy && <CheckCircle2 className="w-4 h-4" />}
                {step === 'verify_old' ? 'Verify & Continue' : 'Verify & Update'}
              </Button>
            </div>
          </div>
        </form>
      )}

      {step === 'done' && (
        <div className="space-y-4 text-center py-2">
          <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6 text-emerald-700" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-heading text-base font-bold text-ink">Email Verified & Updated</h3>
            <p className="text-sm text-ink-secondary">{doneResult?.message}</p>
            {doneResult?.email && (
              <p className="text-sm font-semibold text-ink break-all pt-1">{doneResult.email}</p>
            )}
          </div>
          <Button onClick={onClose} className="w-full">
            Done
          </Button>
        </div>
      )}
    </ModalShell>
  );
}

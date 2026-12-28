import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../lib/api';
import ModalShell from '../ui/ModalShell';
import Button from '../ui/Button';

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

export default function EmailUpdateModal({ isOpen, onClose, currentEmail, onSuccess }) {
  const [step, setStep] = useState('input');
  const [newEmail, setNewEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpMeta, setOtpMeta] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resendLeft, setResendLeft] = useState(0);
  const [isRequesting, setIsRequesting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setStep('input');
      setNewEmail('');
      setOtp('');
      setOtpMeta(null);
      setSecondsLeft(0);
      setResendLeft(0);
      setErrorMsg('');
      setIsRequesting(false);
      setIsVerifying(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || step !== 'verify' || !otpMeta?.expiresAt) return undefined;

    const updateTimers = () => {
      const nowMs = Date.now();
      const expiresMs = new Date(otpMeta.expiresAt).getTime();
      const issuedMs = new Date(otpMeta.issuedAt).getTime();
      const cooldownSec = Number(otpMeta.resendCooldownSeconds) || 60;

      setSecondsLeft(Math.max(0, Math.ceil((expiresMs - nowMs) / 1000)));
      setResendLeft(Math.max(0, Math.ceil((issuedMs + cooldownSec * 1000 - nowMs) / 1000)));
    };

    updateTimers();
    const timer = setInterval(updateTimers, 1000);
    return () => clearInterval(timer);
  }, [isOpen, step, otpMeta]);

  const handleRequestOtp = async (targetEmail) => {
    const trimmed = String(targetEmail ?? newEmail).trim().toLowerCase();
    setErrorMsg('');

    if (!trimmed) {
      setErrorMsg('Please enter a new email address.');
      return;
    }
    if (!EMAIL_REGEX.test(trimmed)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (currentEmail && currentEmail.trim().toLowerCase() === trimmed) {
      setErrorMsg('New email must be different from your current email address.');
      return;
    }

    setIsRequesting(true);
    try {
      const res = await api.post('/users/me/email/request-otp', { email: trimmed });
      setOtpMeta(res.data);
      setOtp('');
      setStep('verify');
      toast.success(res.data?.message || 'Verification OTP sent to your email.');
    } catch (error) {
      const msg = error.response?.data?.message || 'Failed to send verification OTP.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsRequesting(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e?.preventDefault();
    const cleanOtp = otp.trim();
    setErrorMsg('');

    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMsg('Please enter the 6-digit numeric OTP.');
      return;
    }
    if (secondsLeft <= 0) {
      setErrorMsg('OTP has expired. Please request a new OTP.');
      return;
    }

    setIsVerifying(true);
    try {
      const res = await api.post('/users/me/email/verify-otp', {
        otp: cleanOtp,
        email: otpMeta?.email,
      });
      toast.success(res.data?.message || 'Email address updated successfully.');
      if (onSuccess) {
        await onSuccess(res.data);
      }
      onClose?.();
    } catch (error) {
      const msg = error.response?.data?.message || 'Failed to verify OTP.';
      setErrorMsg(msg);
    } finally {
      setIsVerifying(false);
    }
  };

  const isBusy = isRequesting || isVerifying;
  const isExpired = step === 'verify' && secondsLeft <= 0;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      disableClose={isBusy}
      size="sm"
      title={step === 'input' ? 'Update Email Address' : 'Verify New Email'}
      subtitle={
        step === 'input'
          ? 'We will send a 6-digit verification OTP to your new email address.'
          : 'Enter the 6-digit OTP sent to your new email address.'
      }
    >
      {step === 'input' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleRequestOtp(newEmail);
          }}
          className="space-y-4"
        >
          <div className="bg-surface-subtle border border-hairline rounded-xl p-3">
            <p className="text-xs text-ink-muted mb-0.5">Current Email</p>
            <p className="text-sm font-medium text-ink break-all">
              {currentEmail || 'Not provided'}
            </p>
          </div>

          <div>
            <label htmlFor="new-email-input" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              New Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="new-email-input"
                type="email"
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="name@example.com"
                autoFocus
                autoComplete="email"
                disabled={isBusy}
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-surface border border-hairline rounded-xl text-ink outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose} disabled={isBusy}>
              Cancel
            </Button>
            <Button type="submit" loading={isRequesting} disabled={isBusy}>
              {!isRequesting && <Mail className="w-4 h-4" />}
              Send OTP
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-blue-800">Verification sent to</span>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setStep('input');
                  setErrorMsg('');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="w-3 h-3" /> Change
              </button>
            </div>
            <p className="text-sm font-semibold text-ink break-all">{otpMeta?.email}</p>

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

          <div>
            <label htmlFor="email-otp-input" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              6-Digit Verification OTP
            </label>
            <div className="relative">
              <ShieldCheck className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="email-otp-input"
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
                disabled={isBusy}
                className="w-full pl-9 pr-3 py-2.5 text-base font-mono tracking-widest tabular-nums bg-surface border border-hairline rounded-xl text-ink outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={isBusy || resendLeft > 0}
              loading={isRequesting}
              onClick={() => handleRequestOtp(otpMeta?.email)}
            >
              {!isRequesting && <RefreshCw className="w-3.5 h-3.5" />}
              {resendLeft > 0 ? `Resend in ${resendLeft}s` : 'Resend OTP'}
            </Button>

            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={onClose} disabled={isBusy}>
                Cancel
              </Button>
              <Button
                type="submit"
                loading={isVerifying}
                disabled={isBusy || isExpired || otp.length !== 6}
              >
                {!isVerifying && <CheckCircle2 className="w-4 h-4" />}
                Verify & Update
              </Button>
            </div>
          </div>
        </form>
      )}
    </ModalShell>
  );
}

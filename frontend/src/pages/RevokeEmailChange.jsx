import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Clock, Loader2, ShieldAlert } from 'lucide-react';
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

export default function RevokeEmailChange() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();

  const [status, setStatus] = useState(token ? 'validating' : 'invalid');
  const [errorCode, setErrorCode] = useState(token ? '' : 'TOKEN_INVALID');
  const [errorMessage, setErrorMessage] = useState(
    token ? '' : 'This revoke link is invalid or missing a token.'
  );
  const [meta, setMeta] = useState(null);
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setStatus('validating');

    api
      .get('/auth/revoke-email-change/validate', { params: { token } })
      .then((res) => {
        if (!active) return;
        setMeta(res.data);
        setStatus('valid');
      })
      .catch((err) => {
        if (!active) return;
        const data = err.response?.data;
        setErrorCode(data?.code || 'TOKEN_INVALID');
        setErrorMessage(
          data?.message || 'This 24-hour revoke link is invalid or has expired.'
        );
        setStatus('invalid');
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleRevoke = async () => {
    setIsConfirming(true);
    try {
      const res = await api.post('/auth/revoke-email-change', { token });
      setStatus('success');
      toast.success(res.data?.message || 'Email change revoked.');
    } catch (err) {
      const data = err.response?.data;
      setErrorCode(data?.code || 'TOKEN_INVALID');
      setErrorMessage(data?.message || 'Failed to revoke email change.');
      setStatus('invalid');
    } finally {
      setIsConfirming(false);
    }
  };

  const invalidTitle =
    errorCode === 'TOKEN_EXPIRED'
      ? 'Revoke Link Expired'
      : errorCode === 'TOKEN_USED'
        ? 'Already Revoked'
        : 'Invalid Revoke Link';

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
          <h1 className="font-heading text-xl font-bold text-ink">Revoke Email Change</h1>
        </div>

        <div className="p-7 text-center">
          {status === 'validating' && (
            <div className="py-8 flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <p className="text-sm font-semibold text-ink">Checking revoke link...</p>
            </div>
          )}

          {status === 'invalid' && (
            <div className="space-y-5">
              <div className="mx-auto w-12 h-12 rounded-full bg-red-50 border border-red-200 flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-red-700" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-heading text-lg font-bold text-ink">{invalidTitle}</h2>
                <p className="text-sm text-ink-secondary">{errorMessage}</p>
              </div>
              <Link to="/login" className="block">
                <Button className="w-full">Go to Login</Button>
              </Link>
            </div>
          )}

          {status === 'valid' && (
            <div className="space-y-5">
              <div className="mx-auto w-12 h-12 rounded-full bg-red-50 border border-red-200 flex items-center justify-center">
                <ShieldAlert className="w-6 h-6 text-red-700" />
              </div>
              <div className="space-y-2 text-left bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-900">
                <p className="font-semibold text-sm">Revert Unauthorized Change?</p>
                <p>
                  Account: <span className="font-semibold">{meta?.user?.name}</span> ({meta?.user?.erpId})
                </p>
                <p>
                  Changed to: <span className="font-semibold">{meta?.newEmailMasked}</span>
                </p>
                <p>
                  Will revert to: <span className="font-semibold">{meta?.previousEmailMasked}</span>
                </p>
                {meta?.expiresAt && (
                  <p className="inline-flex items-center gap-1 pt-1 text-red-800">
                    <Clock className="w-3.5 h-3.5" /> Link expires at {formatTimestampIST(meta.expiresAt)}
                  </p>
                )}
              </div>
              <Button variant="danger" onClick={handleRevoke} loading={isConfirming} className="w-full" size="lg">
                Revert My Email Now
              </Button>
              <Link to="/login" className="block">
                <Button variant="ghost" className="w-full">
                  Cancel
                </Button>
              </Link>
            </div>
          )}

          {status === 'success' && (
            <div className="space-y-5">
              <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-700" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-heading text-lg font-bold text-ink">Email Reverted</h2>
                <p className="text-sm text-ink-secondary">
                  Your account email has been restored to your previous address. Please change your password immediately to secure your account.
                </p>
              </div>
              <Link to="/login" className="block">
                <Button className="w-full">Go to Login & Reset Password</Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

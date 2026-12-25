import { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { Upload, CheckCircle, AlertCircle } from 'lucide-react';
import api from '../lib/api';
import { toast } from 'sonner';
import { QR_COLORS } from '../styles/pdfTokens';
import ModalShell from './ui/ModalShell';
import Button from './ui/Button';

export default function UpiPaymentModal({ invoiceId, expectedAmountPaise = null, onClose, onSuccess }) {
  const [step, setStep] = useState(1); // 1: QR, 2: Submit
  const [loading, setLoading] = useState(true);
  const [qrData, setQrData] = useState(null);
  const [qrImageUrl, setQrImageUrl] = useState('');
  
  const [utr, setUtr] = useState('');
  const [screenshot, setScreenshot] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [isMobile] = useState(() => {
    const userAgent = navigator.userAgent || navigator.vendor || window.opera;
    if (/android|ipad|playbook|silk/i.test(userAgent) || /iphone|ipod/i.test(userAgent)) {
      return true;
    }
    return ('ontouchstart' in window) && window.innerWidth <= 768;
  });

  const validateUpiUri = (uri, expectedPaise) => {
    if (typeof uri !== 'string' || !uri.startsWith('upi://pay?')) return false;
    try {
      const queryPart = uri.slice('upi://pay?'.length);
      const params = new URLSearchParams(queryPart);
      const pa = params.get('pa');
      const am = params.get('am');
      if (!pa || !pa.includes('@')) return false;
      if (expectedPaise != null && am !== (expectedPaise / 100).toFixed(2)) return false;
      return true;
    } catch {
      return false;
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadUri = async () => {
      setLoading(true);
      setQrData(null);
      setQrImageUrl('');
      try {
        const res = await api.get(`/fees/upi/${invoiceId}/uri`);
        if (cancelled) return;
        const amountToVerify = expectedAmountPaise ?? res.data?.amount;
        if (
          expectedAmountPaise != null &&
          res.data?.amount != null &&
          Number(res.data.amount) !== Number(expectedAmountPaise)
        ) {
          throw new Error('Invoice amount changed. Please refresh and try again.');
        }
        if (!validateUpiUri(res.data?.uri, amountToVerify)) {
          throw new Error('Invalid UPI payment URI returned by server.');
        }
        setQrData(res.data);
        const url = await QRCode.toDataURL(res.data.uri, {
          width: 250,
          margin: 2,
          color: QR_COLORS
        });
        if (!cancelled) {
          setQrImageUrl(url);
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(error.response?.data?.message || error.message || 'Failed to generate UPI QR. Ensure school UPI settings are configured.');
          onClose();
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    if (invoiceId) {
      loadUri();
    }

    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceId, expectedAmountPaise]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedUtr = utr.trim();
    if (!trimmedUtr) {
      toast.error('UTR is required');
      return;
    }

    setSubmitting(true);
    const formData = new FormData();
    formData.append('utr', trimmedUtr);
    if (screenshot) {
      formData.append('screenshot', screenshot);
    }

    try {
      await api.post(`/fees/upi/${invoiceId}/submit`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      toast.success('Payment submitted and is pending verification.');
      onSuccess();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to submit payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen={true}
      onClose={onClose}
      title={step === 1 ? 'Pay via UPI' : 'Submit Payment Details'}
      disableClose={submitting}
    >
      <div>
          {loading ? (
            <div className="flex justify-center p-8">
              <span className="w-8 h-8 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin"></span>
            </div>
          ) : step === 1 && qrData ? (
            <div className="flex flex-col items-center space-y-4 text-center">
              <div className="bg-emerald-50 text-emerald-800 px-4 py-2.5 rounded-xl border border-emerald-200 w-full text-sm">
                <p className="font-semibold">
                  {isMobile ? "Pay securely using any UPI app on your device" : "Scan this QR to pay your fee"}
                </p>
                <p className="text-xs mt-0.5 text-emerald-700">Amount and details are pre-filled.</p>
              </div>

              {isMobile ? (
                <div className="w-full flex flex-col items-center gap-3">
                  <a
                    href={qrData.uri}
                    className="w-full py-3 bg-brand-upi hover:bg-brand-upi-hover text-white rounded-xl transition-colors font-semibold text-sm flex justify-center items-center"
                  >
                    Pay Now with UPI App
                  </a>
                  
                  <div className="flex items-center w-full gap-3 my-1">
                    <div className="h-px bg-hairline flex-1"></div>
                    <span className="text-ink-subtle text-2xs font-bold uppercase tracking-wider">or scan qr</span>
                    <div className="h-px bg-hairline flex-1"></div>
                  </div>
                  
                  <div className="p-2.5 bg-surface border border-hairline rounded-xl inline-block">
                    {qrImageUrl && <img src={qrImageUrl} alt="UPI QR Code" className="w-28 h-28" />}
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-surface border border-hairline rounded-2xl">
                  {qrImageUrl && <img src={qrImageUrl} alt="UPI QR Code" className="w-48 h-48" />}
                </div>
              )}

              <div className="w-full text-left bg-surface-subtle p-4 rounded-xl space-y-2 border border-hairline text-sm tabular-nums">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Amount Due</span>
                  <span className="font-bold text-ink font-mono">₹{(qrData.amount / 100).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Merchant</span>
                  <span className="font-medium text-ink">{qrData.merchantName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Invoice No</span>
                  <span className="font-mono text-ink-secondary">{qrData.invoiceNumber}</span>
                </div>
                <div className="flex justify-between pt-2 mt-2 border-t border-hairline">
                  <span className="text-ink-muted">UPI ID</span>
                  <span className="font-mono text-xs text-ink break-all ml-4 text-right">{qrData.upiId}</span>
                </div>
              </div>

              <button 
                onClick={() => setStep(2)}
                className="w-full py-2.5 mt-1 bg-brand-upi hover:bg-brand-upi-hover text-white rounded-xl transition-colors font-semibold text-sm cursor-pointer"
              >
                I have made the payment
              </button>
            </div>
          ) : step === 2 ? (
            <form onSubmit={handleSubmit} className="space-y-4 text-sm">
              <div className="bg-blue-50 text-blue-800 p-3 rounded-xl border border-blue-200 flex items-start">
                <AlertCircle className="w-4 h-4 mr-2 shrink-0 mt-0.5 text-blue-700" />
                <p className="text-xs leading-relaxed">Please enter the 12-digit UTR/Reference number of your successful UPI transaction.</p>
              </div>

              <div>
                <label className="block font-semibold text-ink mb-1.5">UTR / Transaction Reference No <span className="text-red-500">*</span></label>
                <input 
                  type="text" 
                  required
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                  placeholder="e.g. 123456789012"
                  className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm font-mono text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-ink mb-1.5">Payment Screenshot (Optional)</label>
                <div className="flex items-center justify-center w-full">
                  <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-hairline-strong border-dashed rounded-xl cursor-pointer bg-surface-subtle hover:bg-surface-muted/50 transition-colors">
                    <div className="flex flex-col items-center justify-center pt-5 pb-6">
                      <Upload className="w-7 h-7 mb-2 text-ink-muted" />
                      <p className="text-xs text-ink-muted">
                        {screenshot ? <span className="font-semibold text-emerald-700">{screenshot.name}</span> : 'Click to upload screenshot'}
                      </p>
                    </div>
                    <input 
                      type="file" 
                      className="hidden" 
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setScreenshot(e.target.files[0])}
                    />
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-hairline flex justify-end gap-2.5">
                <Button variant="secondary" onClick={() => setStep(1)} disabled={submitting}>
                  Back
                </Button>
                <Button type="submit" loading={submitting}>
                  {!submitting && <CheckCircle className="w-4 h-4" />}
                  {submitting ? 'Submitting...' : 'Submit Verification'}
                </Button>
              </div>
            </form>
          ) : null}
      </div>
    </ModalShell>
  );
}

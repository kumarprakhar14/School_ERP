import { useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import useAuthStore from '../store/authStore';
import { getSafeRedirectPath } from '../lib/sanitizeRedirect';
import { BookOpen, LogIn, Eye, EyeOff, AlertCircle } from 'lucide-react';
import Wordmark from '../components/Wordmark';
import ForgotPasswordModal from '../components/modals/ForgotPasswordModal';

export default function Login() {
  const [erpId, setErpId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [schoolId] = useState('');
  const [error, setError] = useState('');
  const [fieldWarnings, setFieldWarnings] = useState({ erpId: false, password: false });
  const [showForgotModal, setShowForgotModal] = useState(false);

  const erpInputRef = useRef(null);
  const passwordInputRef = useRef(null);

  const login = useAuthStore((state) => state.login);
  const isLoading = useAuthStore((state) => state.isLoading);
  const navigate = useNavigate();
  const location = useLocation();
  const rawRedirect = (location.state?.from?.pathname ? `${location.state.from.pathname}${location.state.from.search || ''}` : null)
    || new URLSearchParams(location.search).get('redirect')
    || (() => { try { return sessionStorage.getItem('redirectAfterLogin'); } catch { return null; } })();
  const from = getSafeRedirectPath(rawRedirect);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    const missingErpId = !erpId.trim();
    const missingPassword = !password;

    if (missingErpId || missingPassword) {
      setFieldWarnings({ erpId: missingErpId, password: missingPassword });
      if (missingErpId && missingPassword) {
        toast.warning('Please enter your ERP ID and password.');
        erpInputRef.current?.focus();
      } else if (missingErpId) {
        toast.warning('Please enter your ERP ID.');
        erpInputRef.current?.focus();
      } else {
        toast.warning('Please enter your password.');
        passwordInputRef.current?.focus();
      }
      return;
    }

    setFieldWarnings({ erpId: false, password: false });
    const res = await login(erpId, password, schoolId);
    if (res.success) {
      sessionStorage.removeItem('redirectAfterLogin');
      navigate(from, { replace: true });
    } else {
      setError(res.message);
    }
  };

  return (
    <div className="relative min-h-viewport w-full flex items-center justify-center font-sans bg-auth-hero">
      {/* Clipped decorative background layer so short viewports never clip the form */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Atmospheric teal/cyan glow layers (dialed back so card stays focal point) */}
      <div className="absolute rounded-full auth-glow-top" />
      {/* Diagonal light ray from top-right */}
      <div className="absolute -top-24 auth-glow-ray" />
      {/* Soft cyan bottom-center depth glow */}
      <div className="absolute rounded-full auth-glow-bottom" />

      {/* Faint architectural grid overlay masked at edges */}
      <div className="absolute inset-0 auth-grid-overlay" />

      {/* Orbital arcs & glowing nodes (widened framing so arcs feel expansive) */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="-315 -179 2070 1178"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <radialGradient id="scNodeGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--color-auth-glow-cyan-light)" stopOpacity="0.48" />
            <stop offset="42%" stopColor="var(--color-auth-glow-cyan)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--color-auth-glow-cyan)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="scArcPrimary" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--color-auth-glow-sky)" stopOpacity="0.04" />
            <stop offset="45%" stopColor="var(--color-auth-glow-cyan)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--color-auth-arc-end)" stopOpacity="0.04" />
          </linearGradient>
          <linearGradient id="scArcSecondary" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--color-auth-glow-sky)" stopOpacity="0.03" />
            <stop offset="55%" stopColor="var(--color-auth-glow-cyan)" stopOpacity="0.17" />
            <stop offset="100%" stopColor="var(--color-auth-glow-sky)" stopOpacity="0.04" />
          </linearGradient>
        </defs>

        {/* Outer sweeping arc passing near card: cx=290, cy=435, r=508 */}
        <circle cx="290" cy="435" r="508" stroke="url(#scArcPrimary)" strokeWidth="1.15" />
        {/* Inner orbital arc: cx=195, cy=540, r=445 */}
        <circle cx="195" cy="540" r="445" stroke="url(#scArcSecondary)" strokeWidth="0.95" />
        {/* Secondary sweeping wide arc: cx=480, cy=720, r=760 */}
        <circle cx="480" cy="720" r="760" stroke="url(#scArcSecondary)" strokeWidth="0.85" strokeOpacity="0.6" />

        {/* Arc 1 @ -36°: (701, 136) */}
        <circle cx="701" cy="136" r="9" fill="url(#scNodeGlow)" />
        <circle cx="701" cy="136" r="2.6" fill="var(--color-auth-glow-cyan-light)" opacity="0.8" />

        {/* Arc 1 @ -8°: (793, 364) */}
        <circle cx="793" cy="364" r="10" fill="url(#scNodeGlow)" />
        <circle cx="793" cy="364" r="2.8" fill="var(--color-auth-glow-cyan)" opacity="0.85" />

        {/* Arc 2 @ +6°: (638, 587) */}
        <circle cx="638" cy="587" r="9.5" fill="url(#scNodeGlow)" />
        <circle cx="638" cy="587" r="2.7" fill="var(--color-auth-glow-cyan)" opacity="0.82" />

        {/* Arc 2 @ +26°: (595, 735) */}
        <circle cx="595" cy="735" r="8" fill="url(#scNodeGlow)" />
        <circle cx="595" cy="735" r="2.2" fill="var(--color-auth-glow-cyan-light)" opacity="0.75" />

        {/* Arc 1 @ +30°: (730, 689) */}
        <circle cx="730" cy="689" r="6.5" fill="url(#scNodeGlow)" opacity="0.55" />
        <circle cx="730" cy="689" r="2" fill="var(--color-blue-500)" opacity="0.7" />

        {/* Arc 3 @ -57°: (894, 83) */}
        <circle cx="894" cy="83" r="8" fill="url(#scNodeGlow)" opacity="0.6" />
        <circle cx="894" cy="83" r="2.2" fill="var(--color-auth-glow-cyan-light)" opacity="0.75" />
      </svg>

      {/* Monochrome silhouette watermark of stripped SchoolChakra student figure + arrow (quiet lower-left depth) */}
      <div className="hidden sm:block absolute bottom-auth-wm lg:bottom-auth-wm-lg left-auth-wm lg:left-auth-wm-lg xl:left-auth-wm-xl size-watermark-sm lg:size-watermark-lg">
        {/* Very subtle radial teal glow behind the emblem for atmospheric depth */}
        <div className="absolute -inset-14 rounded-full auth-watermark-halo" />
        <div className="relative h-full w-full auth-watermark-emblem" />
      </div>
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 w-full max-w-auth-container mx-auto px-5 pt-4 pb-5 sm:px-8 sm:py-8 lg:px-16 xl:px-20 lg:py-14 min-h-viewport flex flex-col lg:grid lg:grid-cols-auth-lg xl:grid-cols-auth-xl lg:gap-10 xl:gap-16 items-center lg:justify-center">
        {/* Left Hero Section */}
        <section className="w-full flex flex-col justify-start lg:self-stretch lg:pt-2 mb-3 sm:mb-6 lg:mb-0">
          {/* Top-left brand lockup */}
          <div className="flex items-center justify-center lg:justify-start gap-2.5 lg:pl-1 opacity-95">
            <img
              src="/App_logo_light.png"
              alt="SchoolChakra Logo"
              width={40}
              height={40}
              decoding="async"
              className="h-8 w-8 sm:h-9 sm:w-9 lg:h-10 lg:w-10 object-contain flex-shrink-0 filter-auth-logo"
            />
            <Wordmark
              variant="dark"
              className="text-hero-cta sm:text-base lg:text-hero-wordmark tracking-brand-compact"
            />
          </div>

          {/* Hero Copy */}
          <div className="mt-4 sm:mt-8 lg:mt-14 text-center lg:text-left">
            <h1 className="text-hero-h1 leading-hero-h1 sm:text-4xl md:text-hero-h1-md lg:text-hero-h1-lg xl:text-hero-h1-xl font-bold tracking-hero-h1 text-white">
              <span className="block">Your School.</span>
              <span className="block mt-0.5 sm:mt-1">
                Your{' '}
                <span className="text-auth-accent">Connected</span>
                {' '}World.
              </span>
            </h1>
            <p className="mt-1.5 sm:mt-4 lg:mt-5 text-hero-label sm:text-base lg:text-hero-sub-lg xl:text-hero-sub-xl text-slate-300/85 font-normal max-w-md lg:max-w-lg mx-auto lg:mx-0 leading-relaxed">
              Where every school day matters.
            </p>
          </div>
        </section>

        {/* Right Sign-in Card */}
        <section className="w-full flex justify-center lg:justify-end my-auto lg:my-0 pb-2 sm:pb-0">
          <div className="w-full max-w-auth-card bg-white rounded-auth-card px-5 py-5 sm:px-9 sm:py-8 shadow-auth-card">
            {/* Card Header */}
            <div className="flex flex-col items-center text-center">
              <h2 className="text-hero-card-sm sm:text-hero-card-md font-bold text-auth-heading tracking-hero-card leading-tight">
                Welcome Back
              </h2>
              <p className="mt-1 sm:mt-1.5 text-hero-label sm:text-sm text-slate-500">
                Sign in to your account
              </p>
            </div>

            {/* Form */}
            <form noValidate className="mt-4 sm:mt-6 space-y-3 sm:space-y-3.5" onSubmit={handleLogin}>
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 bg-red-50 text-red-700 text-sm px-3.5 py-2.5 rounded-lg border border-red-200/80"
                >
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-500" />
                  <span className="leading-snug">{error}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="erp-id"
                  className="block text-hero-label font-semibold text-auth-label mb-1"
                >
                  ERP ID
                </label>
                <input
                  ref={erpInputRef}
                  id="erp-id"
                  name="erpId"
                  type="text"
                  autoComplete="username"
                  aria-required="true"
                  aria-invalid={fieldWarnings.erpId || undefined}
                  value={erpId}
                  onChange={(e) => {
                    setErpId(e.target.value);
                    if (fieldWarnings.erpId) {
                      setFieldWarnings((prev) => ({ ...prev, erpId: false }));
                    }
                  }}
                  className={`appearance-none block w-full h-10 px-3.5 border rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                    fieldWarnings.erpId
                      ? 'border-amber-400 bg-amber-50/30 focus:ring-amber-500/20 focus:border-amber-500'
                      : 'border-slate-300 bg-white focus:ring-blue-500/25 focus:border-auth-link'
                  }`}
                  placeholder="Enter your ERP ID"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="password"
                    className="block text-hero-label font-semibold text-auth-label"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    className="text-hero-label font-semibold text-auth-link hover:underline focus:outline-none focus-visible:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    ref={passwordInputRef}
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    aria-required="true"
                    aria-invalid={fieldWarnings.password || undefined}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldWarnings.password) {
                        setFieldWarnings((prev) => ({ ...prev, password: false }));
                      }
                    }}
                    className={`appearance-none block w-full h-10 pl-3.5 pr-11 border rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                      fieldWarnings.password
                        ? 'border-amber-400 bg-amber-50/30 focus:ring-amber-500/20 focus:border-amber-500'
                        : 'border-slate-300 bg-white focus:ring-blue-500/25 focus:border-auth-link'
                    }`}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex items-center justify-center w-11 text-slate-500 hover:text-slate-700 focus:outline-none focus-visible:text-auth-link transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="size-icon-md" strokeWidth={1.75} />
                    ) : (
                      <Eye className="size-icon-md" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-0.5 sm:pt-1 space-y-2.5 sm:space-y-3.5">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-10 flex justify-center items-center px-4 rounded-lg text-hero-cta font-semibold text-white bg-auth-cta transition-all transform active:scale-cta-press hover:brightness-105 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-auth-cta disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer shadow-auth-cta"
                >
                  {isLoading ? (
                    <span className="w-4 h-4 border-2 border-white/35 border-t-white rounded-full animate-spin mr-2" />
                  ) : (
                    <LogIn className="w-4 h-4 mr-2" strokeWidth={2} />
                  )}
                  Sign in
                </button>

                <div className="flex justify-center pt-0.5">
                  <a
                    href="/user-guide/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center gap-1.5 text-hero-label font-medium text-slate-500 hover:text-slate-700 focus:outline-none focus-visible:underline transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-slate-400 group-hover:text-auth-link transition-colors" strokeWidth={1.85} />
                    <span>
                      Need Help?{' '}
                      <span className="text-auth-link font-semibold group-hover:underline">
                        View User Guide
                      </span>
                    </span>
                  </a>
                </div>
              </div>
            </form>
          </div>
        </section>
      </div>

      <ForgotPasswordModal
        isOpen={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        initialErpId={erpId}
      />
    </div>
  );
}

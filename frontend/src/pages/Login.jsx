import { useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import useAuthStore from '../store/authStore';
import { getSafeRedirectPath } from '../lib/sanitizeRedirect';
import { BookOpen, LogIn, Eye, EyeOff, AlertCircle } from 'lucide-react';
import Wordmark from '../components/Wordmark';

export default function Login() {
  const [erpId, setErpId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [schoolId] = useState('');
  const [error, setError] = useState('');
  const [fieldWarnings, setFieldWarnings] = useState({ erpId: false, password: false });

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
    <div
      className="relative min-h-[100dvh] w-full flex items-center justify-center"
      style={{
        fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        background:
          'linear-gradient(122deg, #020D1B 0%, #031526 44%, #041D30 74%, #032536 100%)',
      }}
    >
      {/* Clipped decorative background layer so short viewports never clip the form */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Atmospheric teal/cyan glow layers (dialed back so card stays focal point) */}
      <div
        className="absolute -top-[18%] -right-[8%] h-[64vh] w-[50vw] rounded-full blur-[115px]"
        style={{
          background:
            'radial-gradient(circle at 60% 40%, rgba(0, 184, 204, 0.30) 0%, rgba(6, 114, 138, 0.16) 44%, rgba(2, 32, 51, 0) 76%)',
        }}
      />
      {/* Diagonal light ray from top-right */}
      <div
        className="absolute -top-24 right-[6%] h-[52vh] w-[40vw] -rotate-[32deg] blur-[60px] opacity-25"
        style={{
          background:
            'linear-gradient(180deg, rgba(16, 196, 208, 0.28) 0%, rgba(12, 124, 142, 0.08) 55%, rgba(2, 24, 42, 0) 100%)',
        }}
      />
      {/* Soft cyan bottom-center depth glow */}
      <div
        className="absolute -bottom-[24%] left-[22%] h-[52vh] w-[46vw] rounded-full blur-[125px]"
        style={{
          background:
            'radial-gradient(circle, rgba(6, 120, 156, 0.15) 0%, rgba(3, 40, 62, 0.05) 55%, rgba(2, 14, 29, 0) 78%)',
        }}
      />

      {/* Faint architectural grid overlay masked at edges */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(56, 189, 248, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.045) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage:
            'radial-gradient(ellipse 78% 76% at 50% 48%, black 16%, transparent 80%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 78% 76% at 50% 48%, black 16%, transparent 80%)',
        }}
      />

      {/* Orbital arcs & glowing nodes (widened framing so arcs feel expansive) */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="-315 -179 2070 1178"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <radialGradient id="scNodeGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.48" />
            <stop offset="42%" stopColor="#22D3EE" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="scArcPrimary" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.04" />
            <stop offset="45%" stopColor="#22D3EE" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0891B2" stopOpacity="0.04" />
          </linearGradient>
          <linearGradient id="scArcSecondary" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.03" />
            <stop offset="55%" stopColor="#22D3EE" stopOpacity="0.17" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.04" />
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
        <circle cx="701" cy="136" r="2.6" fill="#67E8F9" opacity="0.8" />

        {/* Arc 1 @ -8°: (793, 364) */}
        <circle cx="793" cy="364" r="10" fill="url(#scNodeGlow)" />
        <circle cx="793" cy="364" r="2.8" fill="#22D3EE" opacity="0.85" />

        {/* Arc 2 @ +6°: (638, 587) */}
        <circle cx="638" cy="587" r="9.5" fill="url(#scNodeGlow)" />
        <circle cx="638" cy="587" r="2.7" fill="#22D3EE" opacity="0.82" />

        {/* Arc 2 @ +26°: (595, 735) */}
        <circle cx="595" cy="735" r="8" fill="url(#scNodeGlow)" />
        <circle cx="595" cy="735" r="2.2" fill="#67E8F9" opacity="0.75" />

        {/* Arc 1 @ +30°: (730, 689) */}
        <circle cx="730" cy="689" r="6.5" fill="url(#scNodeGlow)" opacity="0.55" />
        <circle cx="730" cy="689" r="2" fill="#3B82F6" opacity="0.7" />

        {/* Arc 3 @ -57°: (894, 83) */}
        <circle cx="894" cy="83" r="8" fill="url(#scNodeGlow)" opacity="0.6" />
        <circle cx="894" cy="83" r="2.2" fill="#67E8F9" opacity="0.75" />
      </svg>

      {/* Monochrome silhouette watermark of stripped SchoolChakra student figure + arrow (quiet lower-left depth) */}
      <div className="hidden sm:block absolute bottom-[2%] lg:bottom-[3%] left-[2%] lg:left-[8%] xl:left-[12%] w-[270px] h-[270px] lg:w-[345px] lg:h-[345px]">
        {/* Very subtle radial teal glow behind the emblem for atmospheric depth */}
        <div
          className="absolute -inset-14 rounded-full blur-[56px]"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(14, 165, 198, 0.17) 0%, rgba(10, 116, 148, 0.08) 45%, rgba(4, 32, 52, 0) 74%)',
          }}
        />
        <div
          className="relative h-full w-full"
          style={{
            background:
              'linear-gradient(155deg, rgba(28, 128, 172, 0.22) 0%, rgba(16, 86, 128, 0.11) 56%, rgba(8, 52, 84, 0.03) 86%, rgba(8, 52, 84, 0) 100%)',
            opacity: 0.85,
            mixBlendMode: 'screen',
            maskImage: "url('/watermark_mark.png')",
            WebkitMaskImage: "url('/watermark_mark.png')",
            maskSize: 'contain',
            WebkitMaskSize: 'contain',
            maskRepeat: 'no-repeat',
            WebkitMaskRepeat: 'no-repeat',
            maskPosition: 'center',
            WebkitMaskPosition: 'center',
            transform:
              'perspective(800px) translateZ(-20px) rotateX(18deg) rotateY(16deg) rotateZ(-10deg)',
            transformOrigin: '38% 88%',
          }}
        />
      </div>
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 w-full max-w-[1280px] mx-auto px-5 pt-4 pb-5 sm:px-8 sm:py-8 lg:px-16 xl:px-20 lg:py-14 min-h-[100dvh] flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_440px] xl:grid-cols-[minmax(0,1fr)_448px] lg:gap-10 xl:gap-16 items-center lg:justify-center">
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
              className="h-8 w-8 sm:h-9 sm:w-9 lg:h-10 lg:w-10 object-contain flex-shrink-0"
              style={{
                filter:
                  'brightness(1.32) saturate(1.08) drop-shadow(0 0 8px rgba(34, 211, 238, 0.2))',
              }}
            />
            <Wordmark
              variant="dark"
              className="text-[0.9rem] sm:text-base lg:text-[1.08rem]"
              style={{ letterSpacing: '0.1em' }}
            />
          </div>

          {/* Hero Copy */}
          <div className="mt-4 sm:mt-8 lg:mt-14 text-center lg:text-left">
            <h1 className="text-[1.45rem] leading-[1.16] sm:text-4xl md:text-[2.65rem] lg:text-[2.5rem] xl:text-[3.25rem] font-bold tracking-[-0.028em] text-white">
              <span className="block">Your School.</span>
              <span className="block mt-0.5 sm:mt-1">
                Your{' '}
                <span className="text-[#16C5E6]">Connected</span>
                {' '}World.
              </span>
            </h1>
            <p className="mt-1.5 sm:mt-4 lg:mt-5 text-[0.8125rem] sm:text-base lg:text-[1.05rem] xl:text-[1.12rem] text-slate-300/85 font-normal max-w-md lg:max-w-lg mx-auto lg:mx-0 leading-relaxed">
              Where every school day matters.
            </p>
          </div>
        </section>

        {/* Right Sign-in Card */}
        <section className="w-full flex justify-center lg:justify-end my-auto lg:my-0 pb-2 sm:pb-0">
          <div className="w-full max-w-[448px] bg-white rounded-[22px] px-5 py-5 sm:px-9 sm:py-8 shadow-[0_28px_72px_-16px_rgba(0,0,0,0.55),0_0_0_1px_rgba(255,255,255,0.1)]">
            {/* Card Header */}
            <div className="flex flex-col items-center text-center">
              <h2 className="text-[1.35rem] sm:text-[1.7rem] font-bold text-[#0B192C] tracking-[-0.022em] leading-tight">
                Welcome Back
              </h2>
              <p className="mt-1 sm:mt-1.5 text-[0.8125rem] sm:text-[0.875rem] text-slate-500">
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
                  className="block text-[0.8125rem] font-semibold text-[#111E33] mb-1"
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
                      : 'border-slate-300 bg-white focus:ring-blue-500/25 focus:border-[#0B74DE]'
                  }`}
                  placeholder="Enter your ERP ID"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-[0.8125rem] font-semibold text-[#111E33] mb-1"
                >
                  Password
                </label>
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
                        : 'border-slate-300 bg-white focus:ring-blue-500/25 focus:border-[#0B74DE]'
                    }`}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex items-center justify-center w-11 text-slate-500 hover:text-slate-700 focus:outline-none focus-visible:text-[#0B74DE] transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-[18px] h-[18px]" strokeWidth={1.75} />
                    ) : (
                      <Eye className="w-[18px] h-[18px]" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-0.5 sm:pt-1 space-y-2.5 sm:space-y-3.5">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-10 flex justify-center items-center px-4 rounded-lg text-[0.9rem] font-semibold text-white transition-all transform active:scale-[0.99] hover:brightness-105 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#0B84DE] disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer shadow-[0_6px_18px_-4px_rgba(12,132,226,0.45)]"
                  style={{
                    background:
                      'linear-gradient(90deg, #1B5AE6 0%, #0C8FE3 52%, #05CBD9 100%)',
                  }}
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
                    className="group inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-slate-500 hover:text-slate-700 focus:outline-none focus-visible:underline transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0B74DE] transition-colors" strokeWidth={1.85} />
                    <span>
                      Need Help?{' '}
                      <span className="text-[#0B74DE] font-semibold group-hover:underline">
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
    </div>
  );
}

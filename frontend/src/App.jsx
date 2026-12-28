import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import ProtectedRoute from './components/layout/ProtectedRoute';
import ErrorBoundary from './components/ui/ErrorBoundary';
import { DashboardSkeleton } from './components/ui/Skeleton';
import SeoHead from './components/SeoHead';
import useAuthStore from './store/authStore';
import { getSafeRedirectPath } from './lib/sanitizeRedirect';

const Layout = lazy(() => import('./components/layout/Layout'));
const LazyUserGuide = lazy(() => import('./pages/UserGuide'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));
const RevokeEmailChange = lazy(() => import('./pages/RevokeEmailChange'));

const SuperAdminDashboard = lazy(() => import('./pages/super-admin/SuperAdminDashboard'));
const SchoolsManagement = lazy(() => import('./pages/super-admin/SchoolsManagement'));
const SchoolDetail = lazy(() => import('./pages/super-admin/SchoolDetail'));
const BugReports = lazy(() => import('./pages/super-admin/BugReports'));
const SuperAdminProfile = lazy(() => import('./pages/super-admin/SuperAdminProfile'));
const SuperAdminManagement = lazy(() => import('./pages/super-admin/SuperAdminManagement'));
const SubscriptionPlans = lazy(() => import('./pages/super-admin/SubscriptionPlans'));
const FeaturesRegistry = lazy(() => import('./pages/super-admin/FeaturesRegistry'));
const PlanFeatures = lazy(() => import('./pages/super-admin/PlanFeatures'));
const SubscriptionCatalog = lazy(() => import('./pages/super-admin/SubscriptionCatalog'));
const GlobalFeatureFlags = lazy(() => import('./pages/super-admin/GlobalFeatureFlags'));
const BillingManagement = lazy(() => import('./pages/super-admin/BillingManagement'));
const Settings = lazy(() => import('./pages/admin/Settings'));
const UserManagement = lazy(() => import('./pages/admin/UserManagement'));
const AdminUserProfile = lazy(() => import('./pages/admin/AdminUserProfile'));
const BulkImport = lazy(() => import('./pages/admin/BulkImport'));
const AcademicCalendar = lazy(() => import('./pages/admin/AcademicCalendar'));

const Dashboard = lazy(() => import('./pages/dashboard'));
const Academics = lazy(() => import('./pages/Academics'));
const Attendance = lazy(() => import('./pages/Attendance'));
const Assignments = lazy(() => import('./pages/Assignments'));
const Fees = lazy(() => import('./pages/Fees'));
const Profile = lazy(() => import('./pages/Profile'));
const TimeTable = lazy(() => import('./pages/TimeTable'));
const Notifications = lazy(() => import('./pages/Notifications'));
const ReportsDashboard = lazy(() => import('./pages/reports/ReportsDashboard'));

const InvoicePage = lazy(() => import('./pages/InvoicePage'));
const PaymentReceiptPage = lazy(() => import('./pages/PaymentReceiptPage'));

const PageLoader = (
  <div className="min-h-screen flex items-center justify-center bg-canvas">
    <span className="w-9 h-9 border-3 border-blue-200 border-t-blue-600 rounded-full animate-spin"></span>
  </div>
);

const ContentLoader = <DashboardSkeleton />;

function DashboardRouter() {
  const user = useAuthStore(state => state.user);
  const location = useLocation();

  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;

  if (user.role === 'SUPER_ADMIN') {
    return <Navigate to="/super-admin" replace />;
  } else {
    return <Dashboard />;
  }
}

function PublicRoute({ children }) {
  const { user, isInitialized, fetchProfile } = useAuthStore();
  const location = useLocation();
  const hasStoredToken =
    typeof window !== 'undefined' && Boolean(window.localStorage?.getItem('token'));

  React.useEffect(() => {
    if (!isInitialized) {
      fetchProfile();
    }
  }, [isInitialized, fetchProfile]);

  if (hasStoredToken && !isInitialized) {
    return PageLoader;
  }

  if (user) {
    const rawFrom = location.state?.from
      ? `${location.state.from.pathname}${location.state.from.search || ''}`
      : new URLSearchParams(location.search).get('redirect');
    return <Navigate to={getSafeRedirectPath(rawFrom)} replace />;
  }
  return children;
}

function StudentsRouteRedirect() {
  const user = useAuthStore(state => state.user);
  if (user?.role === 'ADMIN') return <Navigate to="/admin/users" replace />;
  if (user?.role === 'ACCOUNTS') return <Navigate to="/fees" replace />;
  return <Navigate to="/academics" replace />;
}

export function ClientOnlyToaster() {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <Toaster
      position="top-center"
      toastOptions={{
        classNames: {
          toast: 'border shadow-elevated rounded-xl flex gap-2 items-center w-full bg-surface border-hairline text-ink',
          title: 'font-medium text-sm',
          description: 'text-sm opacity-90',
          error: 'bg-red-50 border-red-200 text-red-900',
          success: 'bg-emerald-50 border-emerald-200 text-emerald-900',
          warning: 'bg-amber-50 border-amber-200 text-amber-900',
          info: 'bg-blue-50 border-blue-200 text-blue-900',
        },
      }}
    />
  );
}

export function AppRoutes({ UserGuideComponent = LazyUserGuide }) {
  const GuideView = UserGuideComponent;

  return (
    <>
      <SeoHead />
      <Routes>
        <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
        <Route
          path="/reset-password"
          element={
            <Suspense fallback={PageLoader}>
              <ResetPassword />
            </Suspense>
          }
        />
        <Route
          path="/verify-email"
          element={
            <Suspense fallback={PageLoader}>
              <VerifyEmail />
            </Suspense>
          }
        />
        <Route
          path="/revoke-email-change"
          element={
            <Suspense fallback={PageLoader}>
              <RevokeEmailChange />
            </Suspense>
          }
        />
        <Route
          path="/user-guide"
          element={
            <Suspense fallback={PageLoader}>
              <GuideView defaultModuleId="home" />
            </Suspense>
          }
        />
        <Route path="/user-guide/home" element={<Navigate to="/user-guide/" replace />} />
        <Route
          path="/user-guide/:moduleId"
          element={
            <Suspense fallback={PageLoader}>
              <GuideView />
            </Suspense>
          }
        />

        <Route path="/" element={<ProtectedRoute />}>
          <Route
            element={
              <Suspense fallback={PageLoader}>
                <Layout />
              </Suspense>
            }
          >
            <Route
              index
              element={
                <Suspense fallback={ContentLoader}>
                  <DashboardRouter />
                </Suspense>
              }
            />

            {/* Phase 2: Super Admin & Admin routes */}
            <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN']} />}>
              <Route path="super-admin" element={<Suspense fallback={ContentLoader}><SuperAdminDashboard /></Suspense>} />
              <Route path="super-admin/schools" element={<Suspense fallback={ContentLoader}><SchoolsManagement /></Suspense>} />
              <Route path="super-admin/schools/:id" element={<Suspense fallback={ContentLoader}><SchoolDetail /></Suspense>} />
              <Route path="super-admin/bugs" element={<Suspense fallback={ContentLoader}><BugReports /></Suspense>} />
              <Route path="super-admin/profile" element={<Suspense fallback={ContentLoader}><SuperAdminProfile /></Suspense>} />
              <Route path="super-admin/managers" element={<Suspense fallback={ContentLoader}><SuperAdminManagement /></Suspense>} />
              <Route path="super-admin/plans" element={<Suspense fallback={ContentLoader}><SubscriptionPlans /></Suspense>} />
              <Route path="super-admin/features" element={<Suspense fallback={ContentLoader}><FeaturesRegistry /></Suspense>} />
              <Route path="super-admin/plans/:planId/features" element={<Suspense fallback={ContentLoader}><PlanFeatures /></Suspense>} />
              <Route path="super-admin/catalog" element={<Suspense fallback={ContentLoader}><SubscriptionCatalog /></Suspense>} />
              <Route path="super-admin/billing" element={<Suspense fallback={ContentLoader}><BillingManagement /></Suspense>} />
              <Route path="super-admin/global-flags" element={<Suspense fallback={ContentLoader}><GlobalFeatureFlags /></Suspense>} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
              <Route path="admin/settings" element={<Suspense fallback={ContentLoader}><Settings /></Suspense>} />
              <Route path="admin/users" element={<Suspense fallback={ContentLoader}><UserManagement /></Suspense>} />
              <Route path="admin/users/:id" element={<Suspense fallback={ContentLoader}><AdminUserProfile /></Suspense>} />
              <Route path="admin/import" element={<Suspense fallback={ContentLoader}><BulkImport /></Suspense>} />
              <Route path="admin/academic-calendar" element={<Suspense fallback={ContentLoader}><AcademicCalendar /></Suspense>} />
            </Route>

            {/* Phase 3 & 4 routes */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'ACCOUNTS']} />}>
              <Route path="students" element={<StudentsRouteRedirect />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'STUDENT']} />}>
              <Route path="academics" element={<Suspense fallback={ContentLoader}><Academics /></Suspense>} />
              <Route path="attendance" element={<Suspense fallback={ContentLoader}><Attendance /></Suspense>} />
              <Route path="assignments" element={<Suspense fallback={ContentLoader}><Assignments /></Suspense>} />
              <Route path="timetable" element={<Suspense fallback={ContentLoader}><TimeTable /></Suspense>} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'ACCOUNTS', 'STUDENT']} />}>
              <Route path="fees" element={<Suspense fallback={ContentLoader}><Fees /></Suspense>} />
              <Route path="invoices/:invoiceId" element={<Suspense fallback={ContentLoader}><InvoicePage /></Suspense>} />
              <Route path="payments/:paymentId" element={<Suspense fallback={ContentLoader}><PaymentReceiptPage /></Suspense>} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'ACCOUNTS']} />}>
              <Route path="reports" element={<Suspense fallback={ContentLoader}><ReportsDashboard /></Suspense>} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'ACCOUNTS', 'STUDENT']} />}>
              <Route path="profile" element={<Suspense fallback={ContentLoader}><Profile /></Suspense>} />
            </Route>
            <Route path="notifications" element={<Suspense fallback={ContentLoader}><Notifications /></Suspense>} />
          </Route>
        </Route>

        {/* Fallback 404 Route */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}

function App({ preloadedUserGuide }) {
  return (
    <ErrorBoundary>
      <ClientOnlyToaster />
      <Router>
        <AppRoutes UserGuideComponent={preloadedUserGuide || LazyUserGuide} />
      </Router>
    </ErrorBoundary>
  );
}

export default App;

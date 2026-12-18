import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import Layout from './components/layout/Layout';
import Login from './pages/Login';
import ProtectedRoute from './components/layout/ProtectedRoute';
import ErrorBoundary from './components/ui/ErrorBoundary';
import useAuthStore from './store/authStore';
import { getSafeRedirectPath } from './lib/sanitizeRedirect';

import SuperAdminDashboard from './pages/super-admin/SuperAdminDashboard';
import SchoolsManagement from './pages/super-admin/SchoolsManagement';
import SchoolDetail from './pages/super-admin/SchoolDetail';
import BugReports from './pages/super-admin/BugReports';
import SuperAdminProfile from './pages/super-admin/SuperAdminProfile';
import SuperAdminManagement from './pages/super-admin/SuperAdminManagement';
import SubscriptionPlans from './pages/super-admin/SubscriptionPlans';
import FeaturesRegistry from './pages/super-admin/FeaturesRegistry';
import PlanFeatures from './pages/super-admin/PlanFeatures';
import SubscriptionCatalog from './pages/super-admin/SubscriptionCatalog';
import GlobalFeatureFlags from './pages/super-admin/GlobalFeatureFlags';
import BillingManagement from './pages/super-admin/BillingManagement';
import Settings from './pages/admin/Settings';
import UserManagement from './pages/admin/UserManagement';
import AdminUserProfile from './pages/admin/AdminUserProfile';
import BulkImport from './pages/admin/BulkImport';
import AcademicCalendar from './pages/admin/AcademicCalendar';

import Dashboard from './pages/dashboard';
import Academics from './pages/Academics';
import Attendance from './pages/Attendance';
import Assignments from './pages/Assignments';
import Fees from './pages/Fees';
import Profile from './pages/Profile';
import TimeTable from './pages/TimeTable';
import Notifications from './pages/Notifications';
import ReportsDashboard from './pages/reports/ReportsDashboard';

const InvoicePage = lazy(() => import('./pages/InvoicePage'));
const PaymentReceiptPage = lazy(() => import('./pages/PaymentReceiptPage'));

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
  
  React.useEffect(() => {
    if (!isInitialized) {
      fetchProfile();
    }
  }, [isInitialized, fetchProfile]);

  if (!isInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <span className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></span>
      </div>
    );
  }

  if (user) {
    const rawFrom = location.state?.from
      ? `${location.state.from.pathname}${location.state.from.search || ''}`
      : new URLSearchParams(location.search).get('redirect');
    return <Navigate to={getSafeRedirectPath(rawFrom)} replace />;
  }
  return children;
}

import UserGuide from './pages/UserGuide';
import NotFound from './pages/NotFound';

function StudentsRouteRedirect() {
  const user = useAuthStore(state => state.user);
  if (user?.role === 'ADMIN') return <Navigate to="/admin/users" replace />;
  if (user?.role === 'ACCOUNTS') return <Navigate to="/fees" replace />;
  return <Navigate to="/academics" replace />;
}

function App() {
  return (
    <ErrorBoundary>
      <Toaster 
        position="top-center"
        toastOptions={{
          classNames: {
            toast: 'border shadow-lg rounded-xl flex gap-2 items-center w-full',
            title: 'font-medium text-sm',
            description: 'text-sm opacity-90',
            error: 'bg-red-50 border-red-200 text-red-800',
            success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
            warning: 'bg-amber-50 border-amber-200 text-amber-800',
            info: 'bg-blue-50 border-blue-200 text-blue-800',
          }
        }}
      />
      <Router>
      <Routes>
        <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
        <Route path="/user-guide" element={<UserGuide />} />
        
        <Route path="/" element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route index element={<DashboardRouter />} />
            
            {/* Phase 2: Super Admin & Admin routes */}
            <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN']} />}>
              <Route path="super-admin" element={<SuperAdminDashboard />} />
              <Route path="super-admin/schools" element={<SchoolsManagement />} />
              <Route path="super-admin/schools/:id" element={<SchoolDetail />} />
              <Route path="super-admin/bugs" element={<BugReports />} />
              <Route path="super-admin/profile" element={<SuperAdminProfile />} />
              <Route path="super-admin/managers" element={<SuperAdminManagement />} />
              <Route path="super-admin/plans" element={<SubscriptionPlans />} />
              <Route path="super-admin/features" element={<FeaturesRegistry />} />
              <Route path="super-admin/plans/:planId/features" element={<PlanFeatures />} />
              <Route path="super-admin/catalog" element={<SubscriptionCatalog />} />
              <Route path="super-admin/billing" element={<BillingManagement />} />
              <Route path="super-admin/global-flags" element={<GlobalFeatureFlags />} />
            </Route>
            
            <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
              <Route path="admin/settings" element={<Settings />} />
              <Route path="admin/users" element={<UserManagement />} />
              <Route path="admin/users/:id" element={<AdminUserProfile />} />
              <Route path="admin/import" element={<BulkImport />} />
              <Route path="admin/academic-calendar" element={<AcademicCalendar />} />
            </Route>

            {/* Phase 3 & 4 routes */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'ACCOUNTS']} />}>
              <Route path="students" element={<StudentsRouteRedirect />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'STUDENT']} />}>
              <Route path="academics" element={<Academics />} />
              <Route path="attendance" element={<Attendance />} />
              <Route path="assignments" element={<Assignments />} />
              <Route path="timetable" element={<TimeTable />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'ACCOUNTS', 'STUDENT']} />}>
              <Route path="fees" element={<Fees />} />
              <Route
                path="invoices/:invoiceId"
                element={
                  <Suspense
                    fallback={
                      <div className="flex items-center justify-center min-h-[60vh]">
                        <span className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
                      </div>
                    }
                  >
                    <InvoicePage />
                  </Suspense>
                }
              />
              <Route
                path="payments/:paymentId"
                element={
                  <Suspense
                    fallback={
                      <div className="flex items-center justify-center min-h-[60vh]">
                        <span className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
                      </div>
                    }
                  >
                    <PaymentReceiptPage />
                  </Suspense>
                }
              />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'ACCOUNTS']} />}>
              <Route path="reports" element={<ReportsDashboard />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'ACCOUNTS', 'STUDENT']} />}>
              <Route path="profile" element={<Profile />} />
            </Route>
            <Route path="notifications" element={<Notifications />} />
          </Route>
        </Route>
        
        {/* Fallback 404 Route */}
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Router>
    </ErrorBoundary>
  );
}

export default App;

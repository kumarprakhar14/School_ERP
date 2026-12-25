import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuthStore from '../../store/authStore';

export default function ProtectedRoute({ allowedRoles }) {
  const { user, isInitialized, isLoggingOut, fetchProfile } = useAuthStore();
  const location = useLocation();

  useEffect(() => {
    if (!isInitialized) {
      fetchProfile();
    }
  }, [isInitialized, fetchProfile]);

  if (!isInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <span className="w-9 h-9 border-3 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        state={isLoggingOut ? undefined : { from: location }}
        replace
      />
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="p-8 text-center bg-surface border border-hairline rounded-2xl max-w-md mx-auto mt-12">
        <h2 className="font-heading text-xl font-bold text-red-700">Access Denied</h2>
        <p className="text-sm text-ink-muted mt-2">You do not have permission to view this page.</p>
      </div>
    );
  }

  return <Outlet />;
}

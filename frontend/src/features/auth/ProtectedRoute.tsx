import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import { Button, Card } from '@/components/common';
import type { UserRole } from '@/types/auth';
import { useAuth } from './auth-context';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: readonly UserRole[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FCFAF2] px-4">
        <Card className="p-6 border border-[#E5E0D0] bg-white text-center">
          <p className="text-sm font-medium text-[#1E3D33]">Verifying your session...</p>
        </Card>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to={ROUTES.login} state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center bg-[#FCFAF2] px-4">
        <Card className="max-w-md w-full p-6 border border-[#E5E0D0] bg-white space-y-4">
          <div className="inline-flex items-center rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
            Access Denied
          </div>
          <h1 className="text-xl font-bold text-[#1E3D33]">
            Administrative access required
          </h1>
          <p className="text-sm text-[#5A6B64]">
            Your account ({user.role}) does not have permission to view this area.
          </p>
          <div className="flex gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => window.history.back()}
            >
              Go Back
            </Button>
            <Button type="button" variant="ghost" onClick={logout}>
              Sign out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}

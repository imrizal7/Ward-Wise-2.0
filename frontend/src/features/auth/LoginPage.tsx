import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import { Button, Card, Input } from '@/components/common';
import { isAdminRole } from '@/types/auth';
import { useAuth } from './auth-context';

interface LocationState {
  from?: {
    pathname?: string;
    search?: string;
    hash?: string;
  };
}

export function LoginPage() {
  const { login, error, clearError, isLoading, isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? null;

  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    clearError();

    const trimmedIdentifier = emailOrUsername.trim();
    if (!trimmedIdentifier || !password) {
      setFormError('Please enter both your email/username and password.');
      return;
    }

    try {
      const authenticatedUser = await login({
        email_or_username: trimmedIdentifier,
        password,
      });

      const from = state?.from;
      const requestedPath = from?.pathname;
      if (requestedPath && requestedPath !== ROUTES.login) {
        const target = `${requestedPath}${from.search ?? ''}${from.hash ?? ''}`;
        navigate(target, { replace: true });
        return;
      }

      navigate(isAdminRole(authenticatedUser.role) ? ROUTES.admin : ROUTES.home, {
        replace: true,
      });
    } catch {
      // Error state is handled by AuthContext
    }
  };

  if (isAuthenticated && user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FCFAF2] px-4 py-10">
        <Card className="w-full max-w-md p-6 border border-[#E5E0D0] bg-white">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#1E3D33]/10 px-3 py-1 text-xs font-semibold text-[#1E3D33]">
              Signed in
            </div>
            <h1 className="text-xl font-bold text-[#1E3D33]">{user.full_name}</h1>
            <p className="text-sm text-[#4A5D55]">
              @{user.username} · Role: <span className="font-medium">{user.role}</span>
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              {isAdminRole(user.role) && (
                <Button
                  type="button"
                  onClick={() => navigate(ROUTES.admin)}
                  className="bg-[#1E3D33] text-[#FCFAF2] hover:bg-[#162E26]"
                >
                  Go to Admin Portal
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                onClick={() => navigate(ROUTES.home)}
              >
                Back to Home
              </Button>
              <Button type="button" variant="ghost" onClick={logout}>
                Sign out
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const displayedError = formError ?? error;

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FCFAF2] px-4 py-10">
      <Card className="w-full max-w-md p-6 sm:p-8 border border-[#E5E0D0] bg-white shadow-sm">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#1E3D33]/75">
            WardWise Authentication
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#1E3D33]">Sign in to WardWise</h1>
          <p className="mt-1 text-sm text-[#5A6B64]">
            Use your WardWise account credentials to continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            id="login-identifier"
            label="Email or Username"
            type="text"
            autoComplete="username"
            value={emailOrUsername}
            onChange={(e) => setEmailOrUsername(e.target.value)}
            placeholder="e.g. ward.official or user@wardwise.np"
            required
          />

          <Input
            id="login-password"
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide input' : 'Show input'}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="p-1 text-[#5A6B64] hover:text-[#1E3D33] focus:outline-none"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            }
            required
          />

          {displayedError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {displayedError}
            </div>
          )}

          <Button
            type="submit"
            disabled={isLoading}
            className="w-full bg-[#1E3D33] text-[#FCFAF2] hover:bg-[#162E26]"
          >
            {isLoading ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>
      </Card>
    </div>
  );
}

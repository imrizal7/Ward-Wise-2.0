import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import { Button, Card, Input } from '@/components/common';
import { authService } from '@/services/authService';
import { isAdminRole, type UserRole } from '@/types/auth';
import { useAuth } from './auth-context';

interface LocationState {
  from?: {
    pathname?: string;
    search?: string;
    hash?: string;
  };
}

type AuthMode = 'login' | 'register' | 'verify_otp' | 'forgot_password' | 'reset_password';

export function LoginPage() {
  const { login, register, verifyOtp, error, clearError, isLoading, isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? null;

  // Active view mode
  const [mode, setMode] = useState<AuthMode>('login');

  // Shared / Login state
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration state
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regMunicipality, setRegMunicipality] = useState('Dhulikhel');
  const [regWardNumber, setRegWardNumber] = useState('4');

  // OTP Verification state
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  // Password Reset state
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');

  // UI status messages
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const switchMode = (newMode: AuthMode) => {
    setMode(newMode);
    setFormError(null);
    setSuccessMessage(null);
    clearError();
  };

  const handlePostAuthRedirect = (authenticatedUser: { role?: UserRole | null }) => {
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
  };

  // Quick fill helper for review/demo evaluation
  const fillPersona = (identifier: string, pass: string) => {
    setEmailOrUsername(identifier);
    setPassword(pass);
    setFormError(null);
    clearError();
  };

  // 1. Handle Login
  const handleLoginSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMessage(null);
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
      handlePostAuthRedirect(authenticatedUser);
    } catch {
      // Handled by AuthContext error
    }
  };

  // 2. Handle Register
  const handleRegisterSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMessage(null);
    clearError();

    if (!regFullName.trim() || !regEmail.trim() || !regUsername.trim() || !regPassword) {
      setFormError('Please complete all required fields.');
      return;
    }

    if (regPassword.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }

    setIsSubmitting(true);
    try {
      const regPayload = {
        full_name: regFullName.trim(),
        email: regEmail.trim().toLowerCase(),
        username: regUsername.trim().toLowerCase(),
        password: regPassword,
        municipality: regMunicipality.trim() || undefined,
        ward_number: regWardNumber ? parseInt(regWardNumber, 10) : undefined,
      };

      if (register) {
        await register(regPayload);
      } else {
        await authService.register(regPayload);
      }

      setOtpEmail(regEmail.trim().toLowerCase());
      setCooldownSeconds(60);
      setSuccessMessage(
        `Account created! An 8-digit verification code has been dispatched to ${regEmail.trim()}. Check your inbox or the dev outbox console.`
      );
      setMode('verify_otp');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Registration failed. Please try again.';
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 3. Handle Verify OTP
  const handleVerifyOtpSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    clearError();

    const trimmedOtp = otpCode.trim();
    if (!otpEmail.trim() || !trimmedOtp) {
      setFormError('Please enter your email and the 8-digit verification code.');
      return;
    }

    if (trimmedOtp.length < 6) {
      setFormError('Verification code must be 8 digits.');
      return;
    }

    setIsSubmitting(true);
    try {
      const otpPayload = {
        email: otpEmail.trim().toLowerCase(),
        otp: trimmedOtp,
        purpose: 'registration',
      };
      const authenticatedUser = verifyOtp
        ? await verifyOtp(otpPayload)
        : (await authService.verifyOtp(otpPayload)).user;

      handlePostAuthRedirect(authenticatedUser);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Invalid or expired verification code.';
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Resend OTP
  const handleResendOtp = async () => {
    if (cooldownSeconds > 0) return;
    setFormError(null);
    clearError();

    try {
      const res = await authService.resendOtp({
        email: otpEmail.trim().toLowerCase(),
        purpose: 'registration',
      });
      setCooldownSeconds(60);
      setSuccessMessage(res.message || 'A new verification code has been sent.');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to resend code. Please wait.';
      setFormError(message);
    }
  };

  // 4. Handle Forgot Password Request
  const handleForgotPasswordSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    clearError();

    if (!resetEmail.trim()) {
      setFormError('Please enter your account email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authService.forgotPassword({
        email: resetEmail.trim().toLowerCase(),
      });
      setSuccessMessage(res.message || 'Verification code sent to your email.');
      setMode('reset_password');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Request failed. Please try again.';
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 5. Handle Reset Password Confirmation
  const handleResetPasswordSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    clearError();

    if (!resetEmail.trim() || !resetOtp.trim() || !resetNewPassword) {
      setFormError('Please enter your email, the 8-digit verification code, and your new password.');
      return;
    }

    if (resetNewPassword !== resetConfirmPassword) {
      setFormError('New passwords do not match.');
      return;
    }

    if (resetNewPassword.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authService.resetPasswordWithOtp({
        email: resetEmail.trim().toLowerCase(),
        otp: resetOtp.trim(),
        new_password: resetNewPassword,
      });
      setEmailOrUsername(resetEmail.trim().toLowerCase());
      setPassword('');
      setSuccessMessage(res.message || 'Password reset successfully! Please sign in.');
      setMode('login');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to reset password. Please check your verification code.';
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isAuthenticated && user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FCFAF2] px-4 py-10">
        <Card className="w-full max-w-md p-6 border border-[#E5E0D0] bg-white shadow-sm">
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
        {/* Brand Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1E3D33]/75">
              WardWise 2.0 Civic Portal
            </p>
            <span className="text-xs font-medium text-[#7A8881]">Nepal Gov</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-[#1E3D33]">
            {mode === 'login' && 'Sign in to WardWise'}
            {mode === 'register' && 'Citizen Registration'}
            {mode === 'verify_otp' && 'Verify Your Email'}
            {mode === 'forgot_password' && 'Reset Your Password'}
            {mode === 'reset_password' && 'Set New Password'}
          </h1>
          <p className="mt-1 text-sm text-[#5A6B64]">
            {mode === 'login' && 'Access community grievances, ward notices, and civic alerts.'}
            {mode === 'register' && 'Create your citizen account to engage with your local ward.'}
            {mode === 'verify_otp' && 'Enter the 8-digit verification code sent to your inbox.'}
            {mode === 'forgot_password' && 'Enter your registered email to receive an 8-digit code.'}
            {mode === 'reset_password' && 'Verify the code and choose a new password.'}
          </p>
        </div>

        {/* Success Alert */}
        {successMessage && (
          <div
            role="status"
            className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
          >
            {successMessage}
          </div>
        )}

        {/* Error Alert */}
        {displayedError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {displayedError}
          </div>
        )}

        {/* MODE 1: LOGIN */}
        {mode === 'login' && (
          <>
            <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
              <Input
                id="login-identifier"
                label="Email or Username"
                type="text"
                autoComplete="username"
                value={emailOrUsername}
                onChange={(e) => setEmailOrUsername(e.target.value)}
                placeholder="e.g. ramesh@example.com or ramesh_adhikari"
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

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => switchMode('forgot_password')}
                  className="font-medium text-[#1E3D33] hover:underline"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('verify_otp')}
                  className="text-[#4A5D55] hover:text-[#1E3D33] hover:underline"
                >
                  Verify existing OTP?
                </button>
              </div>

              <Button
                type="submit"
                disabled={isLoading}
                className="w-full bg-[#1E3D33] text-[#FCFAF2] hover:bg-[#162E26]"
              >
                {isLoading ? 'Signing in...' : 'Sign in'}
              </Button>
            </form>

            {/* Quick Demo Switcher */}
            <div className="mt-6 pt-5 border-t border-[#E5E0D0]">
              <p className="text-xs font-medium text-[#4A5D55] mb-2 text-center">
                Demo Quick-Fill:
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => fillPersona('ramesh@example.com', 'Password123!')}
                  className="rounded border border-[#E5E0D0] bg-[#FCFAF2] px-2 py-1.5 text-xs font-medium text-[#1E3D33] hover:bg-[#EFEAD8] transition-colors"
                >
                  Citizen
                </button>
                <button
                  type="button"
                  onClick={() => fillPersona('ward4@dhulikhel.gov.np', 'WardPass123!')}
                  className="rounded border border-[#E5E0D0] bg-[#FCFAF2] px-2 py-1.5 text-xs font-medium text-[#1E3D33] hover:bg-[#EFEAD8] transition-colors"
                >
                  Ward Officer
                </button>
                <button
                  type="button"
                  onClick={() => fillPersona('admin@wardwise.gov.np', 'AdminPass123!')}
                  className="rounded border border-[#E5E0D0] bg-[#FCFAF2] px-2 py-1.5 text-xs font-medium text-[#1E3D33] hover:bg-[#EFEAD8] transition-colors"
                >
                  Admin
                </button>
              </div>
            </div>

            <div className="mt-5 text-center text-sm text-[#4A5D55]">
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="font-semibold text-[#1E3D33] hover:underline"
              >
                Register as Citizen
              </button>
            </div>
          </>
        )}

        {/* MODE 2: REGISTER */}
        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-3" noValidate>
            <Input
              id="reg-fullname"
              label="Full Name"
              type="text"
              value={regFullName}
              onChange={(e) => setRegFullName(e.target.value)}
              placeholder="e.g. Sarita Thapa"
              required
            />

            <Input
              id="reg-email"
              label="Email Address"
              type="email"
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
              placeholder="e.g. sarita@wardwise.np"
              required
            />

            <Input
              id="reg-username"
              label="Username"
              type="text"
              value={regUsername}
              onChange={(e) => setRegUsername(e.target.value)}
              placeholder="e.g. sarita_thapa"
              required
            />

            <Input
              id="reg-password"
              label="Password (min 8 characters)"
              type="password"
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              placeholder="Choose a strong password"
              required
            />

            <div className="grid grid-cols-2 gap-3">
              <Input
                id="reg-municipality"
                label="Municipality"
                type="text"
                value={regMunicipality}
                onChange={(e) => setRegMunicipality(e.target.value)}
                placeholder="Dhulikhel"
              />
              <Input
                id="reg-ward"
                label="Ward Number"
                type="number"
                min="1"
                max="35"
                value={regWardNumber}
                onChange={(e) => setRegWardNumber(e.target.value)}
                placeholder="4"
              />
            </div>

            <Button
              type="submit"
              disabled={isSubmitting || isLoading}
              className="w-full bg-[#1E3D33] text-[#FCFAF2] hover:bg-[#162E26] mt-2"
            >
              {isSubmitting ? 'Registering...' : 'Register & Receive Code'}
            </Button>

            <div className="pt-2 text-center text-sm text-[#4A5D55]">
              Already registered?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-semibold text-[#1E3D33] hover:underline"
              >
                Sign in here
              </button>
            </div>
          </form>
        )}

        {/* MODE 3: VERIFY OTP */}
        {mode === 'verify_otp' && (
          <form onSubmit={handleVerifyOtpSubmit} className="space-y-4" noValidate>
            <Input
              id="otp-email"
              label="Registered Email"
              type="email"
              value={otpEmail}
              onChange={(e) => setOtpEmail(e.target.value)}
              placeholder="Enter your registered email"
              required
            />

            <div>
              <label htmlFor="otp-code" className="block text-sm font-medium text-[#1E3D33] mb-1">
                8-Digit Verification Code
              </label>
              <input
                id="otp-code"
                type="text"
                maxLength={8}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="12345678"
                className="w-full rounded-md border border-[#C5BFB0] bg-[#FCFAF2] px-4 py-3 text-center text-2xl font-bold tracking-[0.35em] text-[#1E3D33] focus:border-[#1E3D33] focus:outline-none"
                required
              />
              <p className="mt-1 text-xs text-[#7A8881]">
                Check your email inbox or development outbox log for the 8-digit OTP.
              </p>
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={cooldownSeconds > 0}
                className={`text-xs font-medium ${
                  cooldownSeconds > 0
                    ? 'text-[#7A8881] cursor-not-allowed'
                    : 'text-[#1E3D33] hover:underline'
                }`}
              >
                {cooldownSeconds > 0
                  ? `Resend code in ${cooldownSeconds}s`
                  : 'Resend Verification Code'}
              </button>
            </div>

            <Button
              type="submit"
              disabled={isSubmitting || isLoading}
              className="w-full bg-[#1E3D33] text-[#FCFAF2] hover:bg-[#162E26]"
            >
              {isSubmitting ? 'Verifying...' : 'Verify & Continue'}
            </Button>

            <div className="text-center text-sm text-[#4A5D55]">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-medium text-[#1E3D33] hover:underline"
              >
                &larr; Back to Sign In
              </button>
            </div>
          </form>
        )}

        {/* MODE 4: FORGOT PASSWORD */}
        {mode === 'forgot_password' && (
          <form onSubmit={handleForgotPasswordSubmit} className="space-y-4" noValidate>
            <Input
              id="reset-req-email"
              label="Account Email Address"
              type="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="e.g. citizen@wardwise.np"
              required
            />

            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-[#1E3D33] text-[#FCFAF2] hover:bg-[#162E26]"
            >
              {isSubmitting ? 'Sending Code...' : 'Send Password Reset Code'}
            </Button>

            <div className="text-center text-sm text-[#4A5D55]">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-medium text-[#1E3D33] hover:underline"
              >
                &larr; Back to Sign In
              </button>
            </div>
          </form>
        )}

        {/* MODE 5: RESET PASSWORD */}
        {mode === 'reset_password' && (
          <form onSubmit={handleResetPasswordSubmit} className="space-y-3" noValidate>
            <Input
              id="reset-confirm-email"
              label="Account Email"
              type="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="Enter your registered email"
              required
            />

            <div>
              <label htmlFor="reset-otp" className="block text-sm font-medium text-[#1E3D33] mb-1">
                8-Digit Reset Code
              </label>
              <input
                id="reset-otp"
                type="text"
                maxLength={8}
                value={resetOtp}
                onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="12345678"
                className="w-full rounded-md border border-[#C5BFB0] bg-[#FCFAF2] px-4 py-2 text-center text-xl font-bold tracking-[0.25em] text-[#1E3D33] focus:border-[#1E3D33] focus:outline-none"
                required
              />
            </div>

            <Input
              id="reset-new-password"
              label="New Password"
              type="password"
              value={resetNewPassword}
              onChange={(e) => setResetNewPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
            />

            <Input
              id="reset-confirm-password"
              label="Confirm New Password"
              type="password"
              value={resetConfirmPassword}
              onChange={(e) => setResetConfirmPassword(e.target.value)}
              placeholder="Confirm your new password"
              required
            />

            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-[#1E3D33] text-[#FCFAF2] hover:bg-[#162E26] mt-2"
            >
              {isSubmitting ? 'Updating...' : 'Set New Password'}
            </Button>

            <div className="text-center text-sm text-[#4A5D55]">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-medium text-[#1E3D33] hover:underline"
              >
                &larr; Back to Sign In
              </button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}

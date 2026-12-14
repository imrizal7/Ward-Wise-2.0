import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ApiError,
  clearStoredAccessToken,
  getStoredAccessToken,
  registerUnauthorizedHandler,
} from '@/services/apiClient';
import { authService } from '@/services/authService';
import type {
  AuthUser,
  LoginCredentials,
  RegisterCredentials,
  VerifyOtpPayload,
} from '@/types/auth';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredAccessToken()));
  const [error, setError] = useState<string | null>(null);

  const logout = useCallback(() => {
    authService.logout();
    setUser(null);
    setError(null);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null);
      setIsLoading(false);
    });
    return () => registerUnauthorizedHandler(null);
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    if (!getStoredAccessToken()) {
      setUser(null);
      setIsLoading(false);
      return null;
    }

    setIsLoading(true);
    try {
      const currentUser = await authService.getCurrentUser();
      setUser(currentUser);
      setError(null);
      return currentUser;
    } catch (err) {
      clearStoredAccessToken();
      setUser(null);
      if (err instanceof ApiError && err.status === 401) {
        setError('Session expired. Please sign in again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to verify session.');
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (getStoredAccessToken()) {
      void refreshUser();
    }
  }, [refreshUser]);

  const login = useCallback(async (credentials: LoginCredentials): Promise<AuthUser> => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await authService.login(credentials);
      setUser(response.user);
      return response.user;
    } catch (err) {
      clearStoredAccessToken();
      setUser(null);
      const message =
        err instanceof Error ? err.message : 'Invalid credentials. Please try again.';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(
    async (credentials: RegisterCredentials): Promise<AuthUser> => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await authService.register(credentials);
        if (response.user.is_verified) {
          setUser(response.user);
        }
        return response.user;
      } catch (err) {
        clearStoredAccessToken();
        setUser(null);
        const message =
          err instanceof Error ? err.message : 'Registration failed. Please try again.';
        setError(message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const verifyOtp = useCallback(
    async (payload: VerifyOtpPayload): Promise<AuthUser> => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await authService.verifyOtp(payload);
        setUser(response.user);
        return response.user;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'OTP verification failed. Please try again.';
        setError(message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      error,
      login,
      register,
      verifyOtp,
      logout,
      refreshUser,
      clearError,
    }),
    [user, isLoading, error, login, register, verifyOtp, logout, refreshUser, clearError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

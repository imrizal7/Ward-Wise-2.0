import { createContext, useContext } from 'react';
import type { AuthContextValue } from '@/types/auth';

const DEFAULT_AUTH_STATE: AuthContextValue = {
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
  login: async () => {
    throw new Error('AuthProvider is required for login');
  },
  logout: () => {},
  refreshUser: async () => null,
  clearError: () => {},
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  return ctx ?? DEFAULT_AUTH_STATE;
}

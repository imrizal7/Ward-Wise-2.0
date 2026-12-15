export type UserRole =
  | 'citizen'
  | 'ward_official'
  | 'municipality_admin'
  | 'super_admin';

export const ADMIN_ROLES: readonly UserRole[] = [
  'ward_official',
  'municipality_admin',
  'super_admin',
] as const;

export function isAdminRole(role?: UserRole | null): boolean {
  return role != null && ADMIN_ROLES.includes(role);
}

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  full_name: string;
  avatar_url?: string | null;
  bio?: string | null;
  phone_number?: string | null;
  ward_number?: number | null;
  municipality?: string | null;
  district?: string | null;
  province?: string | null;
  role: UserRole;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface LoginCredentials {
  email_or_username: string;
  password: string;
}

export interface RegisterCredentials {
  email: string;
  username: string;
  password: string;
  full_name: string;
  ward_number: number;
  municipality: string;
  district: string;
  province: string;
}

export interface RegistrationResponse {
  message: string;
  email: string;
  user: AuthUser;
}

export interface VerifyOtpPayload {
  email: string;
  otp: string;
  purpose?: string;
}

export interface ResendOtpPayload {
  email: string;
  purpose?: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordWithOtpPayload {
  email: string;
  otp: string;
  new_password: string;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

export interface AuthContextValue extends AuthState {
  login: (credentials: LoginCredentials) => Promise<AuthUser>;
  register?: (credentials: RegisterCredentials) => Promise<RegistrationResponse>;
  verifyOtp?: (payload: VerifyOtpPayload) => Promise<AuthUser>;
  logout: () => void;
  refreshUser: () => Promise<AuthUser | null>;
  clearError: () => void;
}

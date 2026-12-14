import type {
  AuthTokenResponse,
  AuthUser,
  ForgotPasswordPayload,
  LoginCredentials,
  RegisterCredentials,
  ResendOtpPayload,
  ResetPasswordWithOtpPayload,
  VerifyOtpPayload,
} from '@/types/auth';
import {
  apiClient,
  clearStoredAccessToken,
  getStoredAccessToken,
  setStoredAccessToken,
} from './apiClient';

export const authService = {
  async login(credentials: LoginCredentials): Promise<AuthTokenResponse> {
    const response = await apiClient.post<AuthTokenResponse>(
      '/auth/login',
      credentials,
      { skipAuth: true },
    );
    setStoredAccessToken(response.access_token);
    return response;
  },

  async getCurrentUser(): Promise<AuthUser> {
    return apiClient.get<AuthUser>('/auth/me');
  },

  async register(credentials: RegisterCredentials): Promise<AuthTokenResponse> {
    const response = await apiClient.post<AuthTokenResponse>(
      '/auth/register',
      credentials,
      { skipAuth: true },
    );
    if (response.user?.is_verified && response.access_token) {
      setStoredAccessToken(response.access_token);
    }
    return response;
  },

  async verifyOtp(payload: VerifyOtpPayload): Promise<AuthTokenResponse> {
    const response = await apiClient.post<AuthTokenResponse>(
      '/auth/verify-otp',
      payload,
      { skipAuth: true },
    );
    if (response.access_token) {
      setStoredAccessToken(response.access_token);
    }
    return response;
  },

  async resendOtp(payload: ResendOtpPayload): Promise<{ message: string; email: string }> {
    return apiClient.post<{ message: string; email: string }>(
      '/auth/resend-otp',
      payload,
      { skipAuth: true },
    );
  },

  async forgotPassword(payload: ForgotPasswordPayload): Promise<{ message: string }> {
    return apiClient.post<{ message: string }>(
      '/auth/forgot-password',
      payload,
      { skipAuth: true },
    );
  },

  async resetPasswordWithOtp(payload: ResetPasswordWithOtpPayload): Promise<{ message: string }> {
    return apiClient.post<{ message: string }>(
      '/auth/reset-password',
      payload,
      { skipAuth: true },
    );
  },

  logout(): void {
    clearStoredAccessToken();
  },

  hasStoredToken(): boolean {
    return Boolean(getStoredAccessToken());
  },
};

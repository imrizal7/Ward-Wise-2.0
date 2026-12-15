import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';
import type { AuthUser } from '@/types/auth';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'user-1',
    email: 'user@wardwise.np',
    username: 'warduser',
    full_name: 'Ward User',
    role: 'citizen',
    is_active: true,
    is_verified: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Frontend Authentication & Admin Route Protection', () => {
  const fetchMock = vi.fn<typeof fetch>();

  let nextAuthHandler: ((url: string) => Response | Promise<Response>) | null = null;

  function mockNextAuthResponse(res: Response) {
    nextAuthHandler = () => res;
  }

  beforeEach(() => {
    window.localStorage.clear();
    window.history.pushState({}, '', '/');
    nextAuthHandler = null;
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/v1/auth/') && nextAuthHandler) {
        const handler = nextAuthHandler;
        nextAuthHandler = null;
        return handler(url);
      }
      if (url.includes('/api/v1/feed')) {
        return jsonResponse({ items: [] });
      }
      if (url.includes('/api/v1/notices/drafts')) {
        return jsonResponse({ items: [], total: 0, page: 1, limit: 20, pages: 1 });
      }
      if (
        url.includes('/api/v1/notices') ||
        url.includes('/api/v1/notifications') ||
        url.includes('/api/v1/hello-sarkar')
      ) {
        return jsonResponse([]);
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('supports successful login and redirects admin user to /admin', async () => {
    const adminUser = makeUser({
      id: 'admin-1',
      username: 'official1',
      full_name: 'Ward Official',
      role: 'ward_official',
    });

    mockNextAuthResponse(
      jsonResponse({
        access_token: 'jwt-token-123',
        token_type: 'bearer',
        user: adminUser,
      }),
    );

    window.history.pushState({}, '', '/login');
    render(<App />);

    fireEvent.change(screen.getByLabelText(/email or username/i), {
      target: { value: 'official1' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText(/administrative overview/i)).toBeInTheDocument();
    });
    expect(window.localStorage.getItem('wardwise.auth.token')).toBe('jwt-token-123');
  });

  it('displays error message on failed login and does not store token', async () => {
    mockNextAuthResponse(
      jsonResponse({ detail: 'Incorrect username or password' }, 401),
    );

    window.history.pushState({}, '', '/login');
    render(<App />);

    fireEvent.change(screen.getByLabelText(/email or username/i), {
      target: { value: 'baduser' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'wrongpass' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/incorrect username or password/i);
    });
    expect(window.localStorage.getItem('wardwise.auth.token')).toBeNull();
  });

  it('retrieves current user on startup when token is stored', async () => {
    const citizen = makeUser({ full_name: 'Sita Gurung', role: 'citizen' });
    window.localStorage.setItem('wardwise.auth.token', 'valid-token');
    mockNextAuthResponse(jsonResponse(citizen));

    window.history.pushState({}, '', '/login');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Sita Gurung')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/auth/me',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer valid-token',
        }),
      }),
    );
  });

  it('clears expired or invalid token and redirects /admin to /login', async () => {
    window.localStorage.setItem('wardwise.auth.token', 'expired-token');
    mockNextAuthResponse(jsonResponse({ detail: 'Could not validate credentials' }, 401));

    window.history.pushState({}, '', '/admin');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in to wardwise/i })).toBeInTheDocument();
    });
    expect(window.localStorage.getItem('wardwise.auth.token')).toBeNull();
  });

  it('logs out and clears stored token', async () => {
    const adminUser = makeUser({ full_name: 'Municipality Admin', role: 'municipality_admin' });
    window.localStorage.setItem('wardwise.auth.token', 'admin-token');
    mockNextAuthResponse(jsonResponse(adminUser));

    window.history.pushState({}, '', '/admin');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/administrative overview/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /sign out/i })[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in to wardwise/i })).toBeInTheDocument();
    });
    expect(window.localStorage.getItem('wardwise.auth.token')).toBeNull();
  });

  it('blocks citizen role from accessing /admin', async () => {
    const citizen = makeUser({ role: 'citizen' });
    window.localStorage.setItem('wardwise.auth.token', 'citizen-token');
    mockNextAuthResponse(jsonResponse(citizen));

    window.history.pushState({}, '', '/admin');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/administrative access required/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/administrative overview/i)).not.toBeInTheDocument();
  });

  it.each(['ward_official', 'municipality_admin', 'super_admin'] as const)(
    'allows authorized role %s to access /admin on direct route refresh',
    async (role) => {
      const adminUser = makeUser({ full_name: `Admin ${role}`, role });
      window.localStorage.setItem('wardwise.auth.token', 'valid-admin-token');
      mockNextAuthResponse(jsonResponse(adminUser));

      window.history.pushState({}, '', '/admin');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText(/administrative overview/i)).toBeInTheDocument();
      });
      expect(screen.getAllByText(new RegExp(`Admin ${role}`))[0]).toBeInTheDocument();
    },
  );

  it('renders /login standalone without dashboard navigation', async () => {
    window.history.pushState({}, '', '/login');
    render(<App />);

    expect(await screen.findByRole('heading', { name: /sign in to wardwise/i })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Left navigation')).not.toBeInTheDocument();
  });

  it('redirects unauthenticated users from / and /admin to /login without dashboard layout', async () => {
    window.history.pushState({}, '', '/');
    const firstRender = render(<App />);

    expect(await screen.findByRole('heading', { name: /sign in to wardwise/i })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument();
    firstRender.unmount();

    window.history.pushState({}, '', '/admin');
    render(<App />);

    expect(await screen.findByRole('heading', { name: /sign in to wardwise/i })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument();
  });

  it('redirects regular user to / by default when logging in directly at /login', async () => {
    const citizen = makeUser({ username: 'citizen1', full_name: 'Sita Gurung', role: 'citizen' });
    mockNextAuthResponse(
      jsonResponse({
        access_token: 'citizen-jwt-1',
        token_type: 'bearer',
        user: citizen,
      }),
    );

    window.history.pushState({}, '', '/login');
    render(<App />);

    fireEvent.change(screen.getByLabelText(/email or username/i), {
      target: { value: 'citizen1' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/');
      expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
    });
  });

  it('preserves originally requested URL across login redirect for regular users and admins', async () => {
    const citizen = makeUser({ username: 'citizen1', role: 'citizen' });
    mockNextAuthResponse(
      jsonResponse({
        access_token: 'citizen-jwt-2',
        token_type: 'bearer',
        user: citizen,
      }),
    );

    window.history.pushState({}, '', '/explore?tab=local');
    const citizenRender = render(<App />);

    expect(await screen.findByRole('heading', { name: /sign in to wardwise/i })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');

    fireEvent.change(screen.getByLabelText(/email or username/i), {
      target: { value: 'citizen1' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/explore');
      expect(window.location.search).toBe('?tab=local');
      expect(screen.getByRole('heading', { name: /^explore nepal$/i })).toBeInTheDocument();
    });
    citizenRender.unmount();

    window.localStorage.clear();
    const adminUser = makeUser({ username: 'official1', role: 'ward_official' });
    mockNextAuthResponse(
      jsonResponse({
        access_token: 'admin-jwt-2',
        token_type: 'bearer',
        user: adminUser,
      }),
    );

    window.history.pushState({}, '', '/admin?source=direct');
    render(<App />);

    expect(await screen.findByRole('heading', { name: /sign in to wardwise/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/email or username/i), {
      target: { value: 'official1' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/admin');
      expect(window.location.search).toBe('?source=direct');
      expect(screen.getByText(/administrative overview/i)).toBeInTheDocument();
    });
  });

  it('allows authenticated users to access citizen routes', async () => {
    const citizen = makeUser({ role: 'citizen' });
    window.localStorage.setItem('wardwise.auth.token', 'valid-citizen-token');
    mockNextAuthResponse(jsonResponse(citizen));

    window.history.pushState({}, '', '/explore');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^explore nepal$/i })).toBeInTheDocument();
    });
  });

  it('supports citizen registration and 8-digit OTP verification flow', async () => {
    window.history.pushState({}, '', '/login');
    render(<App />);

    expect(await screen.findByRole('heading', { name: /sign in to wardwise/i })).toBeInTheDocument();

    // 1. Switch to Register mode
    fireEvent.click(screen.getByRole('button', { name: /register as citizen/i }));
    expect(await screen.findByRole('heading', { name: /citizen registration/i })).toBeInTheDocument();

    // 2. Fill registration fields
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Bikash Rai' } });
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'bikash@wardwise.np' } });
    fireEvent.change(screen.getByLabelText(/^username/i), { target: { value: 'bikash_rai' } });
    fireEvent.change(screen.getByLabelText(/^password \(min 8 characters\)/i), { target: { value: 'Password123!' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'Password123!' } });
    fireEvent.change(screen.getByLabelText(/province/i), { target: { value: 'Bagmati' } });
    fireEvent.change(screen.getByLabelText(/district/i), { target: { value: 'Kavrepalanchok' } });
    fireEvent.change(screen.getByLabelText(/municipality/i), { target: { value: 'Dhulikhel' } });
    fireEvent.change(screen.getByLabelText(/ward number/i), { target: { value: '4' } });

    // Mock register response
    mockNextAuthResponse(
      jsonResponse({
        message: 'Registration successful. An 8-digit verification code has been sent to your email. Please verify your email to activate your account.',
        email: 'bikash@wardwise.np',
        user: makeUser({
          id: 'user-bikash',
          email: 'bikash@wardwise.np',
          username: 'bikash_rai',
          full_name: 'Bikash Rai',
          is_verified: false,
        }),
      }, 201),
    );

    fireEvent.click(screen.getByRole('button', { name: /register & receive code/i }));

    // 3. Verify OTP view appears
    expect(await screen.findByRole('heading', { name: /verify your email/i })).toBeInTheDocument();
    expect(screen.getByText(/account created! an 8-digit verification code has been dispatched/i)).toBeInTheDocument();

    // 4. Enter 8-digit OTP and submit
    fireEvent.change(screen.getByLabelText(/8-digit verification code/i), { target: { value: '12345678' } });

    mockNextAuthResponse(
      jsonResponse({
        access_token: 'verified-token',
        token_type: 'bearer',
        user: makeUser({
          id: 'user-bikash',
          email: 'bikash@wardwise.np',
          username: 'bikash_rai',
          full_name: 'Bikash Rai',
          is_verified: true,
        }),
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: /verify & continue/i }));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/');
    });
  });
});

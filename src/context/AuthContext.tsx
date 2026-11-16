import { createContext, useContext, useEffect, useState } from 'react';
import { devGetAdminToken } from '../api';
import type { AuthUser } from '../types';

interface AuthContextValue {
  token: string | null;
  user: AuthUser | null;
  login: (username: string, password: string, keepLoggedIn: boolean) => Promise<void>;
  logout: () => void;
  /** True after the API rejected our token — the login view uses it to explain the redirect. */
  sessionExpired: boolean;
  setFromToken: (token: string, username: string, isAdmin: boolean, communityEligible: boolean) => void;
}

const SESSION_EXPIRED_ERROR = 'Invalid or expired token';

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredUser(): AuthUser | null {
  try {
    const stored = localStorage.getItem('authUser');
    return stored ? (JSON.parse(stored) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('authToken'));
  const [user, setUser] = useState<AuthUser | null>(readStoredUser);
  const [sessionExpired, setSessionExpired] = useState(false);

  function setFromToken(newToken: string, username: string, isAdmin: boolean, communityEligible: boolean) {
    const authUser: AuthUser = { username, isAdmin, communityEligible };
    localStorage.setItem('authToken', newToken);
    localStorage.setItem('authUser', JSON.stringify(authUser));
    setToken(newToken);
    setUser(authUser);
    setSessionExpired(false);
  }

  async function login(username: string, password: string, keepLoggedIn: boolean) {
    const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, keepLoggedIn }),
    });
    const data = (await res.json()) as {
      token?: string;
      username?: string;
      isAdmin?: boolean;
      communityEligible?: boolean;
      error?: string;
    };
    if (!res.ok) throw new Error(data.error ?? 'Login failed');
    setFromToken(data.token!, data.username!, data.isAdmin ?? false, data.communityEligible ?? false);
  }

  function logout() {
    localStorage.removeItem('authToken');
    localStorage.removeItem('authUser');
    setToken(null);
    setUser(null);
  }

  // Every API call goes through fetch with the token in an Authorization header, so one wrapper
  // covers them all: it stores the sliding "keep me logged in" token the backend re-issues, and
  // clears a dead session so the app sends the user back to the login page.
  useEffect(() => {
    const originalFetch = window.fetch;
    window.fetch = async (input, init) => {
      const res = await originalFetch(input, init);
      const sentToken = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
        .get('Authorization')?.replace('Bearer ', '');
      // Ignore responses to requests sent with an older token (e.g. in flight across a re-login).
      if (!sentToken || sentToken !== localStorage.getItem('authToken')) return res;

      const refreshedToken = res.headers.get('X-Refreshed-Token');
      if (refreshedToken) {
        localStorage.setItem('authToken', refreshedToken);
        setToken(refreshedToken);
      } else if (res.status === 401) {
        const body = (await res.clone().json().catch(() => null)) as { error?: string } | null;
        if (body?.error === SESSION_EXPIRED_ERROR) {
          logout();
          setSessionExpired(true);
        }
      }
      return res;
    };
    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  // Dev convenience: skip the login screen by auto-signing in as a standing
  // admin account. Only fires when nobody is already signed in, so it never
  // clobbers a manual sign-in as a different (e.g. non-admin) test user.
  useEffect(() => {
    if (!import.meta.env.DEV || token) return;
    devGetAdminToken()
      .then((data) => setFromToken(data.token, data.username, data.isAdmin, data.communityEligible))
      .catch((err) => console.error('Dev auto-login failed:', err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthContext.Provider value={{ token, user, login, logout, sessionExpired, setFromToken }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- useAuth belongs with its Context/Provider, not split into its own file for HMR's sake
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

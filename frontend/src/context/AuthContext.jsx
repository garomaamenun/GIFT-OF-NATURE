import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../services/queries';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  const checkSession = useCallback(async () => {
    // Skip /auth/me on anonymous public visits when no session cookie exists.
    const hasSessionCookie = /(^| )csrf_token=/.test(document.cookie);
    if (!hasSessionCookie) {
      setAdmin(null);
      setLoading(false);
      return;
    }
    try {
      const me = await authApi.me();
      setAdmin(me);
    } catch {
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const login = useCallback(async (usernameOrEmail, password) => {
    const data = await authApi.login({
      username_or_email: usernameOrEmail,
      password,
    });
    setAdmin(data.admin);
    return data.admin;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAdmin(null);
    }
  }, []);

  const updateAdmin = useCallback((nextAdmin) => {
    setAdmin(nextAdmin);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        admin,
        loading,
        isAuthenticated: Boolean(admin),
        login,
        logout,
        updateAdmin,
        checkSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

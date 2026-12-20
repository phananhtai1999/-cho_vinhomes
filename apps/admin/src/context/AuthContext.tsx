import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiClient, tokenStorage } from '../api/client';

export interface AdminUser {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: string;
}

interface AuthContextValue {
  user: AdminUser | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ALLOWED_ADMIN_ROLES = new Set(['SUPER_ADMIN', 'MODERATOR']);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = tokenStorage.getAccess();
    if (!token) {
      setLoading(false);
      return;
    }
    apiClient
      .get<AdminUser>('/me')
      .then((res) => {
        if (!ALLOWED_ADMIN_ROLES.has(res.data.role)) {
          tokenStorage.clear();
          setUser(null);
        } else {
          setUser(res.data);
        }
      })
      .catch(() => {
        tokenStorage.clear();
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (identifier: string, password: string) => {
    const res = await apiClient.post<{
      accessToken: string;
      refreshToken: string;
      user: AdminUser;
    }>('/auth/login', { identifier, password, deviceInfo: 'Admin Web' });

    if (!ALLOWED_ADMIN_ROLES.has(res.data.user.role)) {
      try {
        await apiClient.post(
          '/auth/logout',
          { refreshToken: res.data.refreshToken },
          { headers: { Authorization: `Bearer ${res.data.accessToken}` } },
        );
      } catch {
        // best-effort cleanup
      }
      throw new Error('Tài khoản không có quyền Quản trị viên (SUPER_ADMIN / MODERATOR).');
    }

    tokenStorage.setTokens(res.data.accessToken, res.data.refreshToken);
    setUser(res.data.user);
  };

  const logout = async () => {
    const refreshToken = tokenStorage.getRefresh();
    try {
      await apiClient.post('/auth/logout', { refreshToken });
    } catch {
      // ignore logout network errors when clearing local session
    }
    tokenStorage.clear();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

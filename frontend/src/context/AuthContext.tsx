import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest, ApiUser, getAuthToken, setAuthToken } from '../services/api';

export type AuthUser = ApiUser;

export interface EmailSmtpStatus {
  smtpConfigured: boolean;
  host: string;
  port: number;
  senderMasked: string;
  setupHint: string;
}

interface AuthContextValue {
  user: ApiUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  emailStatus: EmailSmtpStatus | null;
  refreshEmailStatus: () => Promise<void>;
  loginWithPassword: (identifier: string, password: string) => Promise<void>;
  registerAccount: (payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    otp?: string;
    role: ApiUser['role'];
    village: string;
    district: string;
    state: string;
    ownershipType: ApiUser['ownershipType'];
    kisanId?: string;
  }) => Promise<void>;
  requestEmailOtp: (email: string, purpose?: 'login' | 'signup' | 'verify') => Promise<{ status: string; email: string; expires_in_minutes: number; message: string }>;
  verifyEmailOtp: (payload: {
    email: string;
    otp: string;
    name?: string;
    phone?: string;
    password?: string;
    role?: ApiUser['role'];
    village?: string;
    district?: string;
    state?: string;
    ownershipType?: ApiUser['ownershipType'];
  }) => Promise<void>;
  updateProfile: (partial: Partial<ApiUser>) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [emailStatus, setEmailStatus] = useState<EmailSmtpStatus | null>(null);

  const refreshEmailStatus = async () => {
    try {
      const s = await apiRequest<EmailSmtpStatus>('/auth/email-status');
      setEmailStatus(s);
    } catch {
      setEmailStatus(null);
    }
  };

  useEffect(() => {
    const hydrate = async () => {
      await refreshEmailStatus();
      const token = getAuthToken();
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await apiRequest<{ user: ApiUser }>('/auth/me');
        setUser(res.user);
      } catch {
        setAuthToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };
    hydrate();
  }, []);

  const loginWithPassword = async (identifier: string, password: string) => {
    const res = await apiRequest<{ token: string; user: ApiUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setAuthToken(res.token);
    setUser(res.user);
  };

  const registerAccount = async (payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    otp?: string;
    role: ApiUser['role'];
    village: string;
    district: string;
    state: string;
    ownershipType: ApiUser['ownershipType'];
    kisanId?: string;
  }) => {
    const res = await apiRequest<{ token: string; user: ApiUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    setUser(res.user);
  };

  const requestEmailOtp = async (email: string, purpose: 'login' | 'signup' | 'verify' = 'login') => {
    return apiRequest<{ status: string; email: string; expires_in_minutes: number; message: string }>('/auth/email/otp/request', {
      method: 'POST',
      body: JSON.stringify({ email, purpose }),
    });
  };

  const verifyEmailOtp = async (payload: {
    email: string;
    otp: string;
    name?: string;
    phone?: string;
    password?: string;
    role?: ApiUser['role'];
    village?: string;
    district?: string;
    state?: string;
    ownershipType?: ApiUser['ownershipType'];
  }) => {
    const res = await apiRequest<{ token: string; user: ApiUser }>('/auth/email/otp/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    setUser(res.user);
  };

  const updateProfile = async (partial: Partial<ApiUser>) => {
    const res = await apiRequest<{ user: ApiUser }>('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(partial),
    });
    setUser(res.user);
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {}
    setAuthToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        emailStatus,
        refreshEmailStatus,
        loginWithPassword,
        registerAccount,
        requestEmailOtp,
        verifyEmailOtp,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

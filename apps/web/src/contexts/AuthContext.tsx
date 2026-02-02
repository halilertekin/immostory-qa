'use client';

/**
 * Authentication Context
 * Manages user authentication state across the app
 */

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { api, authApi } from '@/lib/api';

interface User {
  id: string;
  email: string;
  name: string;
  role?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: {
    name: string;
    email: string;
    password: string;
    termsAccepted: boolean;
    privacyAccepted: boolean;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Load user on mount (client-side only)
  useEffect(() => {
    const loadUser = async () => {
      try {
        // Check if we're in browser environment
        if (typeof window === 'undefined') return;

        const token = localStorage.getItem('auth_token');
        if (token) {
          api.setToken(token);
          const userData = await authApi.me();
          setUser(userData);
        }
      } catch (error) {
        console.error('Failed to load user:', error);
        if (typeof window !== 'undefined') {
          localStorage.removeItem('auth_token');
        }
      } finally {
        setLoading(false);
      }
    };

    loadUser();
  }, []);

  const login = async (email: string, password: string) => {
    const response = await authApi.login(email, password);
    localStorage.setItem('auth_token', response.accessToken);
    localStorage.setItem('refresh_token', response.refreshToken);
    api.setToken(response.accessToken);

    const userData = await authApi.me();
    setUser(userData);
  };

  const register = async (data: {
    name: string;
    email: string;
    password: string;
    termsAccepted: boolean;
    privacyAccepted: boolean;
  }) => {
    const response = await authApi.register(data);
    localStorage.setItem('auth_token', response.accessToken);
    localStorage.setItem('refresh_token', response.refreshToken);
    api.setToken(response.accessToken);

    const userData = await authApi.me();
    setUser(userData);
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('refresh_token');
      api.clearToken();
      setUser(null);
    }
  };

  const refreshUser = async () => {
    try {
      const userData = await authApi.me();
      setUser(userData);
    } catch (error) {
      console.error('Failed to refresh user:', error);
      await logout();
    }
  };

  // Always render context provider, even during SSR
  // This prevents title and other head elements from being undefined
  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    // During SSR or if context is not available, return default values
    return {
      user: null,
      loading: true,
      login: async () => {},
      register: async () => {},
      logout: async () => {},
      refreshUser: async () => {},
    };
  }
  return context;
}

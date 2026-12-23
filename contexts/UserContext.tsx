'use client';

import { getApiUrl, safeJsonResponse } from "../utils/api";
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';

interface User {
  _id: string;
  id?: string; // Some API responses may use `id` instead of `_id`
  firstName?: string; // For regular users
  lastName?: string; // For regular users
  name?: string; // For workshops
  email: string;
  phone: string;
  status: boolean;
  role?: string;
  type?: string; // 'user' or 'workshop'
  workshopType?: string; // For workshops: 'mechanic', 'paint_vehicle', or 'mechanic_paint_inspector'
  adr?: string; // For workshops
  verfie?: boolean; // For workshops
  certifie?: boolean; // For workshops and users - certification status
  price_visite?: number | null; // For workshops - price for car visit
  price_visit_mec?: number | null; // For workshops - price for mechanic visit
  price_visit_paint?: number | null; // For workshops - price for paint visit
  locationLat?: number | null;
  locationLng?: number | null;
  locationFormattedAddress?: string | null;
  googlePlaceId?: string | null;
  locationCity?: string | null;
  locationRegion?: string | null;
  locationPostalCode?: string | null;
  locationCountry?: string | null;
  locationNeighborhood?: string | null;
  locationStreetLine?: string | null;
}

interface UserContextType {
  user: User | null;
  token: string | null;
  userType: string | null;
  userRole: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (token: string, user: User, type: string, role?: string) => void;
  /** Replace the access token (e.g. after a password change returns a fresh session). */
  updateToken: (token: string) => void;
  logout: () => void;
  updateUser: (userData: Partial<User>) => void;
  refreshUser: () => Promise<void>;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [userType, setUserType] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  const syncAuthCookies = (
    authToken: string,
    type: string | null,
    role: string | null,
  ) => {
    const maxAge = 7 * 24 * 60 * 60;
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    // The cookie is only a routing hint for proxy.ts (the API never reads cookies),
    // so it carries a marker, never the real token.
    void authToken;
    document.cookie = `token=1; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
    if (type) document.cookie = `userType=${type}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
    if (role) document.cookie = `userRole=${role}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
  };

  const parseStoredUser = (raw: string): User => {
    const parsed = JSON.parse(raw) as User;
    return {
      ...parsed,
      _id: String(parsed._id || parsed.id || ''),
    };
  };

  // Restore session from localStorage immediately, then refresh profile in background.
  useEffect(() => {
    let cancelled = false;

    const initAuth = async () => {
      try {
        const storedToken = localStorage.getItem('token');
        const storedUser = localStorage.getItem('user');
        const storedUserType = localStorage.getItem('userType');
        const storedUserRole = localStorage.getItem('userRole');

        if (!storedToken || !storedUser) {
          return;
        }

        const userFromStorage = parseStoredUser(storedUser);

        // Optimistic restore prevents refresh from briefly looking logged out.
        setToken(storedToken);
        setUser(userFromStorage);
        setUserType(storedUserType);
        setUserRole(storedUserRole);
        syncAuthCookies(storedToken, storedUserType, storedUserRole);

        try {
          const res = await fetch(getApiUrl('/api/auth/me'), {
            headers: {
              Authorization: `Bearer ${storedToken}`,
            },
          });

          if (cancelled) return;

          if (res.ok) {
            const data = await safeJsonResponse(res);
            if (data.ok && data.user) {
              const freshUser: User = {
                ...data.user,
                _id: String(data.user._id || data.user.id || ''),
              };
              const freshType = data.user.type || storedUserType;
              const freshRole = data.user.role || storedUserRole;

              setUser(freshUser);
              setUserType(freshType);
              setUserRole(freshRole);
              localStorage.setItem('user', JSON.stringify(freshUser));
              if (freshType) localStorage.setItem('userType', freshType);
              if (freshRole) localStorage.setItem('userRole', freshRole);
              syncAuthCookies(storedToken, freshType, freshRole);
            }
          } else if (res.status === 401 || res.status === 403) {
            clearAuth();
          }
        } catch (error) {
          console.error('Error verifying token:', error);
          // Keep stored session when backend is temporarily unreachable.
        }
      } catch (error) {
        console.error('Error initializing auth:', error);
        if (!cancelled) {
          clearAuth();
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    initAuth();

    return () => {
      cancelled = true;
    };
  }, []);

  const clearAuth = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('userType');
    localStorage.removeItem('userRole');
    document.cookie = 'token=; path=/; max-age=0';
    document.cookie = 'userType=; path=/; max-age=0';
    document.cookie = 'userRole=; path=/; max-age=0';
    setUser(null);
    setToken(null);
    setUserType(null);
    setUserRole(null);
  };

  const login = (newToken: string, newUser: User, type: string, role?: string) => {
    setToken(newToken);
    setUser(newUser);
    setUserType(type);
    setUserRole(role || 'client');

    // Store in localStorage
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(newUser));
    localStorage.setItem('userType', type);
    localStorage.setItem('userRole', role || 'client');

    syncAuthCookies(newToken, type, role || 'client');
  };

  const updateToken = (newToken: string) => {
    setToken(newToken);
    localStorage.setItem('token', newToken);
    syncAuthCookies(newToken, localStorage.getItem('userType'), localStorage.getItem('userRole'));
  };

  const logout = async () => {
    try {
      // Call logout API
      if (token) {
        await fetch(getApiUrl('/api/auth/logout'), {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }).catch(() => {
          // Ignore errors, logout will proceed anyway
        });
      }
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      clearAuth();
      router.push('/');
    }
  };

  const updateUser = (userData: Partial<User>) => {
    if (user) {
      const updatedUser = { ...user, ...userData };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
    }
  };

  const refreshUser = async () => {
    if (!token) return;

    try {
      const res = await fetch(getApiUrl('/api/auth/me'), {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (res.ok) {
        const data = await safeJsonResponse(res);
        if (data.user) {
          setUser(data.user);
          localStorage.setItem('user', JSON.stringify(data.user));
        }
      }
    } catch (error) {
      console.error('Error refreshing user:', error);
    }
  };

  const value: UserContextType = {
    user,
    token,
    userType,
    userRole,
    isLoading,
    isAuthenticated: !!token && !!user,
    login,
    updateToken,
    logout,
    updateUser,
    refreshUser,
  };

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser() {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}

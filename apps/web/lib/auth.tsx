"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { decodeUser, roleCanView, type AuthUser, type Role } from "./auth-core";

export type { AuthUser, Role } from "./auth-core";
export { decodeUser, roleCanView, roleLayouts } from "./auth-core";

type AuthContextValue = {
  isReady: boolean;
  token: string | null;
  user: AuthUser | null;
  login: (token: string, refreshToken?: string) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const STORAGE_KEY = "worksphere.accessToken";
const REFRESH_KEY = "worksphere.refreshToken";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";


export function AuthProvider({ children }: { children: ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    const decoded = stored ? decodeUser(stored) : null;
    if (decoded) {
      setToken(stored);
      setUser(decoded);
    } else if (stored) {
      localStorage.removeItem(STORAGE_KEY);
    }
    setIsReady(true);
  }, []);

  useEffect(() => {
    if (!token) return;
    const refresh = async () => {
      const refreshToken = localStorage.getItem(REFRESH_KEY);
      if (!refreshToken) return;
      try {
        const response = await fetch(`${API_URL}/api/v1/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!response.ok) throw new Error("refresh failed");
        const data = await response.json() as { accessToken: string; refreshToken: string };
        localStorage.setItem(STORAGE_KEY, data.accessToken);
        localStorage.setItem(REFRESH_KEY, data.refreshToken);
        setToken(data.accessToken);
        setUser(decodeUser(data.accessToken));
      } catch {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(REFRESH_KEY);
        setToken(null);
        setUser(null);
      }
    };
    const timeout = window.setTimeout(refresh, 12 * 60 * 1000);
    return () => window.clearTimeout(timeout);
  }, [token]);

  const login = (newToken: string, refreshToken?: string) => {
    const decoded = decodeUser(newToken);
    if (!decoded) throw new Error("The sign-in response contained an invalid access token");
    localStorage.setItem(STORAGE_KEY, newToken);
    if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
    setToken(newToken);
    setUser(decoded);
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    if (refreshToken) {
      try {
        await fetch(`${API_URL}/api/v1/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
      } catch {
        // Local sign-out remains safe when the API is unavailable.
      }
    }
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(REFRESH_KEY);
    setToken(null);
    setUser(null);
  };

  return <AuthContext.Provider value={{ isReady, token, user, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}

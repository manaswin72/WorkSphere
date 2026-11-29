"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { decodeUser, roleCanView, type AuthUser, type Role } from "./auth-core";

export type { AuthUser, Role } from "./auth-core";
export { decodeUser, roleCanView, roleLayouts } from "./auth-core";

type AuthContextValue = {
  isReady: boolean;
  token: string | null;
  user: AuthUser | null;
  login: (token: string) => void;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const STORAGE_KEY = "worksphere.accessToken";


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

  const login = (newToken: string) => {
    const decoded = decodeUser(newToken);
    if (!decoded) throw new Error("The sign-in response contained an invalid access token");
    localStorage.setItem(STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(decoded);
  };

  const logout = () => {
    localStorage.removeItem(STORAGE_KEY);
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

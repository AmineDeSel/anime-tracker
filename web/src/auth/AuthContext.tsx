import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setUnauthorizedHandler } from "../api";

export interface User {
  username: string;
}

interface AuthState {
  /** undefined tant qu'on ne sait pas encore si une session existe. */
  user: User | null | undefined;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    // Au chargement de l'app : y a-t-il déjà une session (cookie) ?
    api<{ user: User }>("/auth/me")
      .then((data) => setUser(data.user))
      // 401 (pas de session) ou API injoignable : on affiche l'app en visiteur.
      .catch(() => setUser(null));
    // Toute réponse 401 ultérieure déconnecte l'interface (RG-04).
    setUnauthorizedHandler(() => setUser(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const data = await api<{ user: User }>("/auth/login", { method: "POST", body: { username, password } });
    setUser(data.user);
  }, []);

  const register = useCallback(async (username: string, password: string) => {
    const data = await api<{ user: User }>("/auth/register", { method: "POST", body: { username, password } });
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(() => ({ user, login, register, logout }), [user, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>");
  return ctx;
}

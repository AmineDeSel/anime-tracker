import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError, setUnauthorizedHandler } from "../api";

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
    // Y a-t-il déjà une session (cookie) ?
    let unreachable = false;
    const checkSession = () =>
      api<{ user: User }>("/auth/me")
        .then((data) => {
          unreachable = false;
          setUser(data.user);
        })
        // 401 (pas de session) ou API injoignable : on affiche l'app en visiteur.
        .catch((err) => {
          unreachable = err instanceof ApiError && err.status === 0;
          setUser(null);
        });
    checkSession();
    // Application ouverte hors ligne : la session est revérifiée quand le réseau revient.
    const onOnline = () => {
      if (unreachable) checkSession();
    };
    window.addEventListener("online", onOnline);
    // Toute réponse 401 ultérieure déconnecte l'interface (RG-04).
    setUnauthorizedHandler(() => setUser(null));
    return () => {
      window.removeEventListener("online", onOnline);
      setUnauthorizedHandler(null);
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const data = await api<{ user: User }>("/auth/login", { method: "POST", body: { username, password } });
    setUser(data.user);
  }, []);

  const register = useCallback(async (username: string, password: string) => {
    const data = await api<{ user: User }>("/auth/register", { method: "POST", body: { username, password } });
    setUser(data.user);
  }, []);

  // RG-06 : l'interface ne passe en visiteur qu'une fois la session fermée par le serveur.
  // Si la demande échoue (réseau coupé), l'erreur remonte et l'utilisateur reste connecté :
  // il ne doit pas se croire déconnecté alors que sa session est encore ouverte (appareil partagé).
  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) throw err; // 401 : session déjà fermée
    }
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, login, register, logout }), [user, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>");
  return ctx;
}

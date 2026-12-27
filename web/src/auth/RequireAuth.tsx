import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "./AuthContext";

/** RG-04 : page réservée aux utilisateurs connectés ; sinon, redirection vers la connexion. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();

  if (user === undefined) return <p className="muted">Chargement…</p>;
  if (user === null) {
    return <Navigate to="/connexion" replace state={{ from: location.pathname + location.search }} />;
  }
  return children;
}

/** Pages d'inscription et de connexion : inutiles une fois connecté. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user === undefined) return <p className="muted">Chargement…</p>;
  if (user) return <Navigate to="/ma-liste" replace />;
  return children;
}

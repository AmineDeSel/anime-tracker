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

/**
 * RG-04 : après la connexion, on ne renvoie que vers une page de l'application
 * (chemin commençant par un seul « / »), jamais vers un autre site ; sinon « Ma liste ».
 */
export function safeRedirect(from: unknown): string {
  if (typeof from !== "string" || !from.startsWith("/") || from.startsWith("//") || from.includes("\\")) {
    return "/ma-liste";
  }
  return from;
}

/**
 * Pages d'inscription et de connexion : inutiles une fois connecté. Juste après la connexion,
 * c'est aussi ce composant qui envoie vers la page demandée au départ (RG-04).
 */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  if (user === undefined) return <p className="muted">Chargement…</p>;
  if (user) {
    const from = (location.state as { from?: unknown } | null)?.from;
    return <Navigate to={safeRedirect(from)} replace />;
  }
  return children;
}

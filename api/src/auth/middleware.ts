import type { NextFunction, Request, Response } from "express";
import { findSessionUser, SESSION_COOKIE, type AuthUser } from "./sessions.js";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function sessionToken(req: Request): string | undefined {
  const value: unknown = req.cookies?.[SESSION_COOKIE];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** Charge l'utilisateur connecté, s'il y en a un, dans req.user. */
export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  const token = sessionToken(req);
  if (token) {
    const user = await findSessionUser(token);
    if (user) req.user = user;
  }
  next();
}

/**
 * RG-04 : les routes protégées répondent 401 sans session valide ; le front redirige
 * alors vers la connexion. RG-05 : l'identité vient uniquement de la session, jamais
 * d'un paramètre de la requête.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: "Vous devez être connecté" });
    return;
  }
  next();
}

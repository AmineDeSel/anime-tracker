import { createHash, randomBytes } from "node:crypto";
import type { CookieOptions, Response } from "express";
import { config } from "../config.js";
import { prisma } from "../db.js";

const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

// En production, le préfixe __Host- impose au navigateur un cookie Secure, sur le domaine
// exact et le chemin « / » : il ne peut pas être posé par un sous-domaine.
export const SESSION_COOKIE = config.isProduction ? "__Host-sid" : "sid";

const cookieOptions: CookieOptions = {
  httpOnly: true, // inaccessible au JavaScript de la page (vol par XSS)
  secure: config.isProduction, // HTTPS uniquement en production (ENF-07)
  sameSite: "lax", // non envoyé sur les requêtes POST venant d'autres sites (CSRF)
  path: "/",
};

export interface AuthUser {
  id: number;
  username: string;
}

function tokenId(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Ouvre une session pour l'utilisateur et pose le cookie. */
export async function startSession(res: Response, userId: number): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_MS);
  await prisma.session.create({ data: { id: tokenId(token), userId, expiresAt } });
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, expires: expiresAt });
}

/** L'utilisateur de la session, ou null si le jeton est inconnu ou expiré. */
export async function findSessionUser(token: string): Promise<AuthUser | null> {
  const session = await prisma.session.findUnique({
    where: { id: tokenId(token) },
    include: { user: { select: { id: true, username: true } } },
  });
  if (!session) return null;
  if (session.expiresAt <= new Date()) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  return session.user;
}

/** Ferme la session côté serveur et efface le cookie. */
export async function endSession(res: Response, token: string | undefined): Promise<void> {
  if (token) await prisma.session.deleteMany({ where: { id: tokenId(token) } });
  res.clearCookie(SESSION_COOKIE, cookieOptions);
}

/** Ménage : supprime les sessions expirées de tous les utilisateurs. */
export async function purgeExpiredSessions(): Promise<void> {
  await prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
}

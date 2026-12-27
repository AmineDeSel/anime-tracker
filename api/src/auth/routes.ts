import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../db.js";
import { hashPassword, verifyPassword } from "./password.js";
import { endSession, purgeExpiredSessions, startSession } from "./sessions.js";
import { requireAuth, sessionToken } from "./middleware.js";
import { fieldErrors, loginSchema, registerSchema, usernameKey } from "./validation.js";

export const LOGIN_FAILED = "Identifiant ou mot de passe incorrect"; // RG-03
const TOO_MANY = "Trop de tentatives. Réessayez dans quelques minutes.";

export interface AuthLimits {
  /** Échecs de connexion autorisés par adresse IP et par quart d'heure. */
  loginFailures: number;
  /** Inscriptions autorisées par adresse IP et par heure. */
  registrations: number;
}

export function authRouter(limits: AuthLimits): Router {
  const router = Router();

  // Protection contre le force brute (Q-04) : seules les tentatives échouées sont comptées.
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: limits.loginFailures,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: TOO_MANY },
  });
  const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: limits.registrations,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: TOO_MANY },
  });

  // RG-01, RG-02 : inscription. Le compte créé est connecté directement (Q-02).
  router.post("/register", registerLimiter, async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Données invalides", fields: fieldErrors(parsed.error) });
      return;
    }
    const { username, password } = parsed.data;
    const passwordHash = await hashPassword(password);

    let user;
    try {
      user = await prisma.user.create({
        data: { username, usernameKey: usernameKey(username), passwordHash },
        select: { id: true, username: true },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        const message = "Ce nom d'utilisateur est déjà pris.";
        res.status(409).json({ error: message, fields: { username: message } });
        return;
      }
      throw err;
    }

    await endSession(res, sessionToken(req));
    await startSession(res, user.id);
    res.status(201).json({ user: { username: user.username } });
  });

  // RG-38 : connexion avec les bons identifiants. RG-03 : message unique en cas d'échec.
  router.post("/login", loginLimiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(401).json({ error: LOGIN_FAILED });
      return;
    }
    const { username, password } = parsed.data;
    const user = await prisma.user.findUnique({
      where: { usernameKey: usernameKey(username) },
      select: { id: true, username: true, passwordHash: true },
    });

    const ok = await verifyPassword(user?.passwordHash ?? null, password);
    if (!user || !ok) {
      res.status(401).json({ error: LOGIN_FAILED });
      return;
    }

    // Nouvelle session à chaque connexion (pas de réutilisation d'un ancien jeton).
    await endSession(res, sessionToken(req));
    await startSession(res, user.id);
    void purgeExpiredSessions().catch(() => {});
    res.json({ user: { username: user.username } });
  });

  // RG-06 : déconnexion, toujours possible, même sans session valide.
  router.post("/logout", async (req, res) => {
    await endSession(res, sessionToken(req));
    res.status(204).end();
  });

  // Utilisateur connecté : le front s'en sert pour savoir s'il faut rediriger (RG-04).
  router.get("/me", requireAuth, (req, res) => {
    res.json({ user: { username: req.user!.username } });
  });

  return router;
}

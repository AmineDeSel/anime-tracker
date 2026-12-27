import type { NextFunction, Request, Response } from "express";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Deuxième protection contre le CSRF, en plus du cookie SameSite : une requête qui modifie
 * des données et qui vient d'une page d'un autre site (en-tête Origin différent) est refusée.
 * Les clients hors navigateur (Bruno, curl) n'envoient pas d'Origin et passent.
 */
export function sameOrigin(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  if (SAFE_METHODS.has(req.method) || origin === undefined) {
    next();
    return;
  }
  let originHost: string | null = null;
  try {
    originHost = new URL(origin).host;
  } catch {
    originHost = null;
  }
  if (originHost !== req.headers.host) {
    res.status(403).json({ error: "Origine de la requête refusée" });
    return;
  }
  next();
}

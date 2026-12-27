import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import type { Catalog } from "../anilist/catalog.js";
import { filmDetail, loadSeries, seriesView, type LoadedSeries } from "../anilist/details.js";
import { CatalogUnavailableError } from "../anilist/types.js";
import { LIST_FILTERS, myList } from "../tracking/list.js";
import {
  checkEpisode,
  filmStatus,
  removeSeries,
  seriesState,
  setFilmStatus,
  setSeriesStatus,
  TrackingError,
  uncheckEpisode,
} from "../tracking/store.js";

const NOT_FOUND = { error: "Page introuvable" };

/** Identifiant AniList dans l'adresse : entier positif écrit en chiffres, sinon « Page introuvable ». */
function parseId(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{1,10}$/.test(value)) return null;
  const n = Number(value);
  return n >= 1 && n <= 2_147_483_647 ? n : null;
}

type Handler = (req: Request, res: Response) => Promise<void>;

/** Erreurs communes : AniList indisponible (ENF-05), règle de suivi non respectée. */
function handle(fn: Handler) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof CatalogUnavailableError) res.status(503).json({ error: err.message });
      else if (err instanceof TrackingError) res.status(err.status).json({ error: err.message });
      else next(err);
    }
  };
}

const listQuery = z.object({ status: z.enum(LIST_FILTERS).optional() });
const seriesStatusBody = z.object({ status: z.enum(["wishlist", "dropped"]) });
const filmStatusBody = z.object({ status: z.enum(["wishlist", "seen"]).nullable() });

/**
 * Fiches série et film, avec les données de l'utilisateur connecté (RG-14, RG-16),
 * et suivi : épisodes (RG-17 à RG-19), statuts (RG-20 à RG-26).
 * RG-04 : réservé aux utilisateurs connectés. RG-05 : l'utilisateur vient de la session.
 */
export function trackingRouter(catalog: Catalog): Router {
  const router = Router();

  /** Charge la série de l'adresse, ou répond « Page introuvable ». */
  async function series(req: Request, res: Response): Promise<LoadedSeries | null> {
    const id = parseId(req.params.id);
    const s = id === null ? null : await loadSeries(catalog, id);
    if (!s) res.status(404).json(NOT_FOUND);
    return s;
  }

  // RG-27 à RG-29, RG-31 : GET /api/my-list?status=wishlist|watching|completed|dropped|seen
  router.get(
    "/my-list",
    requireAuth,
    handle(async (req, res) => {
      const query = listQuery.safeParse(req.query);
      if (!query.success) return void res.status(400).json({ error: "Filtre invalide." });
      res.json({ items: await myList(catalog, req.user!.id, query.data.status) });
    }),
  );

  router.get(
    "/series/:id",
    requireAuth,
    handle(async (req, res) => {
      const s = await series(req, res);
      if (!s) return;
      res.json({ ...seriesView(s, Date.now()), my: await seriesState(req.user!.id, s) });
    }),
  );

  // Cocher (PUT) ou décocher (DELETE) l'épisode n de la fiche mediaId de la série.
  router.put(
    "/series/:id/episodes/:mediaId/:episode",
    requireAuth,
    handle(async (req, res) => {
      const mediaId = parseId(req.params.mediaId);
      const episode = parseId(req.params.episode);
      if (mediaId === null || episode === null) return void res.status(404).json(NOT_FOUND);
      const s = await series(req, res);
      if (!s) return;
      res.json(await checkEpisode(req.user!.id, s, mediaId, episode, Date.now()));
    }),
  );

  router.delete(
    "/series/:id/episodes/:mediaId/:episode",
    requireAuth,
    handle(async (req, res) => {
      const mediaId = parseId(req.params.mediaId);
      const episode = parseId(req.params.episode);
      if (mediaId === null || episode === null) return void res.status(404).json(NOT_FOUND);
      const s = await series(req, res);
      if (!s) return;
      res.json(await uncheckEpisode(req.user!.id, s, mediaId, episode));
    }),
  );

  // RG-24 : { status: "dropped" } ; RG-30 : { status: "wishlist" }.
  router.put(
    "/series/:id/status",
    requireAuth,
    handle(async (req, res) => {
      const body = seriesStatusBody.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "Statut invalide." });
      const s = await series(req, res);
      if (!s) return;
      res.json(await setSeriesStatus(req.user!.id, s, body.data.status));
    }),
  );

  // RG-25 : retirer la série de ma liste.
  router.delete(
    "/series/:id",
    requireAuth,
    handle(async (req, res) => {
      const s = await series(req, res);
      if (!s) return;
      res.json(await removeSeries(req.user!.id, s));
    }),
  );

  router.get(
    "/films/:id",
    requireAuth,
    handle(async (req, res) => {
      const id = parseId(req.params.id);
      const film = id === null ? null : await filmDetail(catalog, id);
      if (!film) return void res.status(404).json(NOT_FOUND);
      res.json({ ...film, my: { status: await filmStatus(req.user!.id, film.id) } });
    }),
  );

  // RG-26 : { status: "wishlist" | "seen" | null } (null = hors liste).
  router.put(
    "/films/:id/status",
    requireAuth,
    handle(async (req, res) => {
      const body = filmStatusBody.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "Statut invalide." });
      const id = parseId(req.params.id);
      const film = id === null ? null : await filmDetail(catalog, id);
      if (!film) return void res.status(404).json(NOT_FOUND);
      res.json({ status: await setFilmStatus(req.user!.id, film.id, body.data.status) });
    }),
  );

  return router;
}

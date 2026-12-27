import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import type { Catalog } from "../anilist/catalog.js";
import { GENRE_VALUES, GENRES } from "../anilist/genres.js";
import { searchCatalog, type SearchQuery } from "../anilist/search.js";
import { CatalogUnavailableError } from "../anilist/types.js";
import { statusesOf } from "../tracking/store.js";

export const MIN_YEAR = 1900;
export const maxYear = () => new Date().getFullYear() + 5;

const MESSAGES = {
  mode: "Choisissez une recherche par nom ou par genre.",
  text: "Saisissez au moins 2 caractères.",
  genre: "Genre inconnu.",
  year: "Année invalide.",
};

const querySchema = z
  .object({
    q: z.string().optional(),
    genre: z.string().optional(),
    year: z.string().optional(),
    page: z.string().optional(),
  })
  .transform((v, ctx): SearchQuery | typeof z.NEVER => {
    const fail = (field: string, message: string) => {
      ctx.addIssue({ code: "custom", path: [field], message });
      return z.NEVER;
    };
    // RG-07 : par nom OU par genre.
    const hasText = v.q !== undefined && v.q !== "";
    const hasGenre = v.genre !== undefined && v.genre !== "";
    if (hasText === hasGenre) return fail("form", MESSAGES.mode);

    let year: number | undefined;
    if (v.year !== undefined && v.year !== "") {
      year = Number(v.year);
      if (!/^\d{4}$/.test(v.year) || year < MIN_YEAR || year > maxYear()) return fail("year", MESSAGES.year);
    }
    const page = v.page === undefined ? 1 : Number(v.page);
    if (!Number.isInteger(page) || page < 1 || page > 50) return fail("page", "Page invalide.");

    if (hasText) {
      // RG-08 : au moins 2 caractères, espaces de début et de fin non comptés (Q-12).
      const text = v.q!.trim();
      if ([...text].length < 2) return fail("q", MESSAGES.text);
      if (text.length > 100) return fail("q", "Saisissez au plus 100 caractères.");
      return { mode: "name", text, year, page };
    }
    if (!GENRE_VALUES.has(v.genre!)) return fail("genre", MESSAGES.genre);
    return { mode: "genre", genre: v.genre!, year, page };
  });

// RG-04 : toutes ces routes sont réservées aux utilisateurs connectés.
export function catalogRouter(catalog: Catalog): Router {
  const router = Router();
  // H7 : liste fixe des genres proposés.
  router.get("/genres", requireAuth, (_req, res) => {
    res.json({ genres: GENRES });
  });

  // RG-07 à RG-11 : GET /api/search?q=...&year=...&page=... ou ?genre=...
  router.get("/search", requireAuth, async (req, res) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) fields[String(issue.path[0] ?? "form")] ??= issue.message;
      res.status(400).json({ error: Object.values(fields)[0], fields });
      return;
    }
    try {
      const result = await searchCatalog(catalog, parsed.data);
      // RG-30 : le statut de chaque résultat dans ma liste, pour proposer l'ajout en wishlist.
      const ids = (kind: string) => result.items.filter((i) => i.kind === kind).map((i) => i.id);
      const my = await statusesOf(req.user!.id, ids("series"), ids("film"));
      res.json({
        ...result,
        items: result.items.map((i) => ({
          ...i,
          myStatus: (i.kind === "series" ? my.series.get(i.id) : my.films.get(i.id)) ?? null,
        })),
      });
    } catch (err) {
      // ENF-05 : AniList indisponible et rien en cache pour cette recherche.
      if (err instanceof CatalogUnavailableError) {
        res.status(503).json({ error: err.message });
        return;
      }
      throw err;
    }
  });

  return router;
}

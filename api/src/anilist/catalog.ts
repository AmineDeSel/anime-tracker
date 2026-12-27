import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../db.js";
import type { AniListApi, SearchParams } from "./client.js";
import { CatalogUnavailableError, type Media } from "./types.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface CatalogOptions {
  /** Âge au-delà duquel une donnée en cache est rafraîchie (H3 : 24 heures). */
  ttlMs?: number;
  now?: () => Date;
}

/**
 * Catalogue AniList avec cache en base (H3) et repli sur le cache (ENF-05).
 *
 * - Donnée en cache depuis moins de 24 h : servie sans appeler AniList.
 * - Sinon : on interroge AniList et on met le cache à jour.
 * - Fiche absente de la réponse d'AniList (supprimée) : retirée du cache.
 * - AniList indisponible : on sert la donnée en cache même ancienne ; s'il n'y en a pas,
 *   CatalogUnavailableError (« Catalogue momentanément indisponible... »).
 *
 * H2 : les fiches marquées « adulte » ne sortent jamais du catalogue.
 */
export class Catalog {
  private readonly ttlMs: number;
  private readonly now: () => Date;

  constructor(
    private readonly api: AniListApi,
    options: CatalogOptions = {},
  ) {
    this.ttlMs = options.ttlMs ?? DAY_MS;
    this.now = options.now ?? (() => new Date());
  }

  private isFresh(fetchedAt: Date): boolean {
    return this.now().getTime() - fetchedAt.getTime() < this.ttlMs;
  }

  /** Les fiches demandées (absentes du résultat si elles n'existent pas ou sont « adulte »). */
  async getMedia(ids: number[]): Promise<Map<number, Media>> {
    const unique = [...new Set(ids)];
    const result = new Map<number, Media>();
    if (unique.length === 0) return result;

    const rows = await prisma.anilistMedia.findMany({ where: { id: { in: unique } } });
    const cached = new Map(rows.map((r) => [r.id, r]));
    const toFetch = unique.filter((id) => {
      const row = cached.get(id);
      return !row || !this.isFresh(row.fetchedAt);
    });

    if (toFetch.length > 0) {
      try {
        const fetched = await this.api.byIds(toFetch);
        await this.store(fetched);
        for (const m of fetched) cached.set(m.id, { id: m.id, data: m as never, fetchedAt: this.now() });
        // Fiche supprimée par AniList : sa copie en cache n'est plus servie (RG-27, V1.9).
        // Les données de suivi de l'utilisateur ne sont pas touchées.
        const gone = toFetch.filter((id) => !fetched.some((m) => m.id === id) && cached.has(id));
        if (gone.length > 0) {
          await prisma.anilistMedia.deleteMany({ where: { id: { in: gone } } });
          for (const id of gone) cached.delete(id);
        }
      } catch (err) {
        if (!(err instanceof CatalogUnavailableError)) throw err;
        // ENF-05 : repli sur le cache ; impossible si une fiche demandée n'y a jamais été.
        if (toFetch.some((id) => !cached.has(id))) throw err;
      }
    }

    for (const [id, row] of cached) {
      const media = row.data as unknown as Media;
      if (!media.isAdult) result.set(id, media);
    }
    return result;
  }

  /** Une page de résultats de recherche AniList (identifiants dans l'ordre d'AniList). */
  async searchPage(params: SearchParams, page: number): Promise<{ ids: number[]; hasNextPage: boolean }> {
    const key = `search:${JSON.stringify({ ...params, page })}`;
    const row = await prisma.anilistQuery.findUnique({ where: { key } });
    if (row && this.isFresh(row.fetchedAt)) return row.data as { ids: number[]; hasNextPage: boolean };

    try {
      const res = await this.api.search(params, page);
      const media = res.media.filter((m) => !m.isAdult);
      await this.store(media);
      const data = { ids: media.map((m) => m.id), hasNextPage: res.hasNextPage };
      const fetchedAt = this.now();
      await prisma.anilistQuery.upsert({
        where: { key },
        create: { key, data, fetchedAt },
        update: { data, fetchedAt },
      });
      return data;
    } catch (err) {
      if (err instanceof CatalogUnavailableError && row) return row.data as { ids: number[]; hasNextPage: boolean };
      throw err;
    }
  }

  private async store(media: Media[]): Promise<void> {
    if (media.length === 0) return;
    const fetchedAt = this.now();
    await prisma.$transaction(
      media.map((m) =>
        prisma.anilistMedia.upsert({
          where: { id: m.id },
          create: { id: m.id, data: m as unknown as Prisma.InputJsonValue, fetchedAt },
          update: { data: m as unknown as Prisma.InputJsonValue, fetchedAt },
        }),
      ),
    );
  }
}

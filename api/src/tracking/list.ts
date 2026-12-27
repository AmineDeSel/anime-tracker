import { prisma } from "../db.js";
import type { Catalog } from "../anilist/catalog.js";
import { resolveEntities, SeriesGraph, type Entity } from "../anilist/series.js";
import { displayTitle, type Media } from "../anilist/types.js";
import { progress, type Progress, type SeriesStatus } from "./rules.js";
import { refreshListedSeries, type FilmStatus } from "./store.js";

// Ma liste (RG-27 à RG-29, RG-31).

/** Filtres de ma liste (RG-27) : un statut de série ou de film. « wishlist » couvre les deux (RG-31). */
export const LIST_FILTERS = ["wishlist", "watching", "completed", "dropped", "seen"] as const;
export type ListFilter = (typeof LIST_FILTERS)[number];

interface BaseItem {
  id: number;
  title: string;
  image: string | null;
  startYear: number | null;
  /** RG-29 : date de dernière modification (ISO 8601). */
  updatedAt: string;
}

export interface ListSeriesItem extends BaseItem {
  kind: "series";
  status: SeriesStatus;
  /** RG-28 : « x / y épisodes vus », saisons seulement (OAV pour une série d'OAV, H11). */
  progress: Progress;
}

export interface ListFilmItem extends BaseItem {
  kind: "film";
  status: FilmStatus;
}

export type ListItem = ListSeriesItem | ListFilmItem;

function base(entity: Entity, updatedAt: Date): BaseItem {
  return {
    id: entity.id,
    title: displayTitle(entity.root),
    image: entity.root.coverImage,
    startYear: entity.root.startYear,
    updatedAt: updatedAt.toISOString(),
  };
}

/**
 * Ma liste de l'utilisateur : séries et films qui ont un statut, du plus récemment modifié au
 * plus ancien (RG-29), filtrés par statut si demandé (RG-27). Pas de pagination (RG-27).
 *
 * - Les séries en cours sont réévaluées (RG-22, Q-27) avant le filtre : une série qui passe à
 *   terminé n'apparaît plus sous « En cours ».
 * - Une fiche qui a disparu du catalogue (supprimée par AniList, devenue « adulte », H2) n'est
 *   pas affichée ; les données de l'utilisateur sont conservées.
 * - Si AniList ajoute une saison plus ancienne, l'identité de la série change : la ligne est
 *   réalignée sur la nouvelle identité, comme sur la fiche.
 */
export async function myList(catalog: Catalog, userId: number, filter?: ListFilter, now = Date.now()): Promise<ListItem[]> {
  const [seriesRows, filmRows] = await Promise.all([
    prisma.userSeries.findMany({ where: { userId }, orderBy: { updatedAt: "desc" } }),
    prisma.userFilm.findMany({ where: { userId } }),
  ]);

  // Une seule exploration du catalogue pour toute la liste : les fiches sont lues par lots.
  const graph = new SeriesGraph(catalog);
  const entities = await resolveEntities(catalog, [...seriesRows.map((r) => r.seriesId), ...filmRows.map((r) => r.filmId)], graph);

  // Séries : fiches comptées (saisons, ou chaîne d'OAV pour une série d'OAV, H11).
  const series: { row: (typeof seriesRows)[number]; entity: Entity; counted: Media[] }[] = [];
  const taken = new Set<number>();
  for (const row of seriesRows) {
    const entity = entities.get(row.seriesId);
    if (!entity || entity.kind !== "series") continue;
    // Deux lignes pour une même série (deux séries fusionnées par AniList) : la plus récente est gardée.
    if (taken.has(entity.id)) continue;
    taken.add(entity.id);
    const counted = entity.seasons.length > 0 ? entity.seasons : await graph.extraCluster(entity.id);
    series.push({ row, entity, counted });
  }

  const realign = series.filter(({ row, entity }) => row.seriesId !== entity.id && !seriesRows.some((r) => r.seriesId === entity.id));
  for (const { row, entity } of realign) {
    await prisma.userSeries.updateMany({ where: { userId, seriesId: row.seriesId }, data: { seriesId: entity.id } });
    row.seriesId = entity.id;
  }

  const countedIds = series.flatMap((s) => s.counted.map((m) => m.id));
  const episodes =
    countedIds.length === 0
      ? []
      : await prisma.watchedEpisode.findMany({ where: { userId, mediaId: { in: countedIds } }, select: { mediaId: true, episode: true } });
  const watched = new Map<number, Set<number>>();
  for (const e of episodes) {
    if (!watched.has(e.mediaId)) watched.set(e.mediaId, new Set());
    watched.get(e.mediaId)!.add(e.episode);
  }

  const items: ListItem[] = [];
  for (const { row, entity, counted } of series) {
    let status = row.status as SeriesStatus;
    if (status === "watching") status = (await refreshListedSeries(userId, row.seriesId, counted)) ?? status;
    const parts = counted.map((m) => ({ source: m, watched: watched.get(m.id) ?? new Set<number>() }));
    items.push({ ...base(entity, row.updatedAt), kind: "series", status, progress: progress(parts, now) });
  }
  for (const row of filmRows) {
    const entity = entities.get(row.filmId);
    if (!entity || entity.kind !== "film") continue;
    items.push({ ...base(entity, row.updatedAt), kind: "film", status: row.status as FilmStatus });
  }

  // RG-29 : plus récent d'abord ; à date égale, ordre stable (séries, puis identifiant).
  items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.kind.localeCompare(a.kind) || a.id - b.id);
  return filter ? items.filter((i) => i.status === filter) : items;
}

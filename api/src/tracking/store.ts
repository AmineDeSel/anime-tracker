import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../db.js";
import { countedParts, memberParts, type LoadedSeries } from "../anilist/details.js";
import type { Media } from "../anilist/types.js";
import {
  availability,
  isComplete,
  statusAfterCheck,
  statusAfterRefresh,
  statusAfterUncheck,
  type SeriesStatus,
} from "./rules.js";

// Données de suivi de l'utilisateur. Toutes les requêtes portent sur l'utilisateur connecté,
// passé par la route depuis la session (RG-05) : aucune ne lit un identifiant d'utilisateur
// venu de la requête HTTP.

export class TrackingError extends Error {
  constructor(
    public readonly status: 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

export interface SeriesState {
  status: SeriesStatus | null;
  /** Épisodes cochés, par fiche (saison, OAV ou spécial). */
  watched: Record<number, number[]>;
}

type Tx = Prisma.TransactionClient;

async function readState(tx: Tx, userId: number, s: LoadedSeries) {
  const ids = memberParts(s).map((m) => m.id);
  // La série est cherchée par toutes ses fiches : si AniList ajoute une saison plus ancienne,
  // l'identité de la série change, et la ligne est alors réalignée sur la nouvelle identité.
  const row = await tx.userSeries.findFirst({ where: { userId, seriesId: { in: [s.id, ...ids] } } });
  if (row && row.seriesId !== s.id) {
    await tx.userSeries.update({
      where: { userId_seriesId: { userId, seriesId: row.seriesId } },
      data: { seriesId: s.id },
    });
  }
  const episodes = await tx.watchedEpisode.findMany({
    where: { userId, mediaId: { in: ids } },
    select: { mediaId: true, episode: true },
    orderBy: [{ mediaId: "asc" }, { episode: "asc" }],
  });
  const watched = new Map<number, Set<number>>();
  for (const e of episodes) {
    if (!watched.has(e.mediaId)) watched.set(e.mediaId, new Set());
    watched.get(e.mediaId)!.add(e.episode);
  }
  return { status: (row?.status ?? null) as SeriesStatus | null, watched };
}

function complete(s: LoadedSeries, watched: Map<number, Set<number>>): boolean {
  return isComplete(countedParts(s).map((m) => ({ source: m, watched: watched.get(m.id) ?? new Set() })));
}

function toState(status: SeriesStatus | null, watched: Map<number, Set<number>>): SeriesState {
  const out: Record<number, number[]> = {};
  for (const [mediaId, eps] of watched) if (eps.size > 0) out[mediaId] = [...eps].sort((a, b) => a - b);
  return { status, watched: out };
}

/** Transaction sérialisable, rejouée si deux requêtes simultanées se gênent (double clic, deux onglets). */
async function serializable<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (err) {
      const retryable =
        err instanceof Prisma.PrismaClientKnownRequestError && (err.code === "P2034" || err.code === "P2002");
      if (!retryable || attempt >= 5) throw err;
    }
  }
}

async function saveStatus(tx: Tx, userId: number, seriesId: number, status: SeriesStatus, touch: boolean) {
  const now = new Date();
  await tx.userSeries.upsert({
    where: { userId_seriesId: { userId, seriesId } },
    create: { userId, seriesId, status, updatedAt: now },
    // RG-29 : la date de dernière modification ne change pas pour un passage automatique (RG-22).
    update: touch ? { status, updatedAt: now } : { status },
  });
}

function findPart(s: LoadedSeries, mediaId: number): Media {
  const part = memberParts(s).find((m) => m.id === mediaId);
  if (!part) throw new TrackingError(404, "Page introuvable");
  return part;
}

/** État de l'utilisateur pour la série, après réévaluation automatique de RG-22. */
export async function seriesState(userId: number, s: LoadedSeries): Promise<SeriesState> {
  return serializable(async (tx) => {
    const state = await readState(tx, userId, s);
    const status = statusAfterRefresh(state.status, complete(s, state.watched));
    if (status && status !== state.status) await saveStatus(tx, userId, s.id, status, false);
    return toState(status, state.watched);
  });
}

/**
 * RG-22 (Q-27) depuis ma liste : réévalue une série en cours d'après ses saisons comptées,
 * dans une transaction (un épisode décoché entre-temps dans un autre onglet est pris en compte).
 * Renvoie le statut après réévaluation. La date de dernière modification ne change pas (RG-29).
 */
export async function refreshListedSeries(userId: number, seriesId: number, counted: Media[]): Promise<SeriesStatus | null> {
  return serializable(async (tx) => {
    const row = await tx.userSeries.findUnique({ where: { userId_seriesId: { userId, seriesId } } });
    if (!row) return null;
    const current = row.status as SeriesStatus;
    if (current !== "watching") return current;
    const episodes = await tx.watchedEpisode.findMany({
      where: { userId, mediaId: { in: counted.map((m) => m.id) } },
      select: { mediaId: true, episode: true },
    });
    const watched = new Map<number, Set<number>>();
    for (const e of episodes) {
      if (!watched.has(e.mediaId)) watched.set(e.mediaId, new Set());
      watched.get(e.mediaId)!.add(e.episode);
    }
    const done = isComplete(counted.map((m) => ({ source: m, watched: watched.get(m.id) ?? new Set() })));
    const status = statusAfterRefresh(current, done)!;
    if (status !== current) await saveStatus(tx, userId, seriesId, status, false);
    return status;
  });
}

/** RG-30 : statut de l'utilisateur pour des séries et des films (résultats de recherche). */
export async function statusesOf(userId: number, seriesIds: number[], filmIds: number[]) {
  const [series, films] = await Promise.all([
    seriesIds.length === 0
      ? []
      : prisma.userSeries.findMany({ where: { userId, seriesId: { in: seriesIds } }, select: { seriesId: true, status: true } }),
    filmIds.length === 0
      ? []
      : prisma.userFilm.findMany({ where: { userId, filmId: { in: filmIds } }, select: { filmId: true, status: true } }),
  ]);
  return {
    series: new Map(series.map((r) => [r.seriesId, r.status as SeriesStatus])),
    films: new Map(films.map((r) => [r.filmId, r.status as FilmStatus])),
  };
}

/** RG-18, RG-19, RG-21, RG-22 : cocher un épisode. */
export async function checkEpisode(userId: number, s: LoadedSeries, mediaId: number, episode: number, now: number) {
  const part = findPart(s, mediaId);
  const { shown, released } = availability(part, now);
  if (episode > shown) throw new TrackingError(404, "Page introuvable");
  if (episode > released) throw new TrackingError(409, "Cet épisode n'est pas encore sorti.");

  return serializable(async (tx) => {
    const state = await readState(tx, userId, s);
    const eps = state.watched.get(mediaId) ?? new Set<number>();
    if (eps.has(episode)) return toState(state.status, state.watched); // déjà coché : rien ne change
    await tx.watchedEpisode.create({ data: { userId, mediaId, episode } });
    eps.add(episode);
    state.watched.set(mediaId, eps);
    const status = statusAfterCheck(state.status, complete(s, state.watched));
    await saveStatus(tx, userId, s.id, status, true);
    return toState(status, state.watched);
  });
}

/** RG-18, RG-23 : décocher un épisode. */
export async function uncheckEpisode(userId: number, s: LoadedSeries, mediaId: number, episode: number) {
  findPart(s, mediaId);
  return serializable(async (tx) => {
    const state = await readState(tx, userId, s);
    const eps = state.watched.get(mediaId);
    if (!eps?.has(episode) || state.status === null) return toState(state.status, state.watched); // pas coché
    await tx.watchedEpisode.delete({ where: { userId_mediaId_episode: { userId, mediaId, episode } } });
    eps.delete(episode);
    const isSeasonEpisode = countedParts(s).some((m) => m.id === mediaId);
    const status = statusAfterUncheck(state.status, isSeasonEpisode);
    await saveStatus(tx, userId, s.id, status, true);
    return toState(status, state.watched);
  });
}

/** RG-24 (arrêter une série en cours) et RG-30 (ajouter en wishlist une série sans statut). */
export async function setSeriesStatus(userId: number, s: LoadedSeries, wanted: "wishlist" | "dropped") {
  return serializable(async (tx) => {
    const state = await readState(tx, userId, s);
    if (wanted === "wishlist" && state.status !== null) {
      throw new TrackingError(409, "Cette série est déjà dans votre liste.");
    }
    if (wanted === "dropped" && state.status !== "watching") {
      throw new TrackingError(409, "Seule une série en cours peut être arrêtée.");
    }
    await saveStatus(tx, userId, s.id, wanted, true);
    return toState(wanted, state.watched);
  });
}

/** RG-25 : retirer une série de ma liste (la confirmation est demandée par le front). */
export async function removeSeries(userId: number, s: LoadedSeries): Promise<SeriesState> {
  const ids = memberParts(s).map((m) => m.id);
  await prisma.$transaction([
    prisma.watchedEpisode.deleteMany({ where: { userId, mediaId: { in: ids } } }),
    prisma.userSeries.deleteMany({ where: { userId, seriesId: { in: [s.id, ...ids] } } }),
  ]);
  return { status: null, watched: {} };
}

export type FilmStatus = "wishlist" | "seen";

export async function filmStatus(userId: number, filmId: number): Promise<FilmStatus | null> {
  const row = await prisma.userFilm.findUnique({ where: { userId_filmId: { userId, filmId } } });
  return (row?.status ?? null) as FilmStatus | null;
}

/** RG-26 : wishlist, vu ou hors liste (null), au choix de l'utilisateur. */
export async function setFilmStatus(userId: number, filmId: number, status: FilmStatus | null): Promise<FilmStatus | null> {
  if (status === null) {
    await prisma.userFilm.deleteMany({ where: { userId, filmId } });
    return null;
  }
  const current = await filmStatus(userId, filmId);
  if (current === status) return status; // inchangé : la date de modification ne bouge pas (RG-29)
  const now = new Date();
  await prisma.userFilm.upsert({
    where: { userId_filmId: { userId, filmId } },
    create: { userId, filmId, status, updatedAt: now },
    update: { status, updatedAt: now },
  });
  return status;
}

// Règles de suivi, sous forme de fonctions pures (sans base ni réseau) : RG-17 à RG-24.

export type SeriesStatus = "wishlist" | "watching" | "completed" | "dropped";

/** Ce qu'il faut savoir d'une fiche (saison, OAV, spécial) pour ses épisodes. */
export interface EpisodeSource {
  status: "FINISHED" | "RELEASING" | "NOT_YET_RELEASED" | "CANCELLED" | "HIATUS" | null;
  episodes: number | null;
  nextAiringEpisode: { episode: number; airingAt: number } | null;
}

export interface Availability {
  /** Épisodes affichés, numérotés de 1 à shown (RG-17). */
  shown: number;
  /** Épisodes sortis, donc cochables : de 1 à released (RG-19). */
  released: number;
}

/**
 * RG-17, RG-19 : épisodes affichés et cochables d'une fiche, à l'instant `now` (ms).
 *
 * - Le prochain épisode annoncé (nextAiringEpisode) dit combien d'épisodes sont sortis :
 *   ceux d'avant. Si sa date est déjà passée (données en cache depuis quelques heures),
 *   il est sorti lui aussi.
 * - Nombre d'épisodes inconnu : on affiche les épisodes sortis et le prochain annoncé,
 *   désactivé (Q-24). Sans l'un ni l'autre, aucun épisode n'est affiché.
 * - Sans prochain épisode annoncé : tous les épisodes connus sont sortis, sauf pour une
 *   fiche pas encore diffusée (Q-24).
 */
export function availability(m: EpisodeSource, now: number): Availability {
  const total = m.episodes;
  const next = m.nextAiringEpisode;
  if (next) {
    const aired = next.airingAt * 1000 <= now ? next.episode : next.episode - 1;
    const shown = total ?? Math.max(aired, next.episode);
    return { shown, released: Math.max(0, Math.min(aired, shown)) };
  }
  if (total === null) return { shown: 0, released: 0 };
  if (m.status === "NOT_YET_RELEASED") return { shown: total, released: 0 };
  return { shown: total, released: total };
}

/**
 * RG-28 : nombre d'épisodes d'une fiche dans la progression « x / y » : le nombre total
 * annoncé par AniList ou, s'il est inconnu, le nombre d'épisodes sortis. Le prochain épisode
 * annoncé, affiché mais pas encore sorti, n'est pas compté (Q-24, V1.8).
 */
export function countedEpisodes(m: EpisodeSource, now: number): number {
  return m.episodes ?? availability(m, now).released;
}

export interface Progress {
  watched: number;
  total: number;
}

/**
 * RG-28 : progression d'une série sur ses saisons (ou ses OAV pour une série d'OAV, H11).
 * Un épisode coché qui n'existe plus chez AniList (nombre d'épisodes revu à la baisse) n'est pas compté.
 */
export function progress(parts: SeasonProgress[], now: number): Progress {
  let watched = 0;
  let total = 0;
  for (const { source, watched: eps } of parts) {
    const n = countedEpisodes(source, now);
    total += n;
    for (const ep of eps) if (ep <= n) watched++;
  }
  return { watched, total };
}

/** Une saison « en diffusion » selon AniList (glossaire). */
export function isAiring(m: EpisodeSource): boolean {
  return m.status === "RELEASING";
}

export interface SeasonProgress {
  source: EpisodeSource;
  /** Numéros d'épisodes cochés pour cette saison. */
  watched: ReadonlySet<number>;
}

/**
 * RG-22 : tous les épisodes des saisons sont cochés et aucune saison n'est en diffusion.
 * Une saison dont le nombre d'épisodes est inconnu, ou qui n'a aucun épisode, empêche la
 * série d'être terminée (Q-25). Pour une série d'OAV (H11), ses OAV comptent comme des saisons.
 */
export function isComplete(seasons: SeasonProgress[]): boolean {
  if (seasons.length === 0) return false;
  return seasons.every(({ source, watched }) => {
    if (isAiring(source) || source.episodes === null || source.episodes <= 0) return false;
    for (let ep = 1; ep <= source.episodes; ep++) if (!watched.has(ep)) return false;
    return true;
  });
}

/** RG-21, RG-22 : statut après avoir coché un épisode. */
export function statusAfterCheck(current: SeriesStatus | null, completeAfter: boolean): SeriesStatus {
  if (completeAfter) return "completed"; // RG-22, prioritaire sur RG-21
  if (current === null || current === "wishlist" || current === "dropped") return "watching"; // RG-21
  return current; // en cours reste en cours ; terminé reste terminé (Q-26)
}

/** RG-23 : statut après avoir décoché un épisode. */
export function statusAfterUncheck(current: SeriesStatus, isSeasonEpisode: boolean): SeriesStatus {
  if (current === "completed" && isSeasonEpisode) return "watching";
  return current; // OAV décoché : inchangé ; en cours reste en cours même sans épisode coché
}

/** RG-22 : réévaluation automatique, à l'affichage, avec les données AniList à jour (Q-27). */
export function statusAfterRefresh(current: SeriesStatus | null, complete: boolean): SeriesStatus | null {
  return current === "watching" && complete ? "completed" : current;
}

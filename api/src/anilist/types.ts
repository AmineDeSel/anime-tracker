// Données AniList utilisées par l'application, sous une forme simplifiée et stable.
// Le reste du code ne dépend que de ces types, jamais du format brut de l'API GraphQL.

export type MediaFormat = "TV" | "TV_SHORT" | "ONA" | "OVA" | "SPECIAL" | "MOVIE" | "MUSIC" | null;
export type MediaStatus = "FINISHED" | "RELEASING" | "NOT_YET_RELEASED" | "CANCELLED" | "HIATUS" | null;

export interface MediaRelation {
  type: string; // PREQUEL, SEQUEL, SPIN_OFF, PARENT, SIDE_STORY...
  id: number;
  format: MediaFormat;
  isAdult: boolean;
}

export interface Media {
  id: number;
  format: MediaFormat;
  status: MediaStatus;
  isAdult: boolean;
  title: { romaji: string | null; english: string | null; native: string | null };
  coverImage: string | null;
  /** Date de début au format AAAAMMJJ, 00 pour un mois ou un jour inconnu ; null si l'année est inconnue. */
  startDate: number | null;
  startYear: number | null;
  episodes: number | null;
  duration: number | null;
  genres: string[];
  description: string | null;
  nextAiringEpisode: { episode: number; airingAt: number } | null;
  tags: { name: string; rank: number; isSpoiler: boolean }[];
  relations: MediaRelation[];
}

/** Saison : format série TV (TV, TV_SHORT) ou ONA (glossaire). */
export function isSeason(format: MediaFormat): boolean {
  return format === "TV" || format === "TV_SHORT" || format === "ONA";
}

/** OAV ou spécial (glossaire). */
export function isExtra(format: MediaFormat): boolean {
  return format === "OVA" || format === "SPECIAL";
}

export function isMovie(format: MediaFormat): boolean {
  return format === "MOVIE";
}

/** Formats gérés par l'application (les clips musicaux et formats inconnus sont ignorés). */
export function isCatalogFormat(format: MediaFormat): boolean {
  return isSeason(format) || isExtra(format) || isMovie(format);
}

/** Titre affiché : anglais s'il existe, sinon romaji, sinon natif (Q-10). */
export function displayTitle(media: Media): string {
  return media.title.english ?? media.title.romaji ?? media.title.native ?? `Anime n° ${media.id}`;
}

export class CatalogUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("Catalogue momentanément indisponible, réessayez dans une minute", { cause });
  }
}

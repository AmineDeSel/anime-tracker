// Libellés français des données AniList affichées sur les fiches.

export const FORMAT_LABELS: Record<string, string> = {
  TV: "Série TV",
  TV_SHORT: "Épisodes courts",
  ONA: "ONA",
  OVA: "OAV",
  SPECIAL: "Spécial",
  MOVIE: "Film",
};

export const STATUS_LABELS: Record<string, string> = {
  RELEASING: "En diffusion",
  NOT_YET_RELEASED: "Pas encore diffusé",
  HIATUS: "En pause",
  CANCELLED: "Annulé",
};

export function yearLabel(year: number | null): string {
  return year === null ? "Année inconnue" : String(year);
}

export function episodesLabel(n: number | null): string {
  if (n === null) return "Nombre d'épisodes inconnu";
  return n === 1 ? "1 épisode" : `${n} épisodes`;
}

/** Durée d'un film : « 45 min », « 1 h 57 min », « 2 h ». */
export function durationLabel(minutes: number | null): string {
  if (minutes === null) return "Durée inconnue";
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export type SeriesStatus = "wishlist" | "watching" | "completed" | "dropped";
export type FilmStatus = "wishlist" | "seen";

/** RG-14, RG-20 : statut d'une série ; RG-16, RG-26 : statut d'un film. */
export const SERIES_STATUS_LABELS: Record<SeriesStatus, string> = {
  wishlist: "Wishlist",
  watching: "En cours",
  completed: "Terminé",
  dropped: "Arrêté",
};

export const FILM_STATUS_LABELS: Record<FilmStatus, string> = {
  wishlist: "Wishlist",
  seen: "Vu",
};

export const NOT_IN_LIST = "Pas dans ma liste";

/** Statut d'une série ou d'un film, quel que soit son type. */
export function statusLabel(kind: "series" | "film", status: SeriesStatus | FilmStatus): string {
  return kind === "series" ? SERIES_STATUS_LABELS[status as SeriesStatus] : FILM_STATUS_LABELS[status as FilmStatus];
}

/** RG-27, RG-31 : filtres de ma liste, avec leur valeur dans l'adresse (?statut=...) et dans l'API. */
export const LIST_FILTERS = [
  { slug: "", api: null, label: "Tout" },
  { slug: "wishlist", api: "wishlist", label: "Wishlist" },
  { slug: "en-cours", api: "watching", label: "En cours" },
  { slug: "termine", api: "completed", label: "Terminé" },
  { slug: "arrete", api: "dropped", label: "Arrêté" },
  { slug: "vu", api: "seen", label: "Vu" },
] as const;

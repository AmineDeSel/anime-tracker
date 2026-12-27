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

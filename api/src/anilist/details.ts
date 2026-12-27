import type { Catalog } from "./catalog.js";
import { GENRES } from "./genres.js";
import { compareByDate, resolveEntities, SeriesGraph } from "./series.js";
import { availability, countedEpisodes } from "../tracking/rules.js";
import { displayTitle, isExtra, isMovie, isSeason, type Media, type MediaFormat } from "./types.js";

const GENRE_LABELS = new Map(GENRES.map((g) => [g.value, g.label]));

export interface Link {
  id: number;
  title: string;
  startYear: number | null;
}

export interface Part {
  id: number;
  title: string;
  format: MediaFormat;
  status: Media["status"];
  startYear: number | null;
  episodes: number | null;
  /** RG-17, RG-19 : épisodes affichés (1 à shownEpisodes) et cochables (1 à releasedEpisodes). */
  shownEpisodes: number;
  releasedEpisodes: number;
  /** RG-28 : y de la progression « x / y » de la fiche (le prochain épisode annoncé n'est pas compté). */
  countedEpisodes: number;
}

export interface SeriesDetail {
  id: number;
  title: string;
  image: string | null;
  synopsis: string | null;
  genres: string[];
  /** Saisons par ordre de diffusion, puis OAV et spéciaux par ordre de diffusion (RG-14). */
  seasons: Part[];
  extras: Part[];
  /** RG-15 : films reliés, hors de la série. */
  films: Link[];
  /** RG-13 : spin-offs, qui forment leur propre série. */
  spinOffs: Link[];
}

export interface FilmDetail {
  id: number;
  title: string;
  image: string | null;
  synopsis: string | null;
  genres: string[];
  /** Durée en minutes. */
  duration: number | null;
  startYear: number | null;
  /** RG-16 : séries reliées. */
  series: Link[];
}

/** Libellés français des genres (H7), dans l'ordre de première apparition, sans doublon. */
function genresOf(media: Media[]): string[] {
  return [...new Set(media.flatMap((m) => m.genres))].map((g) => GENRE_LABELS.get(g) ?? g);
}

function link(m: Media): Link {
  return { id: m.id, title: displayTitle(m), startYear: m.startYear };
}

/** Une série et ses fiches, telles qu'AniList les décrit. */
export interface LoadedSeries {
  id: number;
  root: Media;
  seasons: Media[];
  extras: Media[];
  films: Media[];
  spinOffs: Media[];
}

/** Fiches dont les épisodes comptent pour RG-22 et RG-28 : les saisons, ou les OAV d'une série d'OAV (H11). */
export function countedParts(s: LoadedSeries): Media[] {
  return s.seasons.length > 0 ? s.seasons : s.extras;
}

/** Toutes les fiches dont l'utilisateur peut cocher les épisodes : saisons, OAV et spéciaux. */
export function memberParts(s: LoadedSeries): Media[] {
  return [...s.seasons, ...s.extras];
}

/**
 * Charge une série (RG-12 à RG-15). L'identifiant demandé peut être celui de n'importe quelle
 * fiche de la série. Renvoie null si la fiche n'existe pas ou n'appartient à aucune série
 * (un film, par exemple).
 */
export async function loadSeries(catalog: Catalog, id: number): Promise<LoadedSeries | null> {
  const graph = new SeriesGraph(catalog);
  const entity = (await resolveEntities(catalog, [id], graph)).get(id);
  if (!entity || entity.kind !== "series") return null;

  const seasons = entity.seasons;
  const extras = seasons.length > 0 ? await graph.extrasOfSeries(seasons) : await graph.extraCluster(entity.id);
  const members = [...seasons, ...extras];
  const memberIds = new Set(members.map((m) => m.id));

  // Films reliés à une fiche de la série, par n'importe quelle relation (RG-15) ;
  // fiches reliées par spin-off qui ne font pas partie de la série (RG-13).
  const filmIds = new Set<number>();
  const spinOffIds = new Set<number>();
  for (const m of members) {
    for (const r of m.relations) {
      if (r.isAdult || memberIds.has(r.id)) continue;
      if (isMovie(r.format)) filmIds.add(r.id);
      else if (r.type === "SPIN_OFF" && (isSeason(r.format) || isExtra(r.format))) spinOffIds.add(r.id);
    }
  }
  await graph.load([...filmIds, ...spinOffIds]);
  const loaded = (ids: Set<number>) =>
    [...ids].map((i) => graph.get(i)).filter((m): m is Media => !!m).sort(compareByDate);

  return { id: entity.id, root: entity.root, seasons, extras, films: loaded(filmIds), spinOffs: loaded(spinOffIds) };
}

/** Fiche série telle que l'API la renvoie (RG-14), avec les épisodes affichés et cochables à `now`. */
export function seriesView(s: LoadedSeries, now: number): SeriesDetail {
  const part = (m: Media): Part => {
    const a = availability(m, now);
    return {
      id: m.id,
      title: displayTitle(m),
      format: m.format,
      status: m.status,
      startYear: m.startYear,
      episodes: m.episodes,
      shownEpisodes: a.shown,
      releasedEpisodes: a.released,
      countedEpisodes: countedEpisodes(m, now),
    };
  };
  return {
    id: s.id,
    title: displayTitle(s.root),
    image: s.root.coverImage,
    synopsis: s.root.description,
    genres: genresOf(s.seasons.length > 0 ? s.seasons : [s.root, ...s.extras]),
    seasons: s.seasons.map(part),
    extras: s.extras.map(part),
    films: s.films.map(link),
    spinOffs: s.spinOffs.map(link),
  };
}

/** Fiche série complète (sans les données de l'utilisateur). */
export async function seriesDetail(catalog: Catalog, id: number): Promise<SeriesDetail | null> {
  const s = await loadSeries(catalog, id);
  return s ? seriesView(s, Date.now()) : null;
}

/** Fiche film (RG-16). Renvoie null si la fiche n'existe pas ou n'est pas un film. */
export async function filmDetail(catalog: Catalog, id: number): Promise<FilmDetail | null> {
  const graph = new SeriesGraph(catalog);
  await graph.load([id]);
  const film = graph.get(id);
  if (!film || !isMovie(film.format)) return null;

  // Séries reliées : la série de chaque saison, OAV ou spécial relié au film (tout type de relation).
  const related = film.relations.filter((r) => !r.isAdult && (isSeason(r.format) || isExtra(r.format))).map((r) => r.id);
  const entities = await resolveEntities(catalog, related, graph);
  const series = new Map<number, Link>();
  for (const e of entities.values()) {
    if (e?.kind === "series" && !series.has(e.id)) series.set(e.id, link(e.root));
  }

  return {
    id: film.id,
    title: displayTitle(film),
    image: film.coverImage,
    synopsis: film.description,
    genres: genresOf([film]),
    duration: film.duration,
    startYear: film.startYear,
    series: [...series.values()],
  };
}

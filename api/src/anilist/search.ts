import type { Catalog } from "./catalog.js";
import type { SearchParams } from "./client.js";
import { entityYears, resolveEntities, SeriesGraph, type Entity } from "./series.js";
import { displayTitle, type Media } from "./types.js";

export const RESULTS_PER_PAGE = 20; // RG-11
/**
 * Garde-fou : nombre maximal de pages AniList (50 fiches chacune) parcourues pour une recherche,
 * soit 200 fiches. Chaque page coûte une requête, plus l'exploration des suites : au-delà, une
 * seule recherche risquerait d'épuiser le quota d'AniList (30 requêtes par minute en mode dégradé).
 */
export const MAX_ANILIST_PAGES = 4;

export type SearchQuery =
  | { mode: "name"; text: string; year?: number; page: number }
  | { mode: "genre"; genre: string; year?: number; page: number };

export interface SearchItem {
  kind: "series" | "film";
  id: number;
  title: string;
  image: string | null;
  startYear: number | null;
}

export interface SearchResult {
  items: SearchItem[];
  page: number;
  hasNextPage: boolean;
}

/**
 * Forme de comparaison : sans majuscules ni accents (RG-08). Seuls les accents latins
 * (diacritiques U+0300 à U+036F) sont retirés : les signes des kanas japonais (dakuten)
 * ne sont pas des accents et restent distincts (が ≠ か).
 */
export function foldText(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** RG-08 : un titre romaji, anglais ou natif contient le texte, sans tenir compte des majuscules ni des accents. */
export function titleMatches(media: Media, text: string): boolean {
  const needle = foldText(text);
  return [media.title.romaji, media.title.english, media.title.native].some(
    (t) => t !== null && foldText(t).includes(needle),
  );
}

function toItem(entity: Entity): SearchItem {
  return {
    kind: entity.kind,
    id: entity.id,
    title: displayTitle(entity.root),
    image: entity.root.coverImage,
    startYear: entity.root.startYear,
  };
}

/**
 * Recherche par nom ou par genre, avec filtre année (RG-07 à RG-11, H6).
 *
 * Les pages AniList (50 fiches) sont parcourues dans l'ordre ; chaque fiche est remplacée
 * par son entité (série ou film), chaque entité n'apparaît qu'une fois (RG-09), à la place
 * de sa première fiche trouvée. On s'arrête dès qu'on sait remplir la page demandée et
 * s'il en existe une suivante.
 */
export async function searchCatalog(catalog: Catalog, query: SearchQuery): Promise<SearchResult> {
  const params: SearchParams =
    query.mode === "name"
      ? { search: query.text, sort: "SEARCH_MATCH" }
      : // Pour le genre, AniList filtre déjà sur l'année ; H6 est revérifié ensuite sur les saisons.
        { genre: query.genre, year: query.year, sort: "POPULARITY_DESC" };

  const wanted = query.page * RESULTS_PER_PAGE + 1; // +1 : savoir s'il existe une page suivante
  const entities: Entity[] = [];
  const seen = new Set<string>();
  let anilistPage = 1;
  let more = true;
  const graph = new SeriesGraph(catalog); // fiches partagées entre les pages AniList

  while (entities.length < wanted && more && anilistPage <= MAX_ANILIST_PAGES) {
    const page = await catalog.searchPage(params, anilistPage);
    more = page.hasNextPage;
    anilistPage++;

    let ids = page.ids;
    if (query.mode === "name") {
      const media = await catalog.getMedia(ids);
      ids = ids.filter((id) => {
        const m = media.get(id);
        return m !== undefined && titleMatches(m, query.text);
      });
    }

    const resolved = await resolveEntities(catalog, ids, graph);
    for (const id of ids) {
      const entity = resolved.get(id);
      if (!entity) continue;
      if (query.year !== undefined && !entityYears(entity).has(query.year)) continue;
      const key = `${entity.kind}:${entity.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      entities.push(entity);
    }
  }

  const start = (query.page - 1) * RESULTS_PER_PAGE;
  return {
    items: entities.slice(start, start + RESULTS_PER_PAGE).map(toItem),
    page: query.page,
    hasNextPage: entities.length > start + RESULTS_PER_PAGE,
  };
}

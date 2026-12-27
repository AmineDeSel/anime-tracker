import type { Media, MediaFormat, MediaStatus } from "./types.js";
import { CatalogUnavailableError } from "./types.js";

// Accès à l'API GraphQL d'AniList. Toutes les erreurs (réseau, délai dépassé, refus,
// limite de débit) deviennent une CatalogUnavailableError : l'appelant se replie sur le cache (ENF-05).

export interface SearchParams {
  search?: string;
  genre?: string;
  /** Années de début incluses (filtre côté AniList pour la recherche par genre). */
  year?: number;
  sort: "SEARCH_MATCH" | "POPULARITY_DESC";
}

export interface SearchPage {
  media: Media[];
  hasNextPage: boolean;
}

/** Ce dont l'application a besoin d'AniList. Les tests en fournissent une fausse version. */
export interface AniListApi {
  search(params: SearchParams, page: number): Promise<SearchPage>;
  byIds(ids: number[]): Promise<Media[]>;
}

export const PER_PAGE = 50; // maximum autorisé par AniList

const MEDIA_FIELDS = `
  id format status isAdult episodes duration genres description
  title { romaji english native }
  coverImage { large }
  startDate { year month day }
  nextAiringEpisode { episode airingAt }
  tags { name rank isMediaSpoiler isGeneralSpoiler }
  relations { edges { relationType node { id type format isAdult } } }
`;

const SEARCH_QUERY = `
query ($page: Int, $search: String, $genre: String, $from: FuzzyDateInt, $to: FuzzyDateInt, $sort: [MediaSort]) {
  Page(page: $page, perPage: ${PER_PAGE}) {
    pageInfo { hasNextPage }
    media(type: ANIME, isAdult: false, search: $search, genre: $genre,
          startDate_greater: $from, startDate_lesser: $to, sort: $sort) { ${MEDIA_FIELDS} }
  }
}`;

const BY_IDS_QUERY = `
query ($ids: [Int]) {
  Page(page: 1, perPage: ${PER_PAGE}) {
    media(type: ANIME, id_in: $ids) { ${MEDIA_FIELDS} }
  }
}`;

interface RawMedia {
  id: number;
  format: MediaFormat;
  status: MediaStatus;
  isAdult: boolean | null;
  episodes: number | null;
  duration: number | null;
  genres: string[] | null;
  description: string | null;
  title: { romaji: string | null; english: string | null; native: string | null };
  coverImage: { large: string | null } | null;
  startDate: { year: number | null; month: number | null; day: number | null } | null;
  nextAiringEpisode: { episode: number; airingAt: number } | null;
  tags: { name: string; rank: number; isMediaSpoiler: boolean; isGeneralSpoiler: boolean }[] | null;
  relations: { edges: { relationType: string; node: { id: number; type: string; format: MediaFormat; isAdult: boolean | null } | null }[] } | null;
}

/** Le synopsis AniList contient du HTML simple (<br>, <i>...) : on n'en garde que le texte. */
export function plainText(html: string | null): string | null {
  if (!html) return null;
  const text = html
    .replace(/\r\n?/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || null;
}

export function normalize(raw: RawMedia): Media {
  const d = raw.startDate;
  return {
    id: raw.id,
    format: raw.format,
    status: raw.status,
    isAdult: raw.isAdult ?? false,
    title: raw.title,
    coverImage: raw.coverImage?.large ?? null,
    startDate: d?.year ? d.year * 10000 + (d.month ?? 0) * 100 + (d.day ?? 0) : null,
    startYear: d?.year ?? null,
    episodes: raw.episodes,
    duration: raw.duration,
    genres: raw.genres ?? [],
    description: plainText(raw.description),
    nextAiringEpisode: raw.nextAiringEpisode,
    tags: (raw.tags ?? []).map((t) => ({ name: t.name, rank: t.rank, isSpoiler: t.isMediaSpoiler || t.isGeneralSpoiler })),
    // Seules les relations vers d'autres animes nous intéressent (pas les mangas, romans...).
    relations: (raw.relations?.edges ?? [])
      .filter((e) => e.node && e.node.type === "ANIME")
      .map((e) => ({ type: e.relationType, id: e.node!.id, format: e.node!.format, isAdult: e.node!.isAdult ?? false })),
  };
}

export interface HttpAniListOptions {
  endpoint?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  now?: () => number;
}

/**
 * Client HTTP réel. Il respecte la limite de débit d'AniList (90 requêtes par minute,
 * 30 en mode dégradé) : les requêtes partent une par une, et quand AniList annonce que le
 * quota est épuisé ou répond 429, on n'envoie plus rien jusqu'à la fin de la pause.
 */
export class HttpAniListApi implements AniListApi {
  private queue: Promise<unknown> = Promise.resolve();
  private blockedUntil = 0;
  private readonly endpoint: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;

  constructor(options: HttpAniListOptions = {}) {
    this.endpoint = options.endpoint ?? "https://graphql.anilist.co";
    this.timeoutMs = options.timeoutMs ?? 8000;
    this.fetchFn = options.fetchFn ?? fetch;
    this.now = options.now ?? Date.now;
  }

  async search(params: SearchParams, page: number): Promise<SearchPage> {
    const data = await this.request<{ Page: { pageInfo: { hasNextPage: boolean }; media: RawMedia[] } }>(SEARCH_QUERY, {
      page,
      search: params.search,
      genre: params.genre,
      // FuzzyDateInt AAAAMMJJ : du 1er janvier (dates partielles AAAA0000 comprises) au 31 décembre.
      from: params.year ? params.year * 10000 - 1 : undefined,
      to: params.year ? (params.year + 1) * 10000 : undefined,
      sort: [params.sort],
    });
    return { media: data.Page.media.map(normalize), hasNextPage: data.Page.pageInfo.hasNextPage };
  }

  async byIds(ids: number[]): Promise<Media[]> {
    const result: Media[] = [];
    for (let i = 0; i < ids.length; i += PER_PAGE) {
      const data = await this.request<{ Page: { media: RawMedia[] } }>(BY_IDS_QUERY, { ids: ids.slice(i, i + PER_PAGE) });
      result.push(...data.Page.media.map(normalize));
    }
    return result;
  }

  private request<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const run = () => this.send<T>(query, variables);
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }

  private async send<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    if (this.now() < this.blockedUntil) throw new CatalogUnavailableError("limite de débit AniList");

    let res: Response;
    try {
      res = await this.fetchFn(this.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw new CatalogUnavailableError(err);
    }

    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("retry-after")) || 60;
      this.blockedUntil = this.now() + retryAfter * 1000;
      throw new CatalogUnavailableError("AniList : 429");
    }
    const remaining = Number(res.headers.get("x-ratelimit-remaining"));
    const reset = Number(res.headers.get("x-ratelimit-reset"));
    if (res.headers.has("x-ratelimit-remaining") && remaining <= 0) {
      this.blockedUntil = reset ? reset * 1000 : this.now() + 60_000;
    }

    const body = (await res.json().catch(() => null)) as { data?: T; errors?: unknown } | null;
    if (!res.ok || !body?.data) throw new CatalogUnavailableError(`AniList : ${res.status}`);
    return body.data;
  }
}

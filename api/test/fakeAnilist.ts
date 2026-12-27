import type { AniListApi, SearchPage, SearchParams } from "../src/anilist/client.js";
import { PER_PAGE } from "../src/anilist/client.js";
import { CatalogUnavailableError, type Media, type MediaFormat } from "../src/anilist/types.js";

type Rel = [type: string, id: number];

/** Fabrique une fiche AniList minimale pour les tests. */
export function media(
  id: number,
  format: MediaFormat,
  title: string,
  year: number | null,
  relations: Rel[] = [],
  extra: Partial<Media> = {},
): Media {
  return {
    id,
    format,
    status: "FINISHED",
    isAdult: false,
    title: { romaji: title, english: null, native: null },
    coverImage: `https://img.example/${id}.jpg`,
    startDate: year ? year * 10000 + 101 : null,
    startYear: year,
    episodes: 12,
    duration: 24,
    genres: ["Action"],
    description: null,
    nextAiringEpisode: null,
    tags: [],
    relations: [],
    ...extra,
    // les formats des fiches reliées sont résolus par FakeAniList.add
    _rels: relations,
  } as Media & { _rels: Rel[] };
}

/**
 * Faux AniList en mémoire. Les résultats de recherche sont fixés par le test (pour imiter
 * la recherche approximative d'AniList, qui renvoie aussi des titres qui ne contiennent pas le texte).
 */
export class FakeAniList implements AniListApi {
  readonly db = new Map<number, Media>();
  results: number[] = [];
  down = false;
  calls = { search: 0, byIds: 0 };
  lastSearch: SearchParams | null = null;

  add(...list: Media[]): this {
    for (const m of list) this.db.set(m.id, m);
    // relations : on renseigne le format et le caractère « adulte » de la fiche reliée
    for (const m of this.db.values()) {
      const rels = (m as Media & { _rels?: Rel[] })._rels ?? [];
      m.relations = rels.map(([type, id]) => ({
        type,
        id,
        format: this.db.get(id)?.format ?? "TV",
        isAdult: this.db.get(id)?.isAdult ?? false,
      }));
    }
    return this;
  }

  async search(params: SearchParams, page: number): Promise<SearchPage> {
    this.calls.search++;
    this.lastSearch = params;
    if (this.down) throw new CatalogUnavailableError("panne simulée");
    const ids = this.results.slice((page - 1) * PER_PAGE, page * PER_PAGE);
    return {
      media: ids.map((id) => this.clean(this.db.get(id)!)),
      hasNextPage: this.results.length > page * PER_PAGE,
    };
  }

  async byIds(ids: number[]): Promise<Media[]> {
    this.calls.byIds++;
    if (this.down) throw new CatalogUnavailableError("panne simulée");
    return ids.flatMap((id) => (this.db.has(id) ? [this.clean(this.db.get(id)!)] : []));
  }

  private clean(m: Media): Media {
    const { _rels, ...rest } = m as Media & { _rels?: Rel[] };
    return structuredClone(rest);
  }
}

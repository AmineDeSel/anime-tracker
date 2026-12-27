import type { Catalog } from "./catalog.js";
import { isCatalogFormat, isExtra, isMovie, isSeason, type Media } from "./types.js";

// Regroupement des fiches AniList en séries (RG-12, RG-13, RG-15, H1, H11).
//
// - Saisons (TV, TV_SHORT, ONA) : une série = les saisons reliées entre elles, de proche
//   en proche, par une relation suite (SEQUEL) ou préquelle (PREQUEL). Un spin-off n'est
//   pas une suite : il démarre sa propre série (RG-13).
// - Identité de la série : l'identifiant AniList de sa première saison diffusée.
// - OAV / spécial : rattaché à la série d'une saison avec laquelle il a une relation, de
//   n'importe quel type (H1) ; s'il n'est relié à aucune saison, il forme sa propre série (H11).
// - Film : toujours une entité à part, jamais membre d'une série (RG-15).

export type EntityKind = "series" | "film";

export interface Entity {
  kind: EntityKind;
  /** Identifiant de l'entité : celui de la première saison (série) ou du film. */
  id: number;
  /** Fiche qui donne le titre, l'image et l'année de l'entité. */
  root: Media;
  /** Saisons de la série par ordre de diffusion (vide pour un film ou un OAV isolé). */
  seasons: Media[];
}

/** Garde-fou : nombre maximal de saisons explorées pour une même résolution. */
const MAX_EXPLORED = 300;

function compareByDate(a: Media, b: Media): number {
  const da = a.startDate ?? Number.MAX_SAFE_INTEGER;
  const db = b.startDate ?? Number.MAX_SAFE_INTEGER;
  return da - db || a.id - b.id;
}

/** Saisons reliées par suite ou préquelle (hors fiches « adulte », H2). */
function seasonLinks(media: Media): number[] {
  return media.relations
    .filter((r) => (r.type === "SEQUEL" || r.type === "PREQUEL") && isSeason(r.format) && !r.isAdult)
    .map((r) => r.id);
}

/** Saisons avec lesquelles un OAV ou un spécial a une relation, de n'importe quel type (H1). */
function relatedSeasons(media: Media): number[] {
  return media.relations.filter((r) => isSeason(r.format) && !r.isAdult).map((r) => r.id);
}

/**
 * Entité (série ou film) de chaque fiche demandée. Une fiche inconnue, « adulte » ou d'un
 * format non géré (clip musical...) donne null.
 */
export async function resolveEntities(catalog: Catalog, ids: number[]): Promise<Map<number, Entity | null>> {
  const known = await catalog.getMedia(ids);

  // 1. Saisons de départ : les saisons demandées et celles auxquelles les OAV sont reliés.
  const seeds = new Set<number>();
  for (const id of ids) {
    const m = known.get(id);
    if (!m) continue;
    if (isSeason(m.format)) seeds.add(id);
    else if (isExtra(m.format)) relatedSeasons(m).forEach((s) => seeds.add(s));
  }

  // 2. Exploration des suites et préquelles, un niveau à la fois : chaque niveau ne
  //    coûte qu'une requête AniList groupée pour les fiches absentes du cache.
  const explored = new Set<number>();
  let frontier = [...seeds];
  while (frontier.length > 0 && explored.size < MAX_EXPLORED) {
    const missing = frontier.filter((id) => !known.has(id));
    if (missing.length > 0) {
      for (const [id, m] of await catalog.getMedia(missing)) known.set(id, m);
    }
    const next = new Set<number>();
    for (const id of frontier) {
      explored.add(id);
      const m = known.get(id);
      if (!m || !isSeason(m.format)) continue;
      for (const n of seasonLinks(m)) if (!explored.has(n)) next.add(n);
    }
    frontier = [...next];
  }

  // 3. Composantes : saisons reliées entre elles (union-find).
  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let r = x;
    while (parent.get(r) !== undefined && parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  const seasons = [...explored].map((id) => known.get(id)).filter((m): m is Media => !!m && isSeason(m.format));
  for (const s of seasons) parent.set(s.id, s.id);
  for (const s of seasons) for (const n of seasonLinks(s)) if (parent.has(n)) union(s.id, n);

  const components = new Map<number, Media[]>();
  for (const s of seasons) {
    const r = find(s.id);
    components.set(r, [...(components.get(r) ?? []), s]);
  }
  const seriesOf = new Map<number, Entity>();
  for (const members of components.values()) {
    members.sort(compareByDate);
    const entity: Entity = { kind: "series", id: members[0]!.id, root: members[0]!, seasons: members };
    for (const m of members) seriesOf.set(m.id, entity);
  }

  // 4. Entité de chaque fiche demandée.
  const result = new Map<number, Entity | null>();
  for (const id of ids) {
    const m = known.get(id);
    if (!m || !isCatalogFormat(m.format)) {
      result.set(id, null);
    } else if (isMovie(m.format)) {
      result.set(id, { kind: "film", id, root: m, seasons: [] });
    } else if (isSeason(m.format)) {
      result.set(id, seriesOf.get(id) ?? null);
    } else {
      // OAV / spécial : série de la plus ancienne saison reliée (Q-13), sinon série propre (H11).
      const candidates = relatedSeasons(m)
        .map((s) => seriesOf.get(s))
        .filter((e): e is Entity => !!e)
        .sort((a, b) => compareByDate(a.root, b.root));
      result.set(id, candidates[0] ?? { kind: "series", id, root: m, seasons: [] });
    }
  }
  return result;
}

/** H6 : années de début des saisons de l'entité (ou de la fiche elle-même pour un film ou un OAV isolé). */
export function entityYears(entity: Entity): Set<number> {
  const list = entity.seasons.length > 0 ? entity.seasons : [entity.root];
  return new Set(list.map((m) => m.startYear).filter((y): y is number => y !== null));
}

import type { Catalog } from "./catalog.js";
import { isCatalogFormat, isExtra, isMovie, isSeason, type Media, type MediaRelation } from "./types.js";

// Regroupement des fiches AniList en séries (spec V1.6 : RG-12, RG-13, RG-15, H1, H11).
//
// - Saisons (TV, TV_SHORT, ONA) : une série regroupe les saisons reliées, de proche en proche,
//   par une relation suite (SEQUEL) ou préquelle (PREQUEL), directement ou par l'intermédiaire
//   d'une fiche qui n'est pas une saison (saison 1 → film → saison 2). Le film intermédiaire
//   reste hors de la série (RG-15).
// - Identité de la série : l'identifiant AniList de sa première saison diffusée.
// - OAV / spécial (H1) : rattaché à la série d'une saison avec laquelle il a une relation, ou à
//   la série d'un OAV ou spécial déjà rattaché. Relié à deux séries : celle de la saison reliée
//   la plus ancienne. Une relation spin-off ne rattache jamais (RG-13, Q-19).
// - H11 : une chaîne d'OAV et de spéciaux reliée à aucune saison forme sa propre série,
//   identifiée par sa fiche la plus ancienne.
// - Film : toujours une entité à part (RG-15).

export type EntityKind = "series" | "film";

export interface Entity {
  kind: EntityKind;
  /** Identifiant de l'entité : celui de la première saison (série), de la première fiche (H11) ou du film. */
  id: number;
  /** Fiche qui donne le titre, l'image et l'année de l'entité. */
  root: Media;
  /** Saisons de la série par ordre de diffusion (vide pour un film ou une série d'OAV, H11). */
  seasons: Media[];
}

/** Garde-fou : nombre maximal de fiches explorées pour une même résolution. */
const MAX_EXPLORED = 300;

export function compareByDate(a: Media, b: Media): number {
  const da = a.startDate ?? Number.MAX_SAFE_INTEGER;
  const db = b.startDate ?? Number.MAX_SAFE_INTEGER;
  return da - db || a.id - b.id;
}

const usable = (r: MediaRelation) => !r.isAdult && isCatalogFormat(r.format); // H2

/** Relations suite ou préquelle vers une fiche gérée (saison, OAV, spécial, film). */
function sequelLinks(m: Media): MediaRelation[] {
  return m.relations.filter((r) => usable(r) && (r.type === "SEQUEL" || r.type === "PREQUEL"));
}

/** Relations qui rattachent un OAV ou un spécial (H1) : tout type sauf spin-off, vers une saison ou un OAV. */
function attachLinks(m: Media): MediaRelation[] {
  return m.relations.filter(
    (r) => usable(r) && r.type !== "SPIN_OFF" && (isSeason(r.format) || isExtra(r.format)),
  );
}

/**
 * Graphe des fiches AniList chargées pendant une requête. Les fiches sont lues dans le
 * catalogue (cache, puis AniList) par lots : chaque niveau d'exploration coûte au plus une
 * requête AniList groupée.
 */
export class SeriesGraph {
  private readonly known = new Map<number, Media>();
  private readonly absent = new Set<number>();
  /** Saison → membres (saisons) de sa série, triés par date de diffusion. */
  private readonly seriesOfSeason = new Map<number, Media[]>();

  constructor(private readonly catalog: Catalog) {}

  get(id: number): Media | undefined {
    return this.known.get(id);
  }

  async load(ids: Iterable<number>): Promise<void> {
    const missing = [...new Set(ids)].filter((id) => !this.known.has(id) && !this.absent.has(id));
    if (missing.length === 0) return;
    const found = await this.catalog.getMedia(missing);
    for (const id of missing) {
      const m = found.get(id);
      if (m) this.known.set(id, m);
      else this.absent.add(id); // inexistante ou « adulte » (H2)
    }
  }

  /** Calcule la série de chacune des saisons données (RG-12). */
  async seasonSeries(seeds: number[]): Promise<void> {
    const seasons = new Set<number>();
    const bridges = new Set<number>(); // fiches intermédiaires (films, OAV, spéciaux)
    let frontier = seeds.filter((id) => !this.seriesOfSeason.has(id));

    while (frontier.length > 0 && seasons.size + bridges.size < MAX_EXPLORED) {
      await this.load(frontier);
      const next = new Set<number>();
      for (const id of frontier) {
        const m = this.get(id);
        if (!m) continue;
        if (isSeason(m.format)) {
          if (seasons.has(id)) continue;
          seasons.add(id);
          for (const r of sequelLinks(m)) {
            if (!seasons.has(r.id) && !bridges.has(r.id)) next.add(r.id);
          }
        } else {
          if (bridges.has(id)) continue;
          bridges.add(id);
          // Une fiche intermédiaire ne relie que des saisons (pas de chaîne de films).
          for (const r of sequelLinks(m)) if (isSeason(r.format) && !seasons.has(r.id)) next.add(r.id);
        }
      }
      frontier = [...next];
    }

    // Composantes (union-find) : saison–saison, ou saison–intermédiaire–saison.
    const parent = new Map<number, number>();
    for (const id of seasons) parent.set(id, id);
    const find = (x: number): number => {
      while (parent.get(x) !== x) {
        const p = parent.get(x)!;
        parent.set(x, parent.get(p)!);
        x = p;
      }
      return x;
    };
    const union = (a: number, b: number) => {
      if (parent.has(a) && parent.has(b)) parent.set(find(b), find(a));
    };
    const seasonNeighbours = (m: Media) => sequelLinks(m).filter((r) => seasons.has(r.id)).map((r) => r.id);
    for (const id of seasons) {
      const m = this.get(id)!;
      for (const r of sequelLinks(m)) {
        if (seasons.has(r.id)) union(id, r.id);
        else if (bridges.has(r.id)) for (const t of seasonNeighbours(this.get(r.id)!)) union(id, t);
      }
    }
    for (const id of bridges) {
      const linked = seasonNeighbours(this.get(id)!);
      for (const t of linked.slice(1)) union(linked[0]!, t);
    }

    const groups = new Map<number, Media[]>();
    for (const id of seasons) {
      const r = find(id);
      groups.set(r, [...(groups.get(r) ?? []), this.get(id)!]);
    }
    for (const members of groups.values()) {
      members.sort(compareByDate);
      for (const m of members) this.seriesOfSeason.set(m.id, members);
    }
  }

  /** Série d'une saison (seasonSeries doit avoir été appelée). */
  seriesSeasons(seasonId: number): Media[] | undefined {
    return this.seriesOfSeason.get(seasonId);
  }

  /** Plus ancienne saison directement reliée à un OAV ou spécial (H1), parmi les fiches chargées. */
  private earliestLinkedSeason(extra: Media): Media | undefined {
    return attachLinks(extra)
      .filter((r) => isSeason(r.format))
      .map((r) => this.get(r.id))
      .filter((s): s is Media => !!s && isSeason(s.format))
      .sort(compareByDate)[0];
  }

  /**
   * Rattachement d'un OAV ou spécial (H1, H11) : la saison par laquelle il rejoint une série,
   * ou, s'il n'est relié à aucune saison, les fiches de sa chaîne d'OAV et de spéciaux.
   */
  async anchorOfExtra(extraId: number): Promise<{ season: Media } | { cluster: Media[] }> {
    const visited = new Set([extraId]);
    let frontier = [extraId];
    while (frontier.length > 0 && visited.size < MAX_EXPLORED) {
      await this.load(frontier);
      const level = frontier.map((id) => this.get(id)).filter((m): m is Media => !!m && isExtra(m.format));
      await this.load(level.flatMap((m) => attachLinks(m).filter((r) => isSeason(r.format)).map((r) => r.id)));
      // Au niveau le plus proche qui touche une saison : la saison la plus ancienne.
      const season = level
        .map((m) => this.earliestLinkedSeason(m))
        .filter((s): s is Media => !!s)
        .sort(compareByDate)[0];
      if (season) return { season };
      const next: number[] = [];
      for (const m of level) {
        for (const r of attachLinks(m)) {
          if (isExtra(r.format) && !visited.has(r.id)) {
            visited.add(r.id);
            next.push(r.id);
          }
        }
      }
      frontier = next;
    }
    const cluster = [...visited].map((id) => this.get(id)).filter((m): m is Media => !!m && isExtra(m.format));
    return { cluster: cluster.sort(compareByDate) };
  }

  /**
   * OAV et spéciaux d'une série (H1) : reliés à l'une de ses saisons, ou de proche en proche à un
   * OAV déjà rattaché. Un OAV dont la saison reliée la plus ancienne appartient à une autre série
   * est écarté.
   */
  async extrasOfSeries(seasons: Media[]): Promise<Media[]> {
    const members = new Set(seasons.map((s) => s.id));
    const visited = new Set<number>();
    let frontier: number[] = [];
    for (const s of seasons) {
      for (const r of attachLinks(s)) {
        if (isExtra(r.format) && !visited.has(r.id)) {
          visited.add(r.id);
          frontier.push(r.id);
        }
      }
    }

    const included: Media[] = [];
    while (frontier.length > 0 && visited.size < MAX_EXPLORED) {
      await this.load(frontier);
      const level = frontier.map((id) => this.get(id)).filter((m): m is Media => !!m && isExtra(m.format));
      await this.load(level.flatMap((m) => attachLinks(m).filter((r) => isSeason(r.format)).map((r) => r.id)));
      const next: number[] = [];
      for (const m of level) {
        const earliest = this.earliestLinkedSeason(m);
        if (earliest && !members.has(earliest.id)) continue; // rattaché à une autre série
        included.push(m);
        for (const r of attachLinks(m)) {
          if (isExtra(r.format) && !visited.has(r.id)) {
            visited.add(r.id);
            next.push(r.id);
          }
        }
      }
      frontier = next;
    }
    return included.sort(compareByDate);
  }

  /** Extensions d'une série d'OAV (H11) : la chaîne complète de ses OAV et spéciaux. */
  async extraCluster(extraId: number): Promise<Media[]> {
    const anchor = await this.anchorOfExtra(extraId);
    return "cluster" in anchor ? anchor.cluster : [];
  }
}

function seriesEntity(seasons: Media[]): Entity {
  return { kind: "series", id: seasons[0]!.id, root: seasons[0]!, seasons };
}

/**
 * Entité (série ou film) de chaque fiche demandée. Une fiche inconnue, « adulte » ou d'un
 * format non géré (clip musical...) donne null.
 */
export async function resolveEntities(
  catalog: Catalog,
  ids: number[],
  graph = new SeriesGraph(catalog),
): Promise<Map<number, Entity | null>> {
  await graph.load(ids);
  const media = ids.map((id) => graph.get(id)).filter((m): m is Media => !!m);

  // OAV et spéciaux : saison de rattachement (le plus souvent une relation directe).
  const anchors = new Map<number, { season: Media } | { cluster: Media[] }>();
  for (const m of media) if (isExtra(m.format)) anchors.set(m.id, await graph.anchorOfExtra(m.id));

  const seeds = media.filter((m) => isSeason(m.format)).map((m) => m.id);
  for (const a of anchors.values()) if ("season" in a) seeds.push(a.season.id);
  await graph.seasonSeries(seeds);

  const result = new Map<number, Entity | null>();
  for (const id of ids) {
    const m = graph.get(id);
    if (!m || !isCatalogFormat(m.format)) {
      result.set(id, null);
    } else if (isMovie(m.format)) {
      result.set(id, { kind: "film", id, root: m, seasons: [] });
    } else if (isSeason(m.format)) {
      const seasons = graph.seriesSeasons(id);
      result.set(id, seasons ? seriesEntity(seasons) : null);
    } else {
      const anchor = anchors.get(id)!;
      if ("season" in anchor) {
        const seasons = graph.seriesSeasons(anchor.season.id);
        result.set(id, seasons ? seriesEntity(seasons) : null);
      } else {
        const root = anchor.cluster[0] ?? m;
        result.set(id, { kind: "series", id: root.id, root, seasons: [] });
      }
    }
  }
  return result;
}

/** H6 : années de début des saisons de l'entité (ou de la fiche elle-même pour un film ou une série d'OAV). */
export function entityYears(entity: Entity): Set<number> {
  const list = entity.seasons.length > 0 ? entity.seasons : [entity.root];
  return new Set(list.map((m) => m.startYear).filter((y): y is number => y !== null));
}

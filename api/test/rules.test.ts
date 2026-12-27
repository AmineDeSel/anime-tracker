import { describe, expect, it } from "vitest";
import {
  availability,
  countedEpisodes,
  isComplete,
  progress,
  statusAfterCheck,
  statusAfterRefresh,
  statusAfterUncheck,
  type EpisodeSource,
  type SeriesStatus,
} from "../src/tracking/rules.js";

const NOW = Date.UTC(2026, 11, 27, 12, 0, 0);
const inHours = (h: number) => Math.floor((NOW + h * 3600_000) / 1000);
const src = (s: Partial<EpisodeSource>): EpisodeSource => ({ status: "FINISHED", episodes: 12, nextAiringEpisode: null, ...s });

describe("épisodes affichés et cochables (RG-17, RG-19)", () => {
  it.each<[string, Partial<EpisodeSource>, number, number]>([
    ["saison terminée", {}, 12, 12],
    ["en diffusion, épisode 5 annoncé demain", { status: "RELEASING", nextAiringEpisode: { episode: 5, airingAt: inHours(24) } }, 12, 4],
    ["en diffusion, épisode 5 sorti il y a 1 h (cache)", { status: "RELEASING", nextAiringEpisode: { episode: 5, airingAt: inHours(-1) } }, 12, 5],
    ["en diffusion, épisode 1 annoncé", { status: "RELEASING", nextAiringEpisode: { episode: 1, airingAt: inHours(2) } }, 12, 0],
    ["nombre inconnu, épisode 1101 annoncé (One Piece)", { status: "RELEASING", episodes: null, nextAiringEpisode: { episode: 1101, airingAt: inHours(48) } }, 1101, 1100],
    ["nombre inconnu, épisode 7 sorti (cache)", { status: "RELEASING", episodes: null, nextAiringEpisode: { episode: 7, airingAt: inHours(-2) } }, 7, 7],
    ["nombre inconnu, rien d'annoncé", { status: "RELEASING", episodes: null }, 0, 0],
    ["terminée, nombre inconnu", { episodes: null }, 0, 0],
    ["pas encore diffusée, 12 épisodes", { status: "NOT_YET_RELEASED" }, 12, 0],
    ["en diffusion sans prochain épisode (Q-24)", { status: "RELEASING", episodes: 8 }, 8, 8],
  ])("%s → %i affichés, %i cochables", (_cas, s, shown, released) => {
    expect(availability(src(s), NOW)).toEqual({ shown, released });
  });
});

describe("série terminée ? (RG-22)", () => {
  const all = (n: number) => new Set(Array.from({ length: n }, (_, i) => i + 1));
  it.each<[string, Parameters<typeof isComplete>[0], boolean]>([
    ["toutes les saisons terminées et cochées", [{ source: src({ episodes: 2 }), watched: all(2) }, { source: src({ episodes: 3 }), watched: all(3) }], true],
    ["un épisode manquant", [{ source: src({ episodes: 2 }), watched: all(2) }, { source: src({ episodes: 3 }), watched: new Set([1, 3]) }], false],
    ["une saison en diffusion, tout coché", [{ source: src({ episodes: 2, status: "RELEASING" }), watched: all(2) }], false],
    ["une saison au nombre d'épisodes inconnu (Q-25)", [{ source: src({ episodes: null }), watched: new Set() }], false],
    ["une saison annoncée, pas encore diffusée", [{ source: src({ episodes: 2 }), watched: all(2) }, { source: src({ status: "NOT_YET_RELEASED", episodes: 10 }), watched: new Set() }], false],
    ["épisodes cochés en trop, hors de 1 à N", [{ source: src({ episodes: 2 }), watched: new Set([1, 2, 3]) }], true],
    ["aucune saison", [], false],
  ])("%s → %s", (_cas, seasons, expected) => {
    expect(isComplete(seasons)).toBe(expected);
  });
});

// Tables de décision des transitions de statut.
describe("statut après avoir coché (RG-21, RG-22)", () => {
  it.each<[SeriesStatus | null, boolean, SeriesStatus]>([
    [null, false, "watching"],
    ["wishlist", false, "watching"],
    ["dropped", false, "watching"],
    ["watching", false, "watching"],
    ["completed", false, "completed"],
    [null, true, "completed"],
    ["wishlist", true, "completed"],
    ["dropped", true, "completed"],
    ["watching", true, "completed"],
  ])("%s, série complète après : %s → %s", (current, complete, expected) => {
    expect(statusAfterCheck(current, complete)).toBe(expected);
  });
});

describe("statut après avoir décoché (RG-23)", () => {
  it.each<[SeriesStatus, boolean, SeriesStatus]>([
    ["completed", true, "watching"],
    ["completed", false, "completed"],
    ["watching", true, "watching"],
    ["dropped", true, "dropped"],
    ["wishlist", false, "wishlist"],
  ])("%s, épisode de saison : %s → %s", (current, season, expected) => {
    expect(statusAfterUncheck(current, season)).toBe(expected);
  });
});

describe("réévaluation automatique (RG-22, Q-27)", () => {
  it.each<[SeriesStatus | null, boolean, SeriesStatus | null]>([
    ["watching", true, "completed"],
    ["watching", false, "watching"],
    ["dropped", true, "dropped"],
    ["wishlist", true, "wishlist"],
    [null, true, null],
    ["completed", false, "completed"],
  ])("%s, série complète : %s → %s", (current, complete, expected) => {
    expect(statusAfterRefresh(current, complete)).toBe(expected);
  });
});

describe("progression « x / y » (RG-28, Q-24)", () => {
  it.each<[string, Partial<EpisodeSource>, number]>([
    ["saison terminée de 12 épisodes", {}, 12],
    ["en diffusion, 12 annoncés, 4 sortis", { status: "RELEASING", nextAiringEpisode: { episode: 5, airingAt: inHours(24) } }, 12],
    ["nombre inconnu, épisode 1181 annoncé : y = épisodes sortis", { status: "RELEASING", episodes: null, nextAiringEpisode: { episode: 1181, airingAt: inHours(48) } }, 1180],
    ["nombre inconnu, épisode 7 sorti (cache)", { status: "RELEASING", episodes: null, nextAiringEpisode: { episode: 7, airingAt: inHours(-2) } }, 7],
    ["nombre inconnu, rien d'annoncé", { status: "RELEASING", episodes: null }, 0],
    ["pas encore diffusée, 12 épisodes", { status: "NOT_YET_RELEASED" }, 12],
  ])("%s → y = %i", (_cas, s, expected) => {
    expect(countedEpisodes(src(s), NOW)).toBe(expected);
  });

  it("additionne les saisons et ne compte pas un épisode coché au-delà du nombre connu", () => {
    const parts = [
      { source: src({ episodes: 3 }), watched: new Set([1, 2, 3]) },
      { source: src({ status: "RELEASING", episodes: null, nextAiringEpisode: { episode: 5, airingAt: inHours(1) } }), watched: new Set([1, 4]) },
      { source: src({ episodes: 2 }), watched: new Set([1, 5]) }, // épisode 5 : AniList en annonce désormais 2
    ];
    expect(progress(parts, NOW)).toEqual({ watched: 6, total: 9 });
  });

  it("aucune saison : 0 / 0", () => {
    expect(progress([], NOW)).toEqual({ watched: 0, total: 0 });
  });
});

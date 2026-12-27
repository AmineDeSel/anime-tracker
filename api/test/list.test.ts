import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Catalog } from "../src/anilist/catalog.js";
import { prisma } from "../src/db.js";
import { resetDb, testApp, VALID } from "./helpers.js";
import { FakeAniList, media } from "./fakeAnilist.js";

afterAll(() => prisma.$disconnect());
beforeEach(resetDb);

const inDays = (d: number) => Math.floor((Date.now() + d * 86_400_000) / 1000);

// Série 1 : S1 (3 épisodes) + S2 en diffusion (4 annoncés, 2 sortis) + OAV (2 épisodes).
// Série 10 : deux saisons terminées de 2 épisodes. Série 40 : nombre d'épisodes inconnu.
// Série 50 : OAV seuls (H11). Films 20 et 21.
function fixture() {
  return new FakeAniList().add(
    media(1, "TV", "Airing S1", 2024, [["SEQUEL", 2], ["SIDE_STORY", 5]], { episodes: 3 }),
    media(2, "TV", "Airing S2", 2026, [["PREQUEL", 1]], {
      episodes: 4,
      status: "RELEASING",
      nextAiringEpisode: { episode: 3, airingAt: inDays(1) },
    }),
    media(5, "OVA", "Airing OVA", 2025, [["PARENT", 1]], { episodes: 2 }),
    media(10, "TV", "Done S1", 2010, [["SEQUEL", 11]], { episodes: 2 }),
    media(11, "TV", "Done S2", 2012, [["PREQUEL", 10]], { episodes: 2 }),
    media(40, "TV", "Endless", 1999, [], { episodes: null, status: "RELEASING", nextAiringEpisode: { episode: 1181, airingAt: inDays(2) } }),
    media(50, "OVA", "Lonely OVA", 2001, [["SEQUEL", 51]], { episodes: 2 }),
    media(51, "OVA", "Lonely OVA 2", 2003, [["PREQUEL", 50]], { episodes: 1 }),
    media(20, "MOVIE", "A Movie", 2015, [], { duration: 100 }),
    media(21, "MOVIE", "B Movie", 2016, [], { duration: 90 }),
  );
}

async function user(app: ReturnType<typeof testApp>, username = VALID.username) {
  const a = request.agent(app);
  await a.post("/api/auth/register").send({ username, password: VALID.password });
  return a;
}

async function setup(anilist = fixture(), catalogOptions = {}) {
  const app = testApp({ catalog: new Catalog(anilist, catalogOptions) });
  return { app, anilist, a: await user(app) };
}

const check = (a: request.Agent, series: number, mediaId: number, ep: number) =>
  a.put(`/api/series/${series}/episodes/${mediaId}/${ep}`);
const list = async (a: request.Agent, status?: string) => {
  const res = await a.get("/api/my-list").query(status ? { status } : {});
  expect(res.status).toBe(200);
  return res.body.items as { kind: string; id: number; status: string; progress?: { watched: number; total: number }; updatedAt: string }[];
};
const keys = (items: { kind: string; id: number }[]) => items.map((i) => `${i.kind}:${i.id}`);

/** Fixe la date de dernière modification, pour des tris sans dépendre de l'horloge. */
async function setDate(kind: "series" | "film", id: number, iso: string) {
  const updatedAt = new Date(iso);
  if (kind === "series") await prisma.userSeries.updateMany({ where: { seriesId: id }, data: { updatedAt } });
  else await prisma.userFilm.updateMany({ where: { filmId: id }, data: { updatedAt } });
}

describe("ma liste (RG-27)", () => {
  it("vide pour un nouvel utilisateur", async () => {
    const { a } = await setup();
    expect(await list(a)).toEqual([]);
  });

  it("séries et films ayant un statut, avec titre, image, année et statut", async () => {
    const { a } = await setup();
    await a.put("/api/series/10/status").send({ status: "wishlist" });
    await a.put("/api/films/20/status").send({ status: "seen" });
    await a.get("/api/series/1"); // consulté sans statut : pas dans la liste
    const items = await list(a);
    expect(items).toHaveLength(2);
    expect(items.find((i) => i.kind === "series")).toMatchObject({
      id: 10, title: "Done S1", image: "https://img.example/10.jpg", startYear: 2010, status: "wishlist",
      progress: { watched: 0, total: 4 },
    });
    expect(items.find((i) => i.kind === "film")).toEqual({
      kind: "film", id: 20, title: "A Movie", image: "https://img.example/20.jpg", startYear: 2015, status: "seen",
      updatedAt: expect.any(String),
    });
  });

  it("filtrable par statut ; la wishlist regroupe séries et films (RG-31)", async () => {
    const { a } = await setup();
    await a.put("/api/series/10/status").send({ status: "wishlist" });
    await check(a, 1, 1, 1); // en cours
    await check(a, 40, 40, 1);
    await a.put("/api/series/40/status").send({ status: "dropped" });
    await a.put("/api/films/20/status").send({ status: "wishlist" });
    await a.put("/api/films/21/status").send({ status: "seen" });
    expect(keys(await list(a, "wishlist")).sort()).toEqual(["film:20", "series:10"]);
    expect(keys(await list(a, "watching"))).toEqual(["series:1"]);
    expect(keys(await list(a, "dropped"))).toEqual(["series:40"]);
    expect(keys(await list(a, "seen"))).toEqual(["film:21"]);
    expect(await list(a, "completed")).toEqual([]); // le front affiche « Aucun élément »
    expect(await list(a)).toHaveLength(5);
  });

  it("refuse un filtre inconnu", async () => {
    const { a } = await setup();
    for (const status of ["vu", "WISHLIST", "", "seen,wishlist"]) {
      const res = await a.get("/api/my-list").query({ status });
      expect(res.status, status).toBe(400);
      expect(res.body.error).toBe("Filtre invalide.");
    }
  });

  it("n'est pas paginée", async () => {
    const anilist = fixture();
    for (let id = 100; id < 160; id++) anilist.add(media(id, "MOVIE", `Film ${id}`, 2000, []));
    const { a } = await setup(anilist);
    for (let id = 100; id < 160; id++) await a.put(`/api/films/${id}/status`).send({ status: "wishlist" });
    expect(await list(a)).toHaveLength(60);
  });

  it("exige d'être connecté (RG-04)", async () => {
    const app = testApp({ catalog: new Catalog(fixture()) });
    expect((await request(app).get("/api/my-list")).status).toBe(401);
  });

  it("un utilisateur ne voit que sa liste (RG-05)", async () => {
    const { app, a } = await setup();
    await a.put("/api/series/10/status").send({ status: "wishlist" });
    const b = await user(app, "autre_user");
    expect(await list(b)).toEqual([]);
  });

  it("une série retirée ou un film passé hors liste disparaît", async () => {
    const { a } = await setup();
    await check(a, 10, 10, 1);
    await a.put("/api/films/20/status").send({ status: "seen" });
    await a.delete("/api/series/10");
    await a.put("/api/films/20/status").send({ status: null });
    expect(await list(a)).toEqual([]);
  });

  it("une fiche devenue « adulte » n'est plus affichée (H2), le suivi est conservé", async () => {
    const { a, anilist } = await setup(fixture(), { ttlMs: 0 });
    await a.put("/api/films/20/status").send({ status: "seen" });
    anilist.db.get(20)!.isAdult = true;
    expect(await list(a)).toEqual([]);
    expect(await prisma.userFilm.count()).toBe(1);
  });

  it("une fiche supprimée par AniList n'est plus affichée ; le suivi est conservé et revient avec elle", async () => {
    const { a, anilist } = await setup(fixture(), { ttlMs: 0 });
    await a.put("/api/films/20/status").send({ status: "seen" });
    await check(a, 10, 10, 1);
    const film = anilist.db.get(20)!;
    anilist.db.delete(20);
    expect(keys(await list(a))).toEqual(["series:10"]);
    expect((await a.get("/api/films/20")).status).toBe(404);
    expect(await prisma.userFilm.count()).toBe(1);
    anilist.db.set(20, film);
    expect(keys(await list(a)).sort()).toEqual(["film:20", "series:10"]);
  });

  it("AniList indisponible : la liste est servie depuis le cache (ENF-05)", async () => {
    const { a, anilist } = await setup(fixture(), { ttlMs: 0 });
    await a.put("/api/films/20/status").send({ status: "seen" });
    anilist.down = true;
    expect(keys(await list(a))).toEqual(["film:20"]);
  });

  it("réaligne une série dont l'identité a changé (nouvelle saison plus ancienne)", async () => {
    const { a } = await setup();
    await a.get("/api/series/1"); // fiches en cache
    const me = await prisma.user.findFirstOrThrow();
    await prisma.userSeries.create({ data: { userId: me.id, seriesId: 2, status: "watching", updatedAt: new Date() } });
    expect(keys(await list(a))).toEqual(["series:1"]);
    expect((await prisma.userSeries.findFirstOrThrow()).seriesId).toBe(1);
  });
});

describe("progression (RG-28)", () => {
  it("saisons seulement, pas les OAV ; saison en diffusion : nombre total annoncé", async () => {
    const { a } = await setup();
    await check(a, 1, 1, 1);
    await check(a, 1, 1, 2);
    await check(a, 1, 2, 1);
    await check(a, 1, 5, 1); // OAV : non compté
    expect((await list(a))[0]!.progress).toEqual({ watched: 3, total: 7 });
  });

  it("nombre d'épisodes inconnu : y = épisodes sortis, sans le prochain annoncé (Q-24)", async () => {
    const { a } = await setup();
    await check(a, 40, 40, 1);
    expect((await list(a))[0]!.progress).toEqual({ watched: 1, total: 1180 });
    const fiche = await a.get("/api/series/40");
    expect(fiche.body.seasons[0]).toMatchObject({ shownEpisodes: 1181, releasedEpisodes: 1180, countedEpisodes: 1180 });
  });

  it("série d'OAV (H11) : ses OAV comptent", async () => {
    const { a } = await setup();
    await check(a, 50, 51, 1);
    expect((await list(a))[0]).toMatchObject({ id: 50, progress: { watched: 1, total: 3 } });
  });
});

describe("tri par date de dernière modification (RG-29)", () => {
  it("du plus récent au plus ancien, séries et films mêlés", async () => {
    const { a } = await setup();
    await a.put("/api/series/10/status").send({ status: "wishlist" });
    await a.put("/api/films/20/status").send({ status: "wishlist" });
    await check(a, 1, 1, 1);
    await setDate("series", 10, "2026-12-20T10:00:00Z");
    await setDate("film", 20, "2026-12-22T10:00:00Z");
    await setDate("series", 1, "2026-12-21T10:00:00Z");
    expect(keys(await list(a))).toEqual(["film:20", "series:1", "series:10"]);
  });

  it("cocher un épisode remonte la série en tête", async () => {
    const { a } = await setup();
    await check(a, 1, 1, 1);
    await a.put("/api/films/20/status").send({ status: "seen" });
    await setDate("series", 1, "2026-12-20T10:00:00Z");
    await setDate("film", 20, "2026-12-21T10:00:00Z");
    await check(a, 1, 1, 2);
    expect(keys(await list(a))).toEqual(["series:1", "film:20"]);
  });

  it("changer le statut d'un film le remonte en tête", async () => {
    const { a } = await setup();
    await a.put("/api/films/20/status").send({ status: "wishlist" });
    await a.put("/api/series/10/status").send({ status: "wishlist" });
    await setDate("film", 20, "2026-12-20T10:00:00Z");
    await setDate("series", 10, "2026-12-21T10:00:00Z");
    await a.put("/api/films/20/status").send({ status: "seen" });
    expect(keys(await list(a))).toEqual(["film:20", "series:10"]);
  });
});

describe("réévaluation de RG-22 à l'affichage de ma liste (Q-27)", () => {
  async function allReleased() {
    const ctx = await setup(fixture(), { ttlMs: 0 });
    ctx.anilist.db.get(2)!.nextAiringEpisode = { episode: 5, airingAt: inDays(-1) }; // 4 épisodes sortis
    for (const [m, e] of [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [2, 4]]) await check(ctx.a, 1, m!, e!);
    await setDate("series", 1, "2026-12-20T10:00:00Z");
    return ctx;
  }
  const finishS2 = (anilist: FakeAniList) => {
    anilist.db.get(2)!.status = "FINISHED";
    anilist.db.get(2)!.nextAiringEpisode = null;
  };

  it("une série en cours dont la dernière saison a fini sa diffusion passe à terminé, sans changer sa date", async () => {
    const { a, anilist } = await allReleased();
    expect(keys(await list(a, "watching"))).toEqual(["series:1"]);
    finishS2(anilist);
    expect(await list(a, "watching")).toEqual([]);
    const [item] = await list(a, "completed");
    expect(item).toMatchObject({ id: 1, status: "completed", updatedAt: "2026-12-20T10:00:00.000Z" });
  });

  it("une série arrêtée ou en wishlist garde son statut", async () => {
    const { a, anilist } = await allReleased();
    await a.put("/api/series/1/status").send({ status: "dropped" });
    finishS2(anilist);
    expect((await list(a))[0]!.status).toBe("dropped");
  });
});

describe("ajout en wishlist depuis la recherche (RG-30)", () => {
  async function search(a: request.Agent) {
    const res = await a.get("/api/search").query({ q: "movie" });
    return Object.fromEntries(res.body.items.map((i: { kind: string; id: number; myStatus: string | null }) => [`${i.kind}:${i.id}`, i.myStatus]));
  }

  it("chaque résultat porte le statut de l'utilisateur, null s'il n'est pas dans sa liste", async () => {
    const anilist = fixture();
    anilist.results = [20, 21];
    const { a } = await setup(anilist);
    expect(await search(a)).toEqual({ "film:20": null, "film:21": null });
    await a.put("/api/films/20/status").send({ status: "wishlist" }); // le bouton du résultat
    await a.put("/api/films/21/status").send({ status: "seen" });
    expect(await search(a)).toEqual({ "film:20": "wishlist", "film:21": "seen" });
  });

  it("série : statut sur l'entrée de la série, quel que soit le titre trouvé", async () => {
    const anilist = fixture();
    anilist.results = [2];
    const { a } = await setup(anilist);
    const res = await a.get("/api/search").query({ q: "airing" });
    expect(res.body.items).toMatchObject([{ kind: "series", id: 1, myStatus: null }]);
    await a.put("/api/series/1/status").send({ status: "wishlist" });
    const again = await a.get("/api/search").query({ q: "airing" });
    expect(again.body.items).toMatchObject([{ kind: "series", id: 1, myStatus: "wishlist" }]);
    expect(keys(await list(a, "wishlist"))).toEqual(["series:1"]);
  });

  it("le statut d'un autre utilisateur n'apparaît pas (RG-05)", async () => {
    const anilist = fixture();
    anilist.results = [20];
    const { app, a } = await setup(anilist);
    await a.put("/api/films/20/status").send({ status: "seen" });
    const b = await user(app, "autre_user");
    expect(await search(b)).toEqual({ "film:20": null });
  });
});

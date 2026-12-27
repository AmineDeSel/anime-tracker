import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Catalog } from "../src/anilist/catalog.js";
import { prisma } from "../src/db.js";
import { resetDb, testApp, VALID } from "./helpers.js";
import { FakeAniList, media } from "./fakeAnilist.js";

afterAll(() => prisma.$disconnect());
beforeEach(resetDb);

const inDays = (d: number) => Math.floor((Date.now() + d * 86_400_000) / 1000);

// Série 1 : S1 terminée (3 épisodes) + S2 en diffusion (4 épisodes, le 3e sort demain) + OAV (2 épisodes).
// Série 10 : deux saisons terminées de 2 épisodes, sans OAV.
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
    media(20, "MOVIE", "A Movie", 2015, [], { duration: 100 }),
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
const uncheck = (a: request.Agent, series: number, mediaId: number, ep: number) =>
  a.delete(`/api/series/${series}/episodes/${mediaId}/${ep}`);
const status = async (a: request.Agent, series: number) => (await a.get(`/api/series/${series}`)).body.my.status;
const updatedAt = async () => (await prisma.userSeries.findFirstOrThrow()).updatedAt.getTime();

describe("fiche série avec épisodes (RG-14, RG-17, RG-19)", () => {
  it("épisodes affichés et cochables par fiche, statut vide", async () => {
    const { a } = await setup();
    const res = await a.get("/api/series/1");
    expect(res.body.my).toEqual({ status: null, watched: {} });
    expect(res.body.seasons.map((p: { shownEpisodes: number; releasedEpisodes: number }) => [p.shownEpisodes, p.releasedEpisodes])).toEqual([
      [3, 3],
      [4, 2],
    ]);
    expect(res.body.extras[0]).toMatchObject({ id: 5, shownEpisodes: 2, releasedEpisodes: 2 });
  });

  it("refuse un épisode pas encore sorti (409) ou inexistant (404)", async () => {
    const { a } = await setup();
    expect((await check(a, 1, 2, 3)).status).toBe(409);
    expect((await check(a, 1, 2, 3)).body.error).toBe("Cet épisode n'est pas encore sorti.");
    expect((await check(a, 1, 2, 5)).status).toBe(404);
    expect((await check(a, 1, 1, 0)).status).toBe(404);
    expect((await check(a, 1, 10, 1)).status).toBe(404); // fiche d'une autre série
    expect((await check(a, 1, 1, "x" as unknown as number)).status).toBe(404);
    expect(await prisma.watchedEpisode.count()).toBe(0);
  });

  it("coche librement, dans n'importe quel ordre (RG-18)", async () => {
    const { a } = await setup();
    await check(a, 1, 1, 3);
    await check(a, 1, 2, 1);
    const res = await check(a, 1, 1, 1);
    expect(res.status).toBe(200);
    expect(res.body.watched).toEqual({ 1: [1, 3], 2: [1] });
  });

  it("accepte l'adresse de n'importe quelle fiche de la série", async () => {
    const { a } = await setup();
    await check(a, 2, 1, 1);
    expect(await status(a, 1)).toBe("watching");
  });
});

describe("passage en cours (RG-21)", () => {
  it.each([[null], ["wishlist"], ["dropped"]])("série « %s » → en cours quand on coche un épisode", async (initial) => {
    const { a } = await setup();
    if (initial === "wishlist") await a.put("/api/series/1/status").send({ status: "wishlist" });
    if (initial === "dropped") {
      await check(a, 1, 1, 1);
      await a.put("/api/series/1/status").send({ status: "dropped" });
    }
    const res = await check(a, 1, 1, 2);
    expect(res.body.status).toBe("watching");
  });

  it("cocher un épisode d'OAV fait aussi passer en cours", async () => {
    const { a } = await setup();
    expect((await check(a, 1, 5, 1)).body.status).toBe("watching");
  });
});

describe("passage à terminé (RG-22)", () => {
  it("dernier épisode des saisons coché, aucune saison en diffusion → terminé", async () => {
    const { a } = await setup();
    await check(a, 10, 10, 1);
    await check(a, 10, 10, 2);
    await check(a, 10, 11, 1);
    expect(await status(a, 10)).toBe("watching");
    expect((await check(a, 10, 11, 2)).body.status).toBe("completed");
  });

  it("les OAV ne comptent pas : terminé sans les cocher", async () => {
    const anilist = fixture();
    anilist.db.get(2)!.status = "FINISHED";
    anilist.db.get(2)!.nextAiringEpisode = null;
    const { a } = await setup(anilist);
    for (const [m, e] of [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [2, 4]]) await check(a, 1, m!, e!);
    expect(await status(a, 1)).toBe("completed");
  });

  it("saison en diffusion : tout ce qui est sorti est coché, la série reste en cours", async () => {
    const { a } = await setup();
    for (const [m, e] of [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2]]) await check(a, 1, m!, e!);
    expect(await status(a, 1)).toBe("watching");
  });

  it("prioritaire sur RG-21 : une série arrêtée dont on coche le dernier épisode → terminé", async () => {
    const { a } = await setup();
    await check(a, 10, 10, 1);
    await check(a, 10, 10, 2);
    await check(a, 10, 11, 1);
    await a.put("/api/series/10/status").send({ status: "dropped" });
    expect((await check(a, 10, 11, 2)).body.status).toBe("completed");
  });

  it("prioritaire sur RG-21 : une série en wishlist dont on coche l'unique épisode → terminé", async () => {
    const anilist = new FakeAniList().add(media(30, "TV", "Short", 2020, [], { episodes: 1 }));
    const { a } = await setup(anilist);
    await a.put("/api/series/30/status").send({ status: "wishlist" });
    expect((await check(a, 30, 30, 1)).body.status).toBe("completed");
  });

  it("réévaluée au rafraîchissement AniList, sans changer la date de modification (RG-29)", async () => {
    const anilist = fixture();
    const { a } = await setup(anilist, { ttlMs: 0 }); // données toujours rafraîchies
    anilist.db.get(2)!.nextAiringEpisode = { episode: 5, airingAt: inDays(-1) }; // 4 épisodes sortis
    for (const [m, e] of [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [2, 4]]) await check(a, 1, m!, e!);
    expect(await status(a, 1)).toBe("watching"); // S2 encore en diffusion
    const before = await updatedAt();

    anilist.db.get(2)!.status = "FINISHED"; // la saison termine sa diffusion
    anilist.db.get(2)!.nextAiringEpisode = null;
    expect(await status(a, 1)).toBe("completed");
    expect(await updatedAt()).toBe(before);
  });

  it("la réévaluation ne touche pas une série arrêtée (Q-27)", async () => {
    const anilist = fixture();
    const { a } = await setup(anilist, { ttlMs: 0 });
    anilist.db.get(2)!.nextAiringEpisode = { episode: 5, airingAt: inDays(-1) };
    for (const [m, e] of [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [2, 4]]) await check(a, 1, m!, e!);
    await a.put("/api/series/1/status").send({ status: "dropped" });
    anilist.db.get(2)!.status = "FINISHED";
    anilist.db.get(2)!.nextAiringEpisode = null;
    expect(await status(a, 1)).toBe("dropped");
  });
});

describe("décocher (RG-23)", () => {
  async function completed() {
    const ctx = await setup();
    await check(ctx.a, 10, 10, 1);
    await check(ctx.a, 10, 10, 2);
    await check(ctx.a, 10, 11, 1);
    await check(ctx.a, 10, 11, 2);
    return ctx;
  }

  it("décocher un épisode de saison d'une série terminée → en cours", async () => {
    const { a } = await completed();
    expect((await uncheck(a, 10, 11, 2)).body.status).toBe("watching");
  });

  it("décocher un épisode d'OAV laisse la série terminée", async () => {
    const anilist = fixture();
    anilist.db.get(2)!.status = "FINISHED";
    anilist.db.get(2)!.nextAiringEpisode = null;
    const { a } = await setup(anilist);
    await check(a, 1, 5, 1);
    for (const [m, e] of [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [2, 4]]) await check(a, 1, m!, e!);
    expect((await uncheck(a, 1, 5, 1)).body.status).toBe("completed");
  });

  it("une série en cours reste en cours, même sans aucun épisode coché", async () => {
    const { a } = await setup();
    await check(a, 1, 1, 1);
    const res = await uncheck(a, 1, 1, 1);
    expect(res.body).toEqual({ status: "watching", watched: {} });
  });
});

describe("arrêt manuel (RG-24)", () => {
  it("une série en cours peut être arrêtée et garde ses épisodes cochés", async () => {
    const { a } = await setup();
    await check(a, 1, 1, 1);
    const res = await a.put("/api/series/1/status").send({ status: "dropped" });
    expect(res.body).toEqual({ status: "dropped", watched: { 1: [1] } });
  });

  it.each([["sans statut"], ["wishlist"], ["terminée"], ["arrêtée"]])("refusé pour une série %s", async (cas) => {
    const { a } = await setup();
    if (cas === "wishlist") await a.put("/api/series/10/status").send({ status: "wishlist" });
    if (cas === "terminée") for (const [m, e] of [[10, 1], [10, 2], [11, 1], [11, 2]]) await check(a, 10, m!, e!);
    if (cas === "arrêtée") {
      await check(a, 10, 10, 1);
      await a.put("/api/series/10/status").send({ status: "dropped" });
    }
    const res = await a.put("/api/series/10/status").send({ status: "dropped" });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("Seule une série en cours peut être arrêtée.");
  });

  it.each([[{ status: "completed" }], [{ status: "watching" }], [{}], [{ status: null }]])("statut manuel invalide : %j", async (body) => {
    const { a } = await setup();
    expect((await a.put("/api/series/1/status").send(body)).status).toBe(400);
  });
});

describe("wishlist depuis la fiche (RG-30)", () => {
  it("ajoute une série sans statut, refuse une série déjà dans la liste", async () => {
    const { a } = await setup();
    expect((await a.put("/api/series/1/status").send({ status: "wishlist" })).body.status).toBe("wishlist");
    const again = await a.put("/api/series/1/status").send({ status: "wishlist" });
    expect(again.status).toBe(409);
    expect(again.body.error).toBe("Cette série est déjà dans votre liste.");
  });
});

describe("retrait de la liste (RG-25)", () => {
  it("supprime le statut et les épisodes cochés", async () => {
    const { a } = await setup();
    await check(a, 1, 1, 1);
    await check(a, 1, 5, 2);
    const res = await a.delete("/api/series/1");
    expect(res.body).toEqual({ status: null, watched: {} });
    expect(await prisma.userSeries.count()).toBe(0);
    expect(await prisma.watchedEpisode.count()).toBe(0);
    expect((await a.get("/api/series/1")).body.my).toEqual({ status: null, watched: {} });
  });
});

describe("date de dernière modification (RG-29)", () => {
  it("change quand on coche, pas quand on recoche un épisode déjà coché", async () => {
    const { a } = await setup();
    await check(a, 1, 1, 1);
    const first = await updatedAt();
    await new Promise((r) => setTimeout(r, 20));
    await check(a, 1, 1, 1);
    expect(await updatedAt()).toBe(first);
    await check(a, 1, 1, 2);
    expect(await updatedAt()).toBeGreaterThan(first);
  });
});

describe("isolation des utilisateurs (RG-05)", () => {
  it("un utilisateur ne voit ni ne modifie le suivi d'un autre", async () => {
    const { app, a } = await setup();
    await check(a, 1, 1, 1);
    const b = await user(app, "autre_user");
    expect((await b.get("/api/series/1")).body.my).toEqual({ status: null, watched: {} });
    await uncheck(b, 1, 1, 1);
    await b.delete("/api/series/1");
    expect((await a.get("/api/series/1")).body.my).toEqual({ status: "watching", watched: { 1: [1] } });
  });
});

describe("robustesse", () => {
  it("des cochages simultanés sont tous enregistrés", async () => {
    const { a } = await setup();
    const res = await Promise.all([1, 2, 3].map((e) => check(a, 1, 1, e)));
    expect(res.every((r) => r.status === 200)).toBe(true);
    expect(await prisma.watchedEpisode.count()).toBe(3);
    expect(await prisma.userSeries.count()).toBe(1);
  });

  it("réaligne le suivi si l'identité de la série change (nouvelle saison plus ancienne sur AniList)", async () => {
    const { a, app } = await setup();
    const me = await prisma.user.findFirstOrThrow();
    await prisma.userSeries.create({ data: { userId: me.id, seriesId: 2, status: "watching", updatedAt: new Date() } });
    expect(await status(a, 1)).toBe("watching");
    expect((await prisma.userSeries.findFirstOrThrow()).seriesId).toBe(1);
    void app;
  });

  it.each([["/api/series/1/episodes/1/1", "put"], ["/api/series/1/status", "put"], ["/api/series/1", "delete"], ["/api/films/20/status", "put"]])(
    "%s (%s) exige d'être connecté (RG-04)",
    async (url, method) => {
      const app = testApp({ catalog: new Catalog(fixture()) });
      const res = await (method === "put" ? request(app).put(url).send({ status: "wishlist" }) : request(app).delete(url));
      expect(res.status).toBe(401);
    },
  );
});

describe("statut d'un film (RG-26)", () => {
  it("wishlist, vu, puis hors liste, au choix", async () => {
    const { a } = await setup();
    expect((await a.get("/api/films/20")).body.my).toEqual({ status: null });
    for (const s of ["wishlist", "seen", "wishlist", null]) {
      const res = await a.put("/api/films/20/status").send({ status: s });
      expect(res.body).toEqual({ status: s });
      expect((await a.get("/api/films/20")).body.my).toEqual({ status: s });
    }
    expect(await prisma.userFilm.count()).toBe(0);
  });

  it.each([[{ status: "completed" }], [{}]])("refuse un statut invalide : %j", async (body) => {
    const { a } = await setup();
    expect((await a.put("/api/films/20/status").send(body)).status).toBe(400);
  });

  it("« Page introuvable » pour une série demandée comme film", async () => {
    const { a } = await setup();
    expect((await a.put("/api/films/1/status").send({ status: "seen" })).status).toBe(404);
  });
});
